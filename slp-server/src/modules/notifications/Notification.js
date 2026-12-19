const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type:   { type: String, default: 'info' }, // task_reminder, study_reminder, group_joined, note_shared, info
  title:  { type: String, required: true },
  body:   { type: String, default: '' },
  link:   { type: String, default: '' },
  read:   { type: Boolean, default: false },
}, { timestamps: true });

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 }); // keep 60 days

module.exports = mongoose.model('Notification', notificationSchema);
