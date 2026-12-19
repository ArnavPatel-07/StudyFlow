const mongoose = require('mongoose');
const Note = require('../notes/Note');
const Task = require('../tasks/Task');
const User = require('../auth/User');
const Flashcard = require('../revision/Flashcard');
const StudySession = require('../activity/StudySession');
const ActivityLog = require('../activity/ActivityLog');
const LearningProgress = require('./LearningProgress');
const { sendSuccess } = require('../../utils/response');
const { effectiveStreak } = require('../../utils/activity');
const { studyPattern } = require('../../utils/insights');
const { tzString, startOfLocalDay, addDays, lastNDayKeys, dayKey } = require('../../utils/time');

const oid = (id) => new mongoose.Types.ObjectId(id);
const dayFmt = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: tzString() } });
const perDay = (Model, match, valueExpr = { $sum: 1 }, dateField = '$createdAt') =>
  Model.aggregate([{ $match: match }, { $group: { _id: dayFmt(dateField), count: valueExpr } }]);

exports.getOverview = async (req, res) => {
  const uid = oid(req.user.id);
  const now = new Date();
  const todayStart = startOfLocalDay(now);
  const since = startOfLocalDay(addDays(now, -6));
  const mineTasks = { userId: uid, isDeleted: false };

  const [totalNotes, totalTasks, doneTasks, todayTasks, overdueTasks, dueCards,
    notesActivity, tasksActivity, studyActivity, reviewsActivity, user] = await Promise.all([
    Note.countDocuments({ userId: uid, isDeleted: false }),
    Task.countDocuments(mineTasks),
    Task.countDocuments({ ...mineTasks, status: 'done' }),
    Task.countDocuments({ ...mineTasks, status: { $ne: 'done' }, dueDate: { $gte: todayStart, $lt: addDays(todayStart, 1) } }),
    Task.countDocuments({ ...mineTasks, status: { $ne: 'done' }, dueDate: { $lt: todayStart } }),
    Flashcard.countDocuments({ userId: uid, isDeleted: false, dueDate: { $lte: now } }),
    perDay(Note, { userId: uid, isDeleted: false, createdAt: { $gte: since } }),
    perDay(Task, { ...mineTasks, status: 'done', updatedAt: { $gte: since } }, { $sum: 1 }, { $ifNull: ['$completedAt', '$updatedAt'] }),
    perDay(StudySession, { userId: uid, startedAt: { $gte: since } }, { $sum: '$minutes' }, '$startedAt'),
    perDay(ActivityLog, { userId: uid, type: 'card_reviewed', createdAt: { $gte: since } }),
    User.findById(uid).select('streak longestStreak lastStreakDate'),
  ]);

  const studyMinutesWeek = studyActivity.reduce((a, r) => a + r.count, 0);
  sendSuccess(res, {
    stats: {
      totalNotes, totalTasks, doneTasks, todayTasks, overdueTasks, dueCards, studyMinutesWeek,
      completionRate: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
      streak: effectiveStreak(user),
      longestStreak: user?.longestStreak || 0,
    },
    days: lastNDayKeys(7), // server-side local dates, so charts never shift a day because of UTC
    notesActivity, tasksActivity, studyActivity, reviewsActivity,
  });
};

