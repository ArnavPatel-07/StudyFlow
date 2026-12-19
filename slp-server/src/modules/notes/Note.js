const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title:     { type: String, required: true, trim: true, maxlength: 200 },
  content:   { type: String, default: '', maxlength: 100000 },
  subject:   { type: String, default: 'General', trim: true },
  tags:      [String],
  aiSummary: { type: String, default: null },
  groupId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null }, // set when shared to a study group
  isDeleted: { type: Boolean, default: false },
}, { timestamps: true });

noteSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });
noteSchema.index({ groupId: 1, isDeleted: 1 });
noteSchema.index({ title: 'text', content: 'text' });

module.exports = mongoose.model('Note', noteSchema);
