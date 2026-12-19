// Background jobs (no extra infrastructure): task reminders every minute,
// activity-pattern study nudges every hour.
const Task = require('../modules/tasks/Task');
const ActivityLog = require('../modules/activity/ActivityLog');
const Flashcard = require('../modules/revision/Flashcard');
const Notification = require('../modules/notifications/Notification');
const { notify } = require('../modules/notifications/service');
const { studyPattern } = require('./insights');
const { hourOf, startOfLocalDay, addDays } = require('./time');

async function runTaskReminders() {
  const due = await Task.find({ reminderAt: { $lte: new Date() }, reminded: false, isDeleted: false, status: { $ne: 'done' } }).limit(100);
  for (const task of due) {
    // atomic claim: if two instances run, only one gets the task and sends the notification
    const claimed = await Task.findOneAndUpdate({ _id: task._id, reminded: false }, { reminded: true });
    if (!claimed) continue;
    await notify(task.userId, { type: 'task_reminder', title: 'Task reminder', body: task.title, link: '/tasks' });
  }
  return due.length;
}

// If it is the hour this student usually studies and they have cards due, nudge them (max once per day).
async function runStudyNudges() {
  const hour = hourOf();
  const activeUsers = (await ActivityLog.distinct('userId', { createdAt: { $gte: addDays(new Date(), -14) } })).slice(0, 500);
  let sent = 0;
  for (const userId of activeUsers) {
    const pattern = await studyPattern(userId);
    if (pattern.peakHour !== hour) continue;
    const dueCards = await Flashcard.countDocuments({ userId, isDeleted: false, dueDate: { $lte: new Date() } });
    if (!dueCards) continue;
    if (await Notification.exists({ userId, type: 'study_reminder', createdAt: { $gte: startOfLocalDay() } })) continue;
    await notify(userId, { type: 'study_reminder', title: 'Time to study', body: `It's ${pattern.peakLabel}, when you usually study. ${dueCards} flashcard${dueCards > 1 ? 's are' : ' is'} due.`, link: '/revision' });
    sent++;
  }
  return sent;
}

function safe(name, fn) {
  return () => fn().catch((err) => console.error(`[scheduler:${name}]`, err.message));
}

function startScheduler() {
  if (process.env.DISABLE_SCHEDULER === 'true') return [];
  const timers = [
    setInterval(safe('reminders', runTaskReminders), 60 * 1000),
    setInterval(safe('nudges', runStudyNudges), 60 * 60 * 1000),
  ];
  timers.forEach((t) => t.unref());
  console.log('Scheduler started (task reminders every 1 min, study nudges hourly)');
  return timers;
}

module.exports = { startScheduler, runTaskReminders, runStudyNudges };
