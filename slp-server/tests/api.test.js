// End-to-end tests: real Express app + real MongoDB + real Socket.io + a fake Hugging Face server.
// Run with a MongoDB available at MONGODB_URI:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const mongoose = require('mongoose');
const { io: ioClient } = require('socket.io-client');

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_OFF = 'true';
process.env.DISABLE_SCHEDULER = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';
delete process.env.HF_TOKEN; delete process.env.EMAIL_USER; delete process.env.EMAIL_PASS;

const app = require('../src/app');
const socket = require('../src/socket');
const ai = require('../src/config/ai');
const aiController = require('../src/modules/ai/controller');
const { runTaskReminders } = require('../src/utils/scheduler');
const { dayKey, startOfLocalDay } = require('../src/utils/time');
const User = require('../src/modules/auth/User');
const Note = require('../src/modules/notes/Note');
const Task = require('../src/modules/tasks/Task');
const Notification = require('../src/modules/notifications/Notification');
const ActivityLog = require('../src/modules/activity/ActivityLog');

// capture the OTP that the dev email fallback prints
const otps = {};
const realLog = console.log;
console.log = (...a) => { const m = String(a[0]).match(/OTP for (\S+): (\d{6})/); if (m) otps[m[1]] = m[2]; else realLog(...a); };

let server, base, fakeHF, fakeMode = 'good';
const sockets = [];

const call = async (method, path, { token, body } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch { /* none */ }
  return { status: r.status, body: json, headers: r.headers };
};
const signup = async (name, email) => {
  const r = await call('POST', '/api/v1/auth/register', { body: { name, email, password: 'secret123' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const v = await call('POST', '/api/v1/auth/verify-otp', { body: { email, otp: otps[email] } });
  assert.equal(v.status, 201, JSON.stringify(v.body));
  return { token: v.body.data.token, id: v.body.data.user.id };
};
const connect = (token) => new Promise((resolve, reject) => {
  const s = ioClient(base, { auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  s.on('connect', () => resolve(s)); s.on('connect_error', (e) => reject(e));
});
const emitAck = (s, ev, payload) => new Promise((res) => s.emit(ev, payload, res));
const once = (s, ev, ms = 3000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(`timeout waiting for ${ev}`)), ms); s.once(ev, (d) => { clearTimeout(t); res(d); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const NOTE_TEXT = 'Overfitting is when a model memorises the training data and performs poorly on new data. Cross-validation: a technique that splits data into folds to estimate how well a model generalises. Regularization is a method that penalises model complexity to reduce overfitting.';

let A, B, C; // three users

test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = http.createServer(app); socket.init(server);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  // Fake Hugging Face (OpenAI-compatible) server
  fakeHF = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => (body += c));
    req.on('end', () => {
      const msgs = JSON.parse(body).messages; const sys = msgs[0].content;
      let content;
      if (fakeMode === 'garbage') content = 'I am sorry, I cannot do that.';
      else if (fakeMode === 'down') { res.writeHead(500); return res.end('{"error":"boom"}'); }
      else if (/flashcards/i.test(sys)) content = 'Here you go:\n```json\n[{"front":"What is overfitting?","back":"Memorising training data."},{"front":"Why use cross-validation?","back":"To estimate generalisation."},{"front":"","back":"bad card"}]\n```';
      else if (/study coach/i.test(sys)) content = '[{"title":"Revise due cards","text":"You have cards waiting.","action":"revise"},{"title":"Odd action","text":"Unknown action falls back.","action":"hack"},{"title":"Third","text":"Another.","action":"timer"}]';
      else content = '• Overfitting hurts generalisation\n• Cross-validation estimates performance';
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 0, model: 'fake', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] }));
    });
  });
  await new Promise((r) => fakeHF.listen(0, r));
});

