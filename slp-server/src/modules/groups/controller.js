const crypto = require('crypto');
const mongoose = require('mongoose');
const Group = require('./Group');
const GroupMessage = require('./GroupMessage');
const Note = require('../notes/Note');
const User = require('../auth/User');
const { notify } = require('../notifications/service');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { logActivity } = require('../../utils/activity');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid typos
const MAX_MEMBERS = 30;
const MAX_OWNED = 10;
const genCode = () => Array.from({ length: 6 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
const emit = (groupId, event, payload) => { try { require('../../socket').emitToGroup(String(groupId), event, payload); } catch { /* sockets not running */ } };

async function getMemberGroup(groupId, userId) {
  if (!mongoose.isValidObjectId(groupId)) throw new HttpError(404, 'Group not found');
  const group = await Group.findOne({ _id: groupId, 'members.userId': userId });
  if (!group) throw new HttpError(404, 'Group not found');
  return group;
}

const summary = (g, userId) => ({
  _id: g._id, name: g.name, description: g.description, joinCode: g.joinCode,
  ownerId: g.ownerId, memberCount: g.members.length,
  role: g.members.find((m) => String(m.userId) === String(userId))?.role || 'member',
  createdAt: g.createdAt,
});

exports.createGroup = async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2) throw new HttpError(400, 'Group name must be at least 2 characters');
  if ((await Group.countDocuments({ ownerId: req.user.id })) >= MAX_OWNED) throw new HttpError(400, `You can own at most ${MAX_OWNED} groups`);

  let group;
  for (let i = 0; i < 5 && !group; i++) {
    try {
      group = await Group.create({
        name: name.slice(0, 80), description: typeof req.body.description === 'string' ? req.body.description.slice(0, 300) : '',
        joinCode: genCode(), ownerId: req.user.id, members: [{ userId: req.user.id, role: 'owner' }],
      });
    } catch (err) { if (err.code !== 11000) throw err; } // join-code collision: retry
  }
  if (!group) throw new HttpError(500, 'Could not generate a join code, please try again');
  sendSuccess(res, summary(group, req.user.id), 201, 'Study group created');
};

exports.joinGroup = async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (code.length !== 6) throw new HttpError(400, 'Enter the 6-character join code');
  const group = await Group.findOne({ joinCode: code });
  if (!group) throw new HttpError(404, 'No group found with that code');

  if (group.members.some((m) => String(m.userId) === String(req.user.id))) {
    return sendSuccess(res, summary(group, req.user.id), 200, 'You are already in this group');
  }
  if (group.members.length >= MAX_MEMBERS) throw new HttpError(400, 'This group is full');

  group.members.push({ userId: req.user.id, role: 'member' });
  await group.save();

  const me = await User.findById(req.user.id).select('name');
  emit(group._id, 'group:member-joined', { groupId: group._id, user: { id: req.user.id, name: me?.name } });
  notify(group.ownerId, { type: 'group_joined', title: 'New member', body: `${me?.name || 'Someone'} joined "${group.name}"`, link: '/groups' }).catch(() => {});
  sendSuccess(res, summary(group, req.user.id), 200, `Joined "${group.name}"`);
};

exports.listGroups = async (req, res) => {
  const groups = await Group.find({ 'members.userId': req.user.id }).sort({ updatedAt: -1 });
  sendSuccess(res, groups.map((g) => summary(g, req.user.id)));
};

exports.getGroup = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  const base = summary(group, req.user.id); // before populate: populate turns member ids into documents
  await group.populate('members.userId', 'name');
  sendSuccess(res, {
    ...base,
    members: group.members.map((m) => ({ id: m.userId?._id, name: m.userId?.name || 'Unknown', role: m.role, joinedAt: m.joinedAt })),
  });
};

exports.leaveGroup = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  if (String(group.ownerId) === String(req.user.id)) throw new HttpError(400, 'Owners cannot leave. Delete the group instead.');
  group.members = group.members.filter((m) => String(m.userId) !== String(req.user.id));
  await group.save();
  emit(group._id, 'group:member-left', { groupId: group._id, userId: req.user.id });
  sendSuccess(res, null, 200, 'You left the group');
};

exports.deleteGroup = async (req, res) => {
  const group = await Group.findOne({ _id: req.params.id, ownerId: req.user.id });
  if (!group) throw new HttpError(404, 'Group not found');
  await Promise.all([
    Note.updateMany({ groupId: group._id }, { groupId: null }), // notes go back to being private
    GroupMessage.deleteMany({ groupId: group._id }),
    Group.deleteOne({ _id: group._id }),
  ]);
  emit(group._id, 'group:deleted', { groupId: group._id });
  sendSuccess(res, null, 200, 'Group deleted');
};

exports.getMessages = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  const msgs = await GroupMessage.find({ groupId: group._id }).sort({ createdAt: -1 }).limit(limit);
  sendSuccess(res, msgs.reverse());
};

// REST fallback for chat (the normal path is the socket event "group:message")
exports.postMessage = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  const text = typeof req.body.text === 'string' ? req.body.text.trim().slice(0, 2000) : '';
  if (!text) throw new HttpError(400, 'Message cannot be empty');
  const me = await User.findById(req.user.id).select('name');
  const msg = await GroupMessage.create({ groupId: group._id, userId: req.user.id, userName: me?.name || 'Student', text });
  emit(group._id, 'group:message', msg);
  sendSuccess(res, msg, 201);
};

exports.listGroupNotes = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  const notes = await Note.find({ groupId: group._id, isDeleted: false }).sort({ updatedAt: -1 }).select('title subject updatedAt userId').populate('userId', 'name').lean();
  sendSuccess(res, notes.map((n) => ({ _id: n._id, title: n.title, subject: n.subject, updatedAt: n.updatedAt, ownerId: n.userId?._id, ownerName: n.userId?.name })));
};

exports.shareNote = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  if (!mongoose.isValidObjectId(req.params.noteId)) throw new HttpError(404, 'Note not found');
  const note = await Note.findOneAndUpdate({ _id: req.params.noteId, userId: req.user.id, isDeleted: false }, { groupId: group._id }, { new: true });
  if (!note) throw new HttpError(404, 'Note not found (you can only share your own notes)');

  const me = await User.findById(req.user.id).select('name');
  emit(group._id, 'group:note-shared', { groupId: group._id, note: { _id: note._id, title: note.title, ownerName: me?.name } });
  await Promise.all(group.members.filter((m) => String(m.userId) !== String(req.user.id)).map((m) =>
    notify(m.userId, { type: 'note_shared', title: 'New shared note', body: `${me?.name || 'Someone'} shared "${note.title}" in ${group.name}`, link: '/groups' }).catch(() => {})));
  logActivity(req.user.id, 'note_shared', { groupId: group._id }, note._id);
  sendSuccess(res, note, 200, `Shared with ${group.name}`);
};

exports.unshareNote = async (req, res) => {
  const group = await getMemberGroup(req.params.id, req.user.id);
  const note = await Note.findOneAndUpdate({ _id: req.params.noteId, userId: req.user.id, groupId: group._id, isDeleted: false }, { groupId: null }, { new: true });
  if (!note) throw new HttpError(404, 'Shared note not found');
  sendSuccess(res, note, 200, 'Note is private again');
};
