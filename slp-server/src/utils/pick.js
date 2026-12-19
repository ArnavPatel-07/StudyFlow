// Whitelist fields from req.body so clients can never overwrite userId, isDeleted, aiSummary, etc.
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj && obj[k] !== undefined).map((k) => [k, obj[k]]));

// '', null => null; invalid => throws; else Date
const { HttpError } = require('./errors');
const parseDate = (v, field = 'date') => {
  if (v === '' || v === null || v === undefined) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `Invalid ${field}`);
  return d;
};

const cleanTags = (tags) =>
  Array.isArray(tags) ? [...new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))].slice(0, 10) : [];

module.exports = { pick, parseDate, cleanTags };
