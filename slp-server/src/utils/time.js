// All "day" logic (streaks, charts, reminders) runs in the app's timezone, not UTC.
const offsetMin = () => parseInt(process.env.APP_TZ_OFFSET_MIN ?? '330', 10);

const toLocal = (d = new Date()) => new Date(new Date(d).getTime() + offsetMin() * 60000);
const dayKey = (d = new Date()) => toLocal(d).toISOString().slice(0, 10);
const hourOf = (d = new Date()) => toLocal(d).getUTCHours();

const tzString = () => {
  const m = offsetMin();
  const sign = m < 0 ? '-' : '+';
  const a = Math.abs(m);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
};

// UTC instant of local midnight for the day containing d
const startOfLocalDay = (d = new Date()) => {
  const l = toLocal(d);
  l.setUTCHours(0, 0, 0, 0);
  return new Date(l.getTime() - offsetMin() * 60000);
};

const addDays = (d, n) => new Date(new Date(d).getTime() + n * 86400000);

const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

// ['2026-12-12', ..., '2026-12-18'] in local time, oldest first
const lastNDayKeys = (n = 7) =>
  Array.from({ length: n }, (_, i) => dayKey(addDays(new Date(), -(n - 1 - i))));

module.exports = { dayKey, hourOf, tzString, startOfLocalDay, addDays, hourLabel, lastNDayKeys, offsetMin };