test.after(async () => {
  sockets.forEach((s) => s.close());
  await new Promise((r) => fakeHF.close(r));
  await new Promise((r) => server.close(r));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---------------------------------------------------------------- basics
test('health, 404 and malformed JSON', async () => {
  const h = await call('GET', '/health');
  assert.equal(h.status, 200); assert.equal(h.body.database, 'connected');
  assert.equal((await call('GET', '/nope')).status, 404);
  const bad = await fetch(base + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
});

test('protected routes reject missing and forged tokens', async () => {
  assert.equal((await call('GET', '/api/v1/notes')).status, 401);
  assert.equal((await call('GET', '/api/v1/notes', { token: 'demo_token' })).status, 401);
});

// ---------------------------------------------------------------- auth
test('auth: validation, OTP lockout, verify, login, me, duplicate', async () => {
  const reg = (b) => call('POST', '/api/v1/auth/register', { body: b });
  assert.equal((await reg({ name: 'x' })).status, 400);
  assert.equal((await reg({ name: 'x', email: 'bad', password: 'secret123' })).status, 400);
  assert.equal((await reg({ name: 'x', email: 'a@b.co', password: '123' })).status, 400);

  // brute force protection: 5 wrong guesses burn the OTP, even the right code is then rejected
  assert.equal((await reg({ name: 'Lock', email: 'lock@t.co', password: 'secret123' })).status, 200);
  const wrong = otps['lock@t.co'] === '000000' ? '111111' : '000000';
  let last;
  for (let i = 0; i < 5; i++) last = await call('POST', '/api/v1/auth/verify-otp', { body: { email: 'lock@t.co', otp: wrong } });
  assert.equal(last.status, 429);
  assert.equal((await call('POST', '/api/v1/auth/verify-otp', { body: { email: 'lock@t.co', otp: otps['lock@t.co'] } })).status, 400);

  A = await signup('Alice', 'alice@t.co');
  B = await signup('Bob', 'bob@t.co');
  C = await signup('Carol', 'carol@t.co');
  assert.equal((await reg({ name: 'Alice', email: 'ALICE@t.co', password: 'secret123' })).status, 400); // case-insensitive duplicate

  const login = await call('POST', '/api/v1/auth/login', { body: { email: 'alice@t.co', password: 'secret123' } });
  assert.equal(login.status, 200); assert.equal(login.body.data.user.role, 'student');
  assert.equal((await call('POST', '/api/v1/auth/login', { body: { email: 'alice@t.co', password: 'wrong' } })).status, 401);
  const me = await call('GET', '/api/v1/auth/me', { token: A.token });
  assert.equal(me.body.data.email, 'alice@t.co'); assert.equal(me.body.data.streak, 0);
  assert.ok(!('password' in me.body.data));
});

test('auth: forgot-password flow needs verified OTP and then works', async () => {
  const email = 'alice@t.co';
  assert.equal((await call('POST', '/api/v1/auth/forgot-password', { body: { email: 'ghost@t.co' } })).status, 404);
  assert.equal((await call('POST', '/api/v1/auth/reset-password', { body: { email, newPassword: 'newpass123' } })).status, 400); // not verified
  assert.equal((await call('POST', '/api/v1/auth/forgot-password', { body: { email } })).status, 200);
  assert.equal((await call('POST', '/api/v1/auth/reset-password', { body: { email, newPassword: 'newpass123' } })).status, 400); // still not verified
  assert.equal((await call('POST', '/api/v1/auth/verify-forgot-otp', { body: { email, otp: otps[email] } })).status, 200);
  assert.equal((await call('POST', '/api/v1/auth/reset-password', { body: { email, newPassword: 'new' } })).status, 400);
  assert.equal((await call('POST', '/api/v1/auth/reset-password', { body: { email, newPassword: 'newpass123' } })).status, 200);
  assert.equal((await call('POST', '/api/v1/auth/login', { body: { email, password: 'secret123' } })).status, 401);
  assert.equal((await call('POST', '/api/v1/auth/login', { body: { email, password: 'newpass123' } })).status, 200);
});

test('auth: a pending sign-up OTP cannot be used to reset someone\'s password', async () => {
  await call('POST', '/api/v1/auth/register', { body: { name: 'Dan', email: 'dan@t.co', password: 'secret123' } });
  const r = await call('POST', '/api/v1/auth/verify-forgot-otp', { body: { email: 'dan@t.co', otp: otps['dan@t.co'] } });
  assert.equal(r.status, 400);
});

test('profile update is whitelisted and validated', async () => {
  const r = await call('PUT', '/api/v1/auth/profile', { token: A.token, body: { name: 'Alice K', institution: 'UPES', role: 'admin', streak: 999 } });
  assert.equal(r.status, 200); assert.equal(r.body.data.name, 'Alice K');
  assert.equal(r.body.data.role, 'student'); assert.equal(r.body.data.streak, 0);
  assert.equal((await call('PUT', '/api/v1/auth/profile', { token: A.token, body: { name: '  ' } })).status, 400);
});

// ---------------------------------------------------------------- notes
let noteId;
test('notes: CRUD, validation, mass-assignment protection, privacy', async () => {
  assert.equal((await call('POST', '/api/v1/notes', { token: A.token, body: { content: 'no title' } })).status, 400);
  const c = await call('POST', '/api/v1/notes', { token: A.token, body: { title: 'ML basics', content: NOTE_TEXT, subject: 'Machine Learning', userId: B.id, isDeleted: true, aiSummary: 'hacked' } });
  assert.equal(c.status, 201); noteId = c.body.data._id;
  assert.equal(c.body.data.userId, A.id); assert.equal(c.body.data.isDeleted, false); assert.equal(c.body.data.aiSummary, null);

  const list = await call('GET', '/api/v1/notes', { token: A.token });
  assert.equal(list.body.data.length, 1); assert.equal(list.headers.get('x-total-count'), '1');
  assert.equal(list.body.data[0].userId, A.id);
  assert.equal((await call('GET', '/api/v1/notes', { token: B.token })).body.data.length, 0);
  assert.equal((await call('GET', `/api/v1/notes/${noteId}`, { token: B.token })).status, 404);
  assert.equal((await call('PUT', `/api/v1/notes/${noteId}`, { token: B.token, body: { title: 'x' } })).status, 404);
  assert.equal((await call('DELETE', `/api/v1/notes/${noteId}`, { token: B.token })).status, 404);
  assert.equal((await call('GET', '/api/v1/notes/not-an-id', { token: A.token })).status, 404);

  const search = await call('GET', '/api/v1/notes?search=overfitting', { token: A.token });
  assert.equal(search.body.data.length, 1);
  assert.equal((await call('GET', '/api/v1/notes?subject[$ne]=x', { token: A.token })).status, 200); // operator injection is ignored

  const u = await call('PUT', `/api/v1/notes/${noteId}`, { token: A.token, body: { title: 'ML basics v2', userId: B.id } });
  assert.equal(u.body.data.title, 'ML basics v2'); assert.equal(u.body.data.userId, A.id);
  assert.equal((await call('PUT', `/api/v1/notes/${noteId}`, { token: A.token, body: { title: '' } })).status, 400);
});

// ---------------------------------------------------------------- tasks
let taskId;
test('tasks: create (empty due date), validation, status, completedAt, soft delete', async () => {
  assert.equal((await call('POST', '/api/v1/tasks', { token: A.token, body: { title: '' } })).status, 400);
  assert.equal((await call('POST', '/api/v1/tasks', { token: A.token, body: { title: 'x', dueDate: 'garbage' } })).status, 400);
  assert.equal((await call('POST', '/api/v1/tasks', { token: A.token, body: { title: 'x', priority: 'urgent' } })).status, 400);

  const c = await call('POST', '/api/v1/tasks', { token: A.token, body: { title: 'Read ch5', description: '', priority: 'high', dueDate: '' } }); // exactly what the client sends
  assert.equal(c.status, 201); taskId = c.body.data._id; assert.equal(c.body.data.dueDate ?? null, null);

  assert.equal((await call('PATCH', `/api/v1/tasks/${taskId}/status`, { token: A.token, body: { status: 'nope' } })).status, 400);
  const done = await call('PATCH', `/api/v1/tasks/${taskId}/status`, { token: A.token, body: { status: 'done' } });
  assert.equal(done.body.data.status, 'done'); assert.ok(done.body.data.completedAt);
  const back = await call('PATCH', `/api/v1/tasks/${taskId}/status`, { token: A.token, body: { status: 'todo' } });
  assert.equal(back.body.data.completedAt, null);

  assert.equal((await call('PATCH', `/api/v1/tasks/${taskId}/status`, { token: B.token, body: { status: 'done' } })).status, 404);
  const upd = await call('PUT', `/api/v1/tasks/${taskId}`, { token: A.token, body: { title: 'Read ch5 (v2)', userId: B.id, reminderAt: '2030-01-01T10:00:00Z' } });
  assert.equal(upd.body.data.title, 'Read ch5 (v2)'); assert.equal(upd.body.data.userId, A.id); assert.equal(upd.body.data.reminded, false);

  const tmp = await call('POST', '/api/v1/tasks', { token: A.token, body: { title: 'temp' } });
  assert.equal((await call('DELETE', `/api/v1/tasks/${tmp.body.data._id}`, { token: A.token })).status, 200);
  assert.equal((await call('DELETE', `/api/v1/tasks/${tmp.body.data._id}`, { token: A.token })).status, 404); // already gone
  assert.equal((await call('GET', '/api/v1/tasks', { token: A.token })).body.data.length, 1);
});

test('scheduler: task reminder fires once, creates a notification', async () => {
  const t = await call('POST', '/api/v1/tasks', { token: A.token, body: { title: 'Lab report', reminderAt: new Date(Date.now() - 1000).toISOString() } });
  assert.ok((await runTaskReminders()) >= 1);
  await runTaskReminders(); // second run must not duplicate
  const n = await Notification.find({ userId: A.id, type: 'task_reminder' });
  assert.equal(n.length, 1); assert.equal(n[0].body, 'Lab report');
  assert.equal((await Task.findById(t.body.data._id)).reminded, true);
  const list = await call('GET', '/api/v1/notifications', { token: A.token });
  assert.equal(list.body.data.unreadCount, 1);
  await call('PATCH', `/api/v1/notifications/${list.body.data.items[0]._id}/read`, { token: A.token });
  assert.equal((await call('GET', '/api/v1/notifications', { token: A.token })).body.data.unreadCount, 0);
  assert.equal((await call('PATCH', `/api/v1/notifications/${list.body.data.items[0]._id}/read`, { token: B.token })).status, 404);
});

// ---------------------------------------------------------------- AI (fallback mode: no HF_TOKEN)
test('AI without a token degrades gracefully instead of crashing', async () => {
  aiController._clearCache();
  const s = await call('POST', `/api/v1/ai/summarize/${noteId}`, { token: A.token });
  assert.equal(s.status, 200); assert.equal(s.body.data.source, 'fallback'); assert.ok(s.body.data.summary.startsWith('• '));
  assert.equal((await Note.findById(noteId)).aiSummary, null); // fallback output is never cached

  const r = await call('GET', '/api/v1/ai/recommendations', { token: A.token });
  assert.equal(r.status, 200); assert.equal(r.body.data.source, 'fallback'); assert.equal(r.body.data.recommendations.length, 3);

  assert.equal((await call('POST', '/api/v1/ai/ask', { token: A.token, body: { noteId, question: 'What is overfitting?' } })).status, 503);
  assert.equal((await call('POST', `/api/v1/ai/summarize/${noteId}`, { token: B.token })).status, 404);

  const short = await call('POST', '/api/v1/notes', { token: A.token, body: { title: 'tiny', content: 'hi' } });
  assert.equal((await call('POST', `/api/v1/ai/summarize/${short.body.data._id}`, { token: A.token })).status, 400);
});

test('revision: flashcards generated with the rule-based fallback, duplicates skipped', async () => {
  const g = await call('POST', `/api/v1/revision/generate/${noteId}`, { token: A.token, body: { count: 5 } });
  assert.equal(g.status, 201); assert.equal(g.body.data.source, 'fallback'); assert.ok(g.body.data.created >= 2);
  const again = await call('POST', `/api/v1/revision/generate/${noteId}`, { token: A.token, body: {} });
  assert.equal(again.body.data.created, 0); assert.ok(again.body.data.skippedDuplicates >= 2);
  assert.equal((await call('POST', `/api/v1/revision/generate/${noteId}`, { token: B.token })).status, 404);
});

// ---------------------------------------------------------------- AI (real code path against the fake HF server)
test('AI with a Hugging Face endpoint: summary cached, JSON in code fences parsed, bad items dropped', async () => {
  process.env.HF_TOKEN = 'hf_test'; process.env.HF_BASE_URL = `http://127.0.0.1:${fakeHF.address().port}/v1`; process.env.HF_MODEL = 'test/model';
  ai._reset(); aiController._clearCache(); fakeMode = 'good';

  const s = await call('POST', `/api/v1/ai/summarize/${noteId}`, { token: A.token });
  assert.equal(s.body.data.source, 'huggingface'); assert.equal(s.body.data.model, 'test/model');
  const cached = await call('POST', `/api/v1/ai/summarize/${noteId}`, { token: A.token });
  assert.equal(cached.body.data.cached, true);
  await call('PUT', `/api/v1/notes/${noteId}`, { token: A.token, body: { content: NOTE_TEXT + ' Extra sentence added later on.' } });
  assert.equal((await Note.findById(noteId)).aiSummary, null); // editing invalidates the cached summary

  const r = await call('GET', '/api/v1/ai/recommendations?refresh=true', { token: A.token });
  assert.equal(r.body.data.source, 'huggingface');
  assert.deepEqual(r.body.data.recommendations.map((x) => x.action), ['revise', 'notes', 'timer']); // unknown action sanitised
  assert.equal((await call('GET', '/api/v1/ai/recommendations', { token: A.token })).body.data.cached, true);

  const n2 = await call('POST', '/api/v1/notes', { token: A.token, body: { title: 'ML 2', subject: 'Machine Learning', content: NOTE_TEXT } });
  const g = await call('POST', `/api/v1/revision/generate/${n2.body.data._id}`, { token: A.token, body: { count: 5 } });
  assert.equal(g.body.data.source, 'ai'); assert.equal(g.body.data.created, 2); // third card had an empty question

  const ask = await call('POST', '/api/v1/ai/ask', { token: A.token, body: { noteId, question: 'What is overfitting?' } });
  assert.equal(ask.status, 200); assert.ok(ask.body.data.answer);
  assert.equal((await call('POST', '/api/v1/ai/ask', { token: A.token, body: { noteId, question: '?' } })).status, 400);
});

test('AI failure modes fall back instead of returning 500', async () => {
  aiController._clearCache();
  for (const mode of ['garbage', 'down']) {
    fakeMode = mode; ai._reset();
    const r = await call('GET', '/api/v1/ai/recommendations?refresh=true', { token: A.token });
    assert.equal(r.status, 200); assert.equal(r.body.data.source, 'fallback'); assert.equal(r.body.data.recommendations.length, 3);
    const s = await call('POST', `/api/v1/ai/summarize/${noteId}`, { token: A.token });
    assert.equal(s.status, 200); assert.equal(s.body.data.source, 'fallback');
  }
  fakeMode = 'good'; delete process.env.HF_TOKEN; ai._reset();
  assert.equal((await Note.findById(noteId)).aiSummary, null); // the refusal text was never cached
});

// ---------------------------------------------------------------- revision (SM-2 via API)
test('revision: due queue, SM-2 scheduling, stats, validation, ownership', async () => {
  const due = await call('GET', '/api/v1/revision/due', { token: A.token });
  assert.ok(due.body.data.dueCount >= 4); assert.equal(due.body.data.cards.length, due.body.data.dueCount);
  const card = due.body.data.cards[0];

  assert.equal((await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: A.token, body: { quality: 9 } })).status, 400);
  assert.equal((await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: A.token, body: {} })).status, 400);
  assert.equal((await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: B.token, body: { quality: 4 } })).status, 404);

  const r1 = await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: A.token, body: { quality: 4 } });
  assert.equal(r1.body.data.nextReviewInDays, 1);
  const r2 = await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: A.token, body: { quality: 4 } });
  assert.equal(r2.body.data.nextReviewInDays, 6);
  const r3 = await call('POST', `/api/v1/revision/cards/${card._id}/review`, { token: A.token, body: { quality: 1 } });
  assert.equal(r3.body.data.nextReviewInDays, 1); assert.equal(r3.body.data.card.lapses, 1); assert.equal(r3.body.data.card.repetitions, 0);

  const after = await call('GET', '/api/v1/revision/due', { token: A.token });
  assert.equal(after.body.data.dueCount, due.body.data.dueCount - 1); // reviewed card left today's queue

  const stats = await call('GET', '/api/v1/revision/stats', { token: A.token });
  assert.equal(stats.body.data.total, due.body.data.totalCards); assert.ok(stats.body.data.bySubject.length >= 1);

  const manual = await call('POST', '/api/v1/revision/cards', { token: A.token, body: { front: 'Q?', back: 'A.', subject: 'Math' } });
  assert.equal(manual.status, 201);
  assert.equal((await call('POST', '/api/v1/revision/cards', { token: A.token, body: { front: 'only front' } })).status, 400);
  assert.equal((await call('DELETE', `/api/v1/revision/cards/${manual.body.data._id}`, { token: A.token })).status, 200);
  assert.equal((await call('GET', '/api/v1/revision/cards', { token: B.token })).body.data.length, 0);
});

