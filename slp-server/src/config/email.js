const nodemailer = require('nodemailer');

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let transporter = null;
const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
  }
  return transporter;
};

// purpose: 'verify' (sign-up) | 'reset' (forgot password)
const sendOTP = async (toEmail, otp, name, purpose = 'verify') => {
  // Development convenience: no mail credentials => print the OTP so you can still test the flow.
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    if (process.env.NODE_ENV === 'production') throw new Error('Email service is not configured');
    console.log(`\n[DEV] OTP for ${toEmail}: ${otp}\n`);
    return;
  }

  const isReset = purpose === 'reset';
  await getTransporter().sendMail({
    from: `"StudyFlow" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: isReset ? 'Reset your StudyFlow password' : 'Verify your StudyFlow account',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
        <div style="text-align: center; margin-bottom: 32px;">
          <h1 style="color: #6366F1; font-size: 28px; margin: 0;">📚 StudyFlow</h1>
        </div>
        <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 16px; padding: 32px;">
          <h2 style="color: #0F172A; margin-top: 0;">Hi ${esc(name)} 👋</h2>
          <p style="color: #475569;">${isReset ? 'Use the OTP below to reset your password.' : 'Thanks for signing up. Use the OTP below to verify your email address.'}</p>
          <div style="text-align: center; margin: 32px 0;">
            <div style="display: inline-block; background: linear-gradient(135deg, #6366F1, #4F46E5); color: white; font-size: 36px; font-weight: bold; letter-spacing: 8px; padding: 16px 32px; border-radius: 12px;">${esc(otp)}</div>
          </div>
          <p style="color: #475569;">This OTP expires in <strong>10 minutes</strong>.</p>
          <p style="color: #94A3B8; font-size: 13px;">${isReset ? "If you didn't request a password reset, you can ignore this email." : "If you didn't create a StudyFlow account, ignore this email."}</p>
        </div>
      </div>`,
  });
};

module.exports = { sendOTP };