// Productivity score + study-pattern insights + smart reminders
exports.getInsights = async (req, res) => {
  const uid = oid(req.user.id);
  const now = new Date();
  const since = startOfLocalDay(addDays(now, -6));
  const mineTasks = { userId: uid, isDeleted: false };

  const [totalTasks, doneTasks, overdue, dueCards, activeDayRows, reviews7, pattern, user] = await Promise.all([
    Task.countDocuments(mineTasks),
    Task.countDocuments({ ...mineTasks, status: 'done' }),
    Task.countDocuments({ ...mineTasks, status: { $ne: 'done' }, dueDate: { $lt: startOfLocalDay(now) } }),
    Flashcard.countDocuments({ userId: uid, isDeleted: false, dueDate: { $lte: now } }),
    ActivityLog.aggregate([
      { $match: { userId: uid, createdAt: { $gte: since }, type: { $ne: 'login' } } },
      { $group: { _id: dayFmt('$createdAt') } },
    ]),
    ActivityLog.countDocuments({ userId: uid, type: 'card_reviewed', createdAt: { $gte: since } }),
    studyPattern(uid),
    User.findById(uid).select('streak lastStreakDate'),
  ]);

  const completion = totalTasks ? (doneTasks / totalTasks) * 100 : null;
  const consistency = (activeDayRows.length / 7) * 100;
  const revision = Math.min(reviews7 / 20, 1) * 100;
  const score = Math.round(completion === null ? 0.5 * consistency + 0.5 * revision : 0.4 * completion + 0.3 * consistency + 0.3 * revision);
  const level = score < 30 ? 'Getting started' : score < 60 ? 'Building momentum' : score < 80 ? 'On a roll' : 'Excellent';

  const streak = effectiveStreak(user);
  const reminders = [];
  if (user?.lastStreakDate && streak > 0 && dayKey(user.lastStreakDate) !== dayKey()) {
    reminders.push({ type: 'streak', text: `Study today to keep your ${streak}-day streak alive.`, action: 'timer' });
  }
  if (dueCards > 0) reminders.push({ type: 'revision', text: `${dueCards} flashcard${dueCards > 1 ? 's are' : ' is'} due for revision.`, action: 'revise' });
  if (overdue > 0) reminders.push({ type: 'tasks', text: `${overdue} task${overdue > 1 ? 's are' : ' is'} overdue.`, action: 'tasks' });
  if (pattern.peakLabel) reminders.push({ type: 'pattern', text: `You usually study around ${pattern.peakLabel}. Block that time today.`, action: 'timer' });

  sendSuccess(res, {
    productivityScore: score,
    level,
    breakdown: {
      completion: completion === null ? null : Math.round(completion),
      consistency: Math.round(consistency),
      revision: Math.round(revision),
    },
    activeDays: activeDayRows.length,
    bestStudyHour: pattern.peakHour,
    bestStudyLabel: pattern.peakLabel,
    hourly: pattern.hours,
    reminders,
  });
};

// Per-subject learning progress: accuracy, time studied, mastery
exports.getProgress = async (req, res) => {
  const uid = oid(req.user.id);
  const [progress, cards] = await Promise.all([
    LearningProgress.find({ userId: uid }).lean(),
    Flashcard.aggregate([
      { $match: { userId: uid, isDeleted: false } },
      { $group: { _id: '$subject', total: { $sum: 1 }, learned: { $sum: { $cond: [{ $gte: ['$interval', 21] }, 1, 0] } } } },
    ]),
  ]);

  const map = new Map();
  progress.forEach((p) => map.set(p.subject, { subject: p.subject, reviews: p.reviews, correct: p.correct, studyMinutes: p.studyMinutes, cards: 0, learned: 0 }));
  cards.forEach((c) => {
    const row = map.get(c._id) || { subject: c._id, reviews: 0, correct: 0, studyMinutes: 0 };
    map.set(c._id, { ...row, cards: c.total, learned: c.learned });
  });

  const subjects = [...map.values()].map((s) => {
    const accuracy = s.reviews ? Math.round((s.correct / s.reviews) * 100) : null;
    const learnedPct = s.cards ? (s.learned / s.cards) * 100 : null;
    const parts = [accuracy, learnedPct].filter((v) => v !== null);
    return { ...s, accuracy, mastery: parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0 };
  }).sort((a, b) => b.studyMinutes + b.reviews - (a.studyMinutes + a.reviews));

  const weakest = subjects.filter((s) => s.reviews >= 5 && s.accuracy !== null).sort((a, b) => a.accuracy - b.accuracy)[0] || null;
  sendSuccess(res, { subjects, weakest: weakest ? { subject: weakest.subject, accuracy: weakest.accuracy } : null });
};
