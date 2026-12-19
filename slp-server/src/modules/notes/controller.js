const mongoose = require('mongoose');
const Note = require('./Note');
const Group = require('../groups/Group');
const { getAccessibleNote } = require('./access');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { logActivity } = require('../../utils/activity');
const { pick, cleanTags } = require('../../utils/pick');

const str = (v) => (typeof v === 'string' ? v : '');

exports.getNotes = async (req, res) => {
  const uid = new mongoose.Types.ObjectId(req.user.id);
  const scope = ['shared', 'all'].includes(req.query.scope) ? req.query.scope : 'mine';
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const filter = { isDeleted: false };
  if (scope === 'mine') {
    filter.userId = uid;
  } else {
    const groupIds = (await Group.find({ 'members.userId': uid }).select('_id')).map((g) => g._id);
    if (scope === 'shared') { filter.groupId = { $in: groupIds }; filter.userId = { $ne: uid }; }
    else filter.$or = [{ userId: uid }, { groupId: { $in: groupIds } }];
  }
  if (str(req.query.subject)) filter.subject = str(req.query.subject);
  if (str(req.query.search).trim()) filter.$text = { $search: str(req.query.search).trim() };

  const [total, notes] = await Promise.all([
    Note.countDocuments(filter),
    Note.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'name').lean(),
  ]);

  // keep the original response shape (array of notes); add the owner's name for shared notes
  const data = notes.map((n) => ({ ...n, ownerName: n.userId?.name, ownerId: n.userId?._id, userId: n.userId?._id ?? n.userId }));
  res.set('X-Total-Count', String(total));
  sendSuccess(res, data);
};

exports.createNote = async (req, res) => {
  const body = pick(req.body, ['title', 'content', 'subject', 'tags']);
  if (!str(body.title).trim()) throw new HttpError(400, 'Title is required');

  const note = await Note.create({
    userId: req.user.id,
    title: body.title.trim(),
    content: str(body.content),
    subject: str(body.subject).trim() || 'General',
    tags: cleanTags(body.tags),
  });
  logActivity(req.user.id, 'note_created', { subject: note.subject }, note._id);
  sendSuccess(res, note, 201, 'Note created');
};

exports.getNote = async (req, res) => {
  const note = await getAccessibleNote(req.params.id, req.user.id);
  if (!note) throw new HttpError(404, 'Note not found');
  sendSuccess(res, note);
};

exports.updateNote = async (req, res) => {
  const note = await getAccessibleNote(req.params.id, req.user.id);
  if (!note) throw new HttpError(404, 'Note not found');

  const isOwner = String(note.userId) === String(req.user.id);
  // Group members may edit text only; the owner also controls subject and tags.
  const body = pick(req.body, isOwner ? ['title', 'content', 'subject', 'tags'] : ['title', 'content']);

  if (body.title !== undefined) {
    if (!str(body.title).trim()) throw new HttpError(400, 'Title is required');
    note.title = body.title.trim();
  }
  if (body.content !== undefined && str(body.content) !== note.content) {
    note.content = str(body.content);
    note.aiSummary = null; // content changed => cached summary is stale
  }
  if (body.subject !== undefined) note.subject = str(body.subject).trim() || 'General';
  if (body.tags !== undefined) note.tags = cleanTags(body.tags);

  await note.save();
  logActivity(req.user.id, 'note_updated', {}, note._id);
  sendSuccess(res, note, 200, 'Note updated');
};

exports.deleteNote = async (req, res) => {
  const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.id, isDeleted: false }, { isDeleted: true }, { new: true });
  if (!note) throw new HttpError(404, 'Note not found');
  sendSuccess(res, null, 200, 'Note deleted');
};
