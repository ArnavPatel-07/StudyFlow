const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  userId:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:       { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: '' },
  priority:    { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  status:      { type: String, enum: ['todo', 'in_progress', 'done'], default: 'todo' },
  dueDate:     { type: Date },
  reminderAt:  { type: Date, default: null },     // scheduler fires a notification at this time
  reminded:    { type: Boolean, default: false },
  completedAt: { type: Date, default: null },     // accurate "tasks done per day" analytics
  isDeleted:   { type: Boolean, default: false },
}, { timestamps: true });

taskSchema.index({ userId: 1, status: 1, isDeleted: 1 });
taskSchema.index({ reminderAt: 1, reminded: 1 });

module.exports = mongoose.model('Task', taskSchema);
