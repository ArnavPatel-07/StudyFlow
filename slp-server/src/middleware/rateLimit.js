const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const make = (windowMs, limit, message, keyGenerator) =>
  rateLimit({
    windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    keyGenerator,
    skip: () => process.env.RATE_LIMIT_OFF === 'true', // tests only
    handler: (req, res) => res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message } }),
  });

const byUserOrIp = (req) => req.user?.id || ipKeyGenerator(req.ip);

module.exports = {
  api:  make(15 * 60 * 1000, 600, 'Too many requests. Please slow down.'),
  auth: make(15 * 60 * 1000, 30, 'Too many attempts. Please try again in 15 minutes.'),
  ai:   make(60 * 1000, 15, 'AI is busy. Please wait a minute and try again.', byUserOrIp),
};
