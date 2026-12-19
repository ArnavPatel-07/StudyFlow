const ActivityLog = require('../modules/activity/ActivityLog');
const { tzString, addDays, hourLabel } = require('./time');

// When does this student usually study? Based on their own activity logs, bucketed by local hour.
async function studyPattern(userId, days = 30) {
  const since = addDays(new Date(), -days);
  const rows = await ActivityLog.aggregate([
    { $match: { userId, createdAt: { $gte: since }, type: { $ne: 'login' } } },
    { $group: { _id: { hour: { $hour: { date: '$createdAt', timezone: tzString() } } }, count: { $sum: 1 } } },
  ]);
  const hours = Array(24).fill(0);
  rows.forEach((r) => { hours[r._id.hour] = r.count; });
  const total = hours.reduce((a, b) => a + b, 0);
  if (total < 5) return { hours, total, peakHour: null, peakLabel: null }; // not enough data to claim a pattern
  const peakHour = hours.indexOf(Math.max(...hours));
  return { hours, total, peakHour, peakLabel: hourLabel(peakHour) };
}

module.exports = { studyPattern };
