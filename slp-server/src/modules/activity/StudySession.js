const mongoose = require('mongoose');

const studySessionSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subject:   { type: String, default: 'General' },
  minutes:   { type: Number, required: true, min: 1, max: 600 },
  startedAt: { type: Date, default: Date.now },
}, { timestamps: true });

studySessionSchema.index({ userId: 1, startedAt: -1 });

module.exports = mongoose.model('StudySession', studySessionSchema);
