const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name:          { type: String, required: true, trim: true },
  email:         { type: String, required: true, unique: true, lowercase: true },
  password:      { type: String, required: true },
  role:          { type: String, enum: ['student', 'admin'], default: 'student' },
  streak:        { type: Number, default: 0 },
  longestStreak: { type: Number, default: 0 },
  lastStreakDate:{ type: Date, default: null },
  lastActive:    { type: Date, default: Date.now },
  gender:        { type: String, default: 'prefer_not_to_say' },
  institution:   { type: String, default: '' },
  yearOfStudy:   { type: String, default: '' },
  studyGoal:     { type: String, default: '' },
  fieldOfStudy:  { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