// ---------------------------------------------------------------- activity + analytics
test('study sessions, streak, overview charts (timezone-safe), insights, progress', async () => {
  assert.equal((await call('POST', '/api/v1/activity/study-session', { token: A.token, body: { minutes: 0 } })).status, 400);
  assert.equal((await call('POST', '/api/v1/activity/study-session', { token: A.token, body: { minutes: 9999 } })).status, 400);
  assert.equal((await call('POST', '/api/v1/activity/study-session', { token: A.token, body: { minutes: 25, subject: 'Machine Learning' } })).status, 201);
  await call('POST', '/api/v1/activity/study-session', { token: A.token, body: { minutes: 30, subject: 'Machine Learning' } });

  const me = await call('GET', '/api/v1/auth/me', { token: A.token });
  assert.equal(me.body.data.streak, 1); // two sessions on one day still counts as 1

  const ov = (await call('GET', '/api/v1/analytics/overview', { token: A.token })).body.data;
  assert.equal(ov.days.length, 7); assert.equal(ov.days.at(-1), dayKey());
  assert.equal(ov.stats.studyMinutesWeek, 55); assert.equal(ov.stats.streak, 1);
  assert.equal(ov.studyActivity.find((d) => d._id === dayKey()).count, 55);
  assert.ok(ov.reviewsActivity.find((d) => d._id === dayKey()).count >= 3);
  assert.ok(ov.stats.totalNotes >= 2 && ov.stats.dueCards >= 1);
  assert.equal(ov.stats.doneTasks, 0); assert.equal(ov.stats.completionRate, 0);

  // build a clear 8 PM habit and check the insight picks it up
  const eight = new Date(startOfLocalDay().getTime() + 20 * 3600000 + 5 * 60000);
  await ActivityLog.insertMany(Array.from({ length: 40 }, () => ({ userId: A.id, type: 'card_reviewed', createdAt: eight })));
  const ins = (await call('GET', '/api/v1/analytics/insights', { token: A.token })).body.data;
  assert.equal(ins.bestStudyHour, 20); assert.equal(ins.bestStudyLabel, '8 PM'); assert.equal(ins.hourly.length, 24);
  assert.ok(ins.productivityScore >= 0 && ins.productivityScore <= 100);
  assert.ok(ins.reminders.some((r) => r.type === 'pattern') && ins.reminders.some((r) => r.type === 'revision'));

  const prog = (await call('GET', '/api/v1/analytics/progress', { token: A.token })).body.data;
  const ml = prog.subjects.find((s) => s.subject === 'Machine Learning');
  assert.equal(ml.studyMinutes, 55); assert.ok(ml.reviews >= 3); assert.ok(ml.cards >= 2);

  const empty = (await call('GET', '/api/v1/analytics/insights', { token: C.token })).body.data; // brand-new user: no crash, no fake claims
  assert.equal(empty.productivityScore, 0); assert.equal(empty.bestStudyHour, null);
  assert.equal((await call('GET', '/api/v1/activity?limit=5', { token: A.token })).body.data.length, 5);
});

