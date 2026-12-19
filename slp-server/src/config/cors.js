const isOriginAllowed = (origin) => {
  if (!origin) return true; // curl, Postman, server-to-server
  const list = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  if (list.includes(origin)) return true;
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
};
module.exports = { isOriginAllowed };
