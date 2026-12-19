const Notification = require('./Notification');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');

exports.list = async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 30, 100);
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ userId: req.user.id, read: false }),
  ]);
  sendSuccess(res, { items, unreadCount });
};

exports.markRead = async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, { read: true }, { new: true });
  if (!n) throw new HttpError(404, 'Notification not found');
  sendSuccess(res, n);
};

exports.markAllRead = async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
  sendSuccess(res, null, 200, 'All notifications marked as read');
};