test('streak breaks when a day is missed and counts consecutive days', async () => {
  const yesterday = new Date(Date.now() - 86400000);
  await User.updateOne({ _id: A.id }, { streak: 4, lastStreakDate: yesterday });
  assert.equal((await call('GET', '/api/v1/auth/me', { token: A.token })).body.data.streak, 4); // still alive today
  await call('POST', '/api/v1/activity/study-session', { token: A.token, body: { minutes: 10 } });
  assert.equal((await call('GET', '/api/v1/auth/me', { token: A.token })).body.data.streak, 5); // yesterday + today
  await User.updateOne({ _id: A.id }, { lastStreakDate: new Date(Date.now() - 3 * 86400000) });
  assert.equal((await call('GET', '/api/v1/auth/me', { token: A.token })).body.data.streak, 0); // 3 days ago => broken
});

// ---------------------------------------------------------------- groups + sharing
let groupId, joinCode;
test('groups: create, join, share notes, permissions, leave and delete', async () => {
  assert.equal((await call('POST', '/api/v1/groups', { token: A.token, body: { name: 'x' } })).status, 400);
  const g = await call('POST', '/api/v1/groups', { token: A.token, body: { name: 'CSE Prep', description: 'exam' } });
  assert.equal(g.status, 201); groupId = g.body.data._id; joinCode = g.body.data.joinCode;
  assert.match(joinCode, /^[A-Z2-9]{6}$/); assert.equal(g.body.data.role, 'owner');

  assert.equal((await call('POST', '/api/v1/groups/join', { token: B.token, body: { code: 'ZZZZZZ' } })).status, 404);
  assert.equal((await call('POST', '/api/v1/groups/join', { token: B.token, body: { code: 'abc' } })).status, 400);
  const j = await call('POST', '/api/v1/groups/join', { token: B.token, body: { code: joinCode.toLowerCase() } });
  assert.equal(j.status, 200); assert.equal(j.body.data.memberCount, 2); assert.equal(j.body.data.role, 'member');
  assert.equal((await call('POST', '/api/v1/groups/join', { token: B.token, body: { code: joinCode } })).body.data.memberCount, 2); // idempotent

  assert.ok((await Notification.countDocuments({ userId: A.id, type: 'group_joined' })) === 1); // owner was notified
  const detail = (await call('GET', `/api/v1/groups/${groupId}`, { token: B.token })).body.data;
  assert.equal(detail.members.length, 2); assert.deepEqual(detail.members.map((m) => m.role).sort(), ['member', 'owner']); assert.ok(detail.members.every((m) => m.name));
  assert.equal(detail.role, 'member');
  assert.equal((await call('GET', `/api/v1/groups/${groupId}`, { token: C.token })).status, 404); // outsiders can't see it

  // share
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/notes/${noteId}`, { token: B.token })).status, 404); // not B's note
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/notes/${noteId}`, { token: A.token })).status, 200);
  assert.equal((await Notification.countDocuments({ userId: B.id, type: 'note_shared' })), 1);

  assert.equal((await call('GET', `/api/v1/notes/${noteId}`, { token: B.token })).status, 200);
  assert.equal((await call('GET', `/api/v1/notes/${noteId}`, { token: C.token })).status, 404);
  assert.equal((await call('GET', '/api/v1/notes?scope=shared', { token: B.token })).body.data[0].ownerName, 'Alice K');
  assert.equal((await call('GET', '/api/v1/notes', { token: B.token })).body.data.length, 0); // default scope is still private-only
  assert.equal((await call('GET', `/api/v1/groups/${groupId}/notes`, { token: B.token })).body.data.length, 1);

  // collaborative editing permissions: members edit text only, never subject, and cannot delete
  const edit = await call('PUT', `/api/v1/notes/${noteId}`, { token: B.token, body: { content: 'Bob was here. ' + NOTE_TEXT, subject: 'Hacked', userId: B.id } });
  assert.equal(edit.status, 200); assert.equal(edit.body.data.subject, 'Machine Learning'); assert.equal(edit.body.data.userId, A.id);
  assert.equal((await call('DELETE', `/api/v1/notes/${noteId}`, { token: B.token })).status, 404);
  const bobCards = await call('POST', `/api/v1/revision/generate/${noteId}`, { token: B.token, body: {} }); // members can make their own cards from shared notes
  assert.equal(bobCards.status, 201);

  // chat over REST
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/messages`, { token: C.token, body: { text: 'hi' } })).status, 404);
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/messages`, { token: B.token, body: { text: '   ' } })).status, 400);
  await call('POST', `/api/v1/groups/${groupId}/messages`, { token: B.token, body: { text: 'hello team' } });
  const msgs = (await call('GET', `/api/v1/groups/${groupId}/messages`, { token: A.token })).body.data;
  assert.equal(msgs.at(-1).text, 'hello team'); assert.equal(msgs.at(-1).userName, 'Bob');

  // leave / delete rules
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/leave`, { token: A.token })).status, 400); // owner can't leave
  assert.equal((await call('DELETE', `/api/v1/groups/${groupId}`, { token: B.token })).status, 404); // only owner can delete
});

test('admin routes: RBAC enforced against the database role', async () => {
  assert.equal((await call('GET', '/api/v1/admin/stats', { token: A.token })).status, 403);
  await User.updateOne({ _id: A.id }, { role: 'admin' }); // note: A's old token still says "student"; the DB decides
  const st = await call('GET', '/api/v1/admin/stats', { token: A.token });
  assert.equal(st.status, 200); assert.equal(st.body.data.users, 3);
  assert.ok((await call('GET', '/api/v1/admin/users?search=bo', { token: A.token })).body.data.users.some((u) => u.email === 'bob@t.co'));
  assert.equal((await call('GET', '/api/v1/admin/users?search=.*', { token: A.token })).body.data.total, 0); // regex is escaped
  assert.equal((await call('PATCH', `/api/v1/admin/users/${A.id}/role`, { token: A.token, body: { role: 'student' } })).status, 400); // not yourself
  assert.equal((await call('PATCH', `/api/v1/admin/users/${C.id}/role`, { token: A.token, body: { role: 'god' } })).status, 400);
  assert.equal((await call('PATCH', `/api/v1/admin/users/${C.id}/role`, { token: A.token, body: { role: 'admin' } })).body.data.role, 'admin');
  await User.updateOne({ _id: A.id }, { role: 'student' }); // demoted: access disappears immediately
  assert.equal((await call('GET', '/api/v1/admin/stats', { token: A.token })).status, 403);
  await User.updateOne({ _id: C.id }, { role: 'student' });
});

// ---------------------------------------------------------------- real-time
test('sockets: auth required; group presence, chat, live note editing and push notifications', async () => {
  await assert.rejects(() => connect('garbage'), /UNAUTHORIZED/);
  await assert.rejects(() => connect(undefined), /UNAUTHORIZED/);

  const sa = await connect(A.token); const sb = await connect(B.token); const sc = await connect(C.token);

  // presence
  assert.equal((await emitAck(sc, 'group:join', { groupId })).ok, false); // outsider refused
  assert.equal((await emitAck(sa, 'group:join', { groupId })).ok, true);
  const presence = once(sa, 'group:presence');
  assert.equal((await emitAck(sb, 'group:join', { groupId })).ok, true);
  const p = await presence; assert.equal(p.online.length >= 1, true);

  // chat: B -> A, persisted
  const incoming = once(sa, 'group:message');
  assert.equal((await emitAck(sb, 'group:message', { groupId, text: 'live message' })).ok, true);
  assert.equal((await incoming).text, 'live message');
  assert.equal((await emitAck(sc, 'group:message', { groupId, text: 'sneaky' })).ok, false);
  assert.equal((await call('GET', `/api/v1/groups/${groupId}/messages`, { token: A.token })).body.data.at(-1).text, 'live message');

  // live collaborative editing of a shared note
  assert.equal((await emitAck(sc, 'note:join', { noteId })).ok, false);
  assert.equal((await emitAck(sa, 'note:join', { noteId })).ok, true);
  assert.equal((await emitAck(sb, 'note:join', { noteId })).ok, true);
  const upd = once(sb, 'note:updated');
  sa.emit('note:edit', { noteId, content: 'Edited live by Alice' });
  const u = await upd; assert.equal(u.content, 'Edited live by Alice'); assert.equal(u.by.name, 'Alice K');
  sc.emit('note:edit', { noteId, content: 'outsider tries to write' }); // must be ignored
  await sleep(1500); // debounce persists after 1s
  assert.equal((await Note.findById(noteId)).content, 'Edited live by Alice');

  // join push notification reaches the owner in real time
  const push = once(sa, 'notification');
  await call('POST', '/api/v1/groups/join', { token: C.token, body: { code: joinCode } });
  const n = await push; assert.equal(n.type, 'group_joined');
  assert.equal((await call('GET', `/api/v1/groups/${groupId}`, { token: C.token })).body.data.memberCount, 3);

  // non-owners can leave; deleting the group makes shared notes private again
  assert.equal((await call('POST', `/api/v1/groups/${groupId}/leave`, { token: C.token })).status, 200);
  assert.equal((await call('GET', `/api/v1/groups/${groupId}`, { token: C.token })).status, 404);
  assert.equal((await call('DELETE', `/api/v1/groups/${groupId}`, { token: A.token })).status, 200);
  assert.equal((await Note.findById(noteId)).groupId, null);
  assert.equal((await call('GET', `/api/v1/notes/${noteId}`, { token: B.token })).status, 404);
});

// ---------------------------------------------------------------- rate limiting
test('rate limits answer 429 with a friendly JSON body', async () => {
  process.env.RATE_LIMIT_OFF = 'false';
  try {
    let last;
    for (let i = 0; i < 31; i++) last = await call('POST', '/api/v1/auth/login', { body: { email: 'x@y.co', password: 'bad' } });
    assert.equal(last.status, 429); assert.equal(last.body.error.code, 'RATE_LIMITED');
  } finally { process.env.RATE_LIMIT_OFF = 'true'; }
});
