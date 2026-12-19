const ActivityLog = require('../modules/activity/ActivityLog');
const User = require('../modules/auth/User');
const { dayKey } = require('./time');

// Actions that count as "studying today" for the streak
const STREAK_TYPES = new Set(['note_created', 'note_updated', 'task_completed', 'card_reviewed', 'study_session', 'ai_summary']);

async function bumpStreak(userId) {
  const user = await User.findById(userId).select('streak longestStreak lastStreakDate');
  if (!user) return;
  const today = dayKey();
  const last = user.lastStreakDate ? dayKey(user.lastStreakDate) : null;
  if (last === today) return;
  const yesterday = dayKey(Date.now() - 86400000);
  const streak = last === yesterday ? user.streak + 1 : 1;
  await User.updateOne({ _id: userId }, { streak, longestStreak: Math.max(user.longestStreak || 0, streak), lastStreakDate: new Date() });
}

// Fire-and-forget: logging must never break the request that triggered it.
async function logActivity(userId, type, meta = {}, refId) {
  try {
    await ActivityLog.create({ userId, type, refId, meta });
    if (STREAK_TYPES.has(type)) await bumpStreak(userId);
  } catch (err) {
    console.error('[activity] failed:', err.message);
  }
}

// A streak is only "alive" if the user studied today or yesterday.
function effectiveStreak(user) {
  if (!user?.lastStreakDate) return 0;
  const last = dayKey(user.lastStreakDate);
  return last === dayKey() || last === dayKey(Date.now() - 86400000) ? user.streak : 0;
}

module.exports = { logActivity, effectiveStreak };
