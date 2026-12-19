const mongoose = require('mongoose');

// One document per user per subject. Updated whenever a card is reviewed or a study session is logged.
const progressSchema = new mongoose.Schema({
  userId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subject:       { type: String, required: true },
  reviews:       { type: Number, default: 0 },
  correct:       { type: Number, default: 0 },
  studyMinutes:  { type: Number, default: 0 },
  lastStudiedAt: { type: Date },
}, { timestamps: true });

progressSchema.index({ userId: 1, subject: 1 }, { unique: true });

module.exports = mongoose.model('LearningProgress', progressSchema);
