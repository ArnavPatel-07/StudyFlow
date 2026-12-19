const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  email:     { type: String, required: true, index: true },
  purpose:   { type: String, enum: ['register', 'reset'], required: true },
  otpHash:   { type: String, required: true },   // sha256 of the code, never the code itself
  verified:  { type: Boolean, default: false },  // set once a reset OTP has been confirmed
  attempts:  { type: Number, default: 0 },       // brute-force guard: max 5 wrong tries
  name:      { type: String, required: true },
  password:  { type: String, required: true },   // already bcrypt-hashed
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL: Mongo deletes expired OTPs

module.exports = mongoose.model('OTP', otpSchema);
