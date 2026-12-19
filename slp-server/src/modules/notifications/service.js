const Notification = require('./Notification');

async function notify(userId, { type = 'info', title, body = '', link = '' }) {
  const n = await Notification.create({ userId, type, title, body, link });
  try { require('../../socket').emitToUser(String(userId), 'notification', n); } catch { /* socket not up (tests) */ }
  return n;
}

module.exports = { notify };
