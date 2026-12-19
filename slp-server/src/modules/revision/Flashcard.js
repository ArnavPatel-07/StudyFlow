const mongoose = require('mongoose');

const flashcardSchema = new mongoose.Schema({
  userId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  noteId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Note', default: null },
  subject:        { type: String, default: 'General' },
  front:          { type: String, required: true, maxlength: 500 },
  back:           { type: String, required: true, maxlength: 1500 },
  source:         { type: String, enum: ['ai', 'fallback', 'manual'], default: 'manual' },
  // SM-2 spaced repetition state
  ease:           { type: Number, default: 2.5 },
  interval:       { type: Number, default: 0 },      // days
  repetitions:    { type: Number, default: 0 },
  lapses:         { type: Number, default: 0 },
  dueDate:        { type: Date, default: Date.now },
  lastReviewedAt: { type: Date, default: null },
  isDeleted:      { type: Boolean, default: false },
}, { timestamps: true });

flashcardSchema.index({ userId: 1, isDeleted: 1, dueDate: 1 });

module.exports = mongoose.model('Flashcard', flashcardSchema);
