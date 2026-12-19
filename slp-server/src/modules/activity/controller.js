const StudySession = require('./StudySession');
const ActivityLog = require('./ActivityLog');
const LearningProgress = require('../analytics/LearningProgress');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { logActivity } = require('../../utils/activity');

// Pomodoro / study timer: the client posts finished sessions
exports.logStudySession = async (req, res) => {
  const minutes = Math.round(Number(req.body.minutes));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) throw new HttpError(400, 'minutes must be between 1 and 600');
  const subject = (typeof req.body.subject === 'string' && req.body.subject.trim()) || 'General';

  const session = await StudySession.create({ userId: req.user.id, subject, minutes });
  await LearningProgress.updateOne(
    { userId: req.user.id, subject },
    { $inc: { studyMinutes: minutes }, $set: { lastStudiedAt: new Date() } },
    { upsert: true }
  );
  await logActivity(req.user.id, 'study_session', { minutes, subject }, session._id); // awaited: streak should be up to date when the client refetches
  sendSuccess(res, session, 201, `${minutes} minute session logged`);
};

exports.getActivity = async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
  const logs = await ActivityLog.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(limit);
  sendSuccess(res, logs);
};
