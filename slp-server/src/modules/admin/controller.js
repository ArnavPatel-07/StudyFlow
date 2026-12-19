const mongoose = require('mongoose');
const User = require('../auth/User');
const Note = require('../notes/Note');
const Task = require('../tasks/Task');
const Flashcard = require('../revision/Flashcard');
const Group = require('../groups/Group');
const ActivityLog = require('../activity/ActivityLog');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { addDays } = require('../../utils/time');

exports.getStats = async (req, res) => {
  const dayAgo = addDays(new Date(), -1);
  const [users, notes, tasks, flashcards, groups, activeToday] = await Promise.all([
    User.countDocuments(),
    Note.countDocuments({ isDeleted: false }),
    Task.countDocuments({ isDeleted: false }),
    Flashcard.countDocuments({ isDeleted: false }),
    Group.countDocuments(),
    ActivityLog.distinct('userId', { createdAt: { $gte: dayAgo } }).then((a) => a.length),
  ]);
  sendSuccess(res, { users, notes, tasks, flashcards, groups, activeToday });
};

exports.listUsers = async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 25, 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const filter = {};
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); // escaped: no regex injection
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).select('name email role streak createdAt lastActive').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
  ]);
  sendSuccess(res, { total, page, users });
};

exports.setRole = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'User not found');
  if (!['student', 'admin'].includes(req.body.role)) throw new HttpError(400, 'role must be "student" or "admin"');
  if (String(req.params.id) === String(req.user.id)) throw new HttpError(400, 'You cannot change your own role');
  const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true }).select('name email role');
  if (!user) throw new HttpError(404, 'User not found');
  sendSuccess(res, user, 200, 'Role updated');
};
