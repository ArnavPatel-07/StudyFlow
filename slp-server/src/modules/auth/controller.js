const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('./User');
const OTP = require('./OTP');
const { sendOTP } = require('../../config/email');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { effectiveStreak } = require('../../utils/activity');

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const generateToken = (user) => jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const generateOTP = () => String(crypto.randomInt(100000, 1000000)); // cryptographically secure
const hashOTP = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');
const isValidEmail = (email) => typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const normEmail = (email) => String(email || '').trim().toLowerCase();

const userPayload = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  streak: effectiveStreak(u),
  longestStreak: u.longestStreak || 0,
  gender: u.gender || 'prefer_not_to_say',
  institution: u.institution || '',
  yearOfStudy: u.yearOfStudy || '',
  studyGoal: u.studyGoal || '',
  fieldOfStudy: u.fieldOfStudy || '',
});

// Shared OTP check with expiry + attempt limiting. Throws HttpError on any failure.
async function checkOTP(email, otp, purpose, notFoundMsg, expiredMsg) {
  const record = await OTP.findOne({ email, purpose });
  if (!record) throw new HttpError(400, notFoundMsg);
  if (new Date() > record.expiresAt) {
    await OTP.deleteOne({ _id: record._id });
    throw new HttpError(400, expiredMsg);
  }
  if (record.otpHash !== hashOTP(otp)) {
    record.attempts += 1;
    if (record.attempts >= MAX_ATTEMPTS) {
      await OTP.deleteOne({ _id: record._id });
      throw new HttpError(429, 'Too many wrong attempts. Please request a new OTP.', 'OTP_LOCKED');
    }
    await record.save();
    throw new HttpError(400, `Invalid OTP. ${MAX_ATTEMPTS - record.attempts} attempt(s) left.`);
  }
  return record;
}

exports.register = async (req, res) => {
  const { name, password } = req.body;
  const email = normEmail(req.body.email);

  if (!name || !email || !password) throw new HttpError(400, 'All fields are required');
  if (!isValidEmail(email)) throw new HttpError(400, 'Invalid email format');
  if (String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (await User.findOne({ email })) throw new HttpError(400, 'Email already registered');

  const hashed = await bcrypt.hash(String(password), 10);
  await OTP.deleteMany({ email });
  const otp = generateOTP();
  await OTP.create({ email, purpose: 'register', otpHash: hashOTP(otp), name: String(name).trim(), password: hashed, expiresAt: new Date(Date.now() + OTP_TTL_MS) });
  await sendOTP(email, otp, String(name).trim(), 'verify');

  sendSuccess(res, { email }, 200, 'OTP sent to your email.');
};

exports.verifyOTP = async (req, res) => {
  const email = normEmail(req.body.email);
  const { otp } = req.body;
  if (!email || !otp) throw new HttpError(400, 'Email and OTP are required');

  const record = await checkOTP(email, otp, 'register',
    'OTP expired or not found. Please register again.', 'OTP has expired. Please register again.');

  const user = await User.create({ name: record.name, email: record.email, password: record.password });
  await OTP.deleteMany({ email });

  sendSuccess(res, { token: generateToken(user), user: userPayload(user) }, 201, 'Email verified successfully!');
};

exports.resendOTP = async (req, res) => {
  const email = normEmail(req.body.email);
  const record = await OTP.findOne({ email, purpose: 'register' });
  if (!record) throw new HttpError(400, 'No pending registration found for this email.');

  const otp = generateOTP();
  record.otpHash = hashOTP(otp);
  record.attempts = 0;
  record.expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await record.save();
  await sendOTP(email, otp, record.name, 'verify');

  sendSuccess(res, null, 200, 'OTP resent successfully.');
};

exports.login = async (req, res) => {
  const email = normEmail(req.body.email);
  const { password } = req.body;
  if (!email || !password) throw new HttpError(400, 'Email and password required');
  if (!isValidEmail(email)) throw new HttpError(400, 'Invalid email format');

  const user = await User.findOne({ email });
  if (!user) throw new HttpError(401, 'No account found with this email. Please register first.');
  if (!(await bcrypt.compare(String(password), user.password))) throw new HttpError(401, 'Incorrect password. Please try again.');

  await User.updateOne({ _id: user._id }, { lastActive: new Date() });
  sendSuccess(res, { token: generateToken(user), user: userPayload(user) });
};

exports.getMe = async (req, res) => {
  const user = await User.findById(req.user.id).select('-password');
  if (!user) throw new HttpError(404, 'User not found');
  sendSuccess(res, userPayload(user));
};

// FORGOT PASSWORD step 1: send OTP (only if the email is registered)
exports.forgotPassword = async (req, res) => {
  const email = normEmail(req.body.email);
  if (!isValidEmail(email)) throw new HttpError(400, 'Valid email is required');

  const user = await User.findOne({ email });
  if (!user) throw new HttpError(404, 'No account found with this email. Please register first.');

  await OTP.deleteMany({ email });
  const otp = generateOTP();
  await OTP.create({ email, purpose: 'reset', otpHash: hashOTP(otp), name: user.name, password: user.password, expiresAt: new Date(Date.now() + OTP_TTL_MS) });
  await sendOTP(email, otp, user.name, 'reset');

  sendSuccess(res, { email }, 200, 'OTP sent to your registered email.');
};

// FORGOT PASSWORD step 2: verify OTP
exports.verifyForgotOTP = async (req, res) => {
  const email = normEmail(req.body.email);
  const { otp } = req.body;
  if (!email || !otp) throw new HttpError(400, 'Email and OTP are required');

  const record = await checkOTP(email, otp, 'reset',
    'OTP expired. Please request a new one.', 'OTP has expired. Please request a new one.');
  record.verified = true;
  await record.save();

  sendSuccess(res, null, 200, 'OTP verified. You can now reset your password.');
};

// FORGOT PASSWORD step 3: set the new password (only after OTP verified)
exports.resetPassword = async (req, res) => {
  const email = normEmail(req.body.email);
  const { newPassword } = req.body;
  if (!email || !newPassword) throw new HttpError(400, 'All fields are required');
  if (String(newPassword).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');

  const record = await OTP.findOne({ email, purpose: 'reset', verified: true });
  if (!record || new Date() > record.expiresAt) throw new HttpError(400, 'OTP not verified. Please complete verification first.');

  await User.updateOne({ email }, { password: await bcrypt.hash(String(newPassword), 10) });
  await OTP.deleteMany({ email });

  sendSuccess(res, null, 200, 'Password reset successfully. Please login with your new password.');
};

exports.updateProfile = async (req, res) => {
  const { name, gender, institution, yearOfStudy, studyGoal, fieldOfStudy } = req.body;
  if (!name || !String(name).trim()) throw new HttpError(400, 'Name is required');

  const user = await User.findByIdAndUpdate(
    req.user.id,
    { name: String(name).trim().slice(0, 80), gender, institution, yearOfStudy, studyGoal, fieldOfStudy },
    { new: true, runValidators: true }
  ).select('-password');
  if (!user) throw new HttpError(404, 'User not found');

  sendSuccess(res, userPayload(user), 200, 'Profile updated successfully');
};
