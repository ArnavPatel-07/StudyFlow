const test = require('node:test');
const assert = require('node:assert/strict');
const { sm2 } = require('../src/utils/sm2');
const ai = require('../src/config/ai');
const time = require('../src/utils/time');
const { pick, parseDate, cleanTags } = require('../src/utils/pick');

test('SM-2: good answers grow the interval 1 -> 6 -> ~15 days', () => {
  let c = {};
  c = { ...c, ...sm2(c, 4) }; assert.equal(c.interval, 1); assert.equal(c.repetitions, 1);
  c = { ...c, ...sm2(c, 4) }; assert.equal(c.interval, 6);
  c = { ...c, ...sm2(c, 4) }; assert.equal(c.interval, 15); // round(6 * 2.5)
  assert.equal(c.ease, 2.5); // quality 4 leaves ease unchanged
});

test('SM-2: forgetting resets repetitions, counts a lapse, lowers ease but never below 1.3', () => {
  let c = { ease: 1.35, interval: 30, repetitions: 5, lapses: 0 };
  c = { ...c, ...sm2(c, 0) };
  assert.equal(c.repetitions, 0); assert.equal(c.interval, 1); assert.equal(c.lapses, 1); assert.equal(c.ease, 1.3);
});

test('SM-2: easy raises ease, hard lowers it; quality is clamped to 0..5', () => {
  assert.ok(sm2({}, 5).ease > 2.5);
  assert.ok(sm2({}, 3).ease < 2.5);
  assert.equal(sm2({}, 99).ease, sm2({}, 5).ease);
  const due = sm2({}, 4, new Date('2026-01-01T00:00:00Z')).dueDate;
  assert.equal(due.toISOString(), '2026-01-02T00:00:00.000Z');
});

test('extractJSON handles fences, chatter and nested content', () => {
  assert.deepEqual(ai.extractJSON('```json\n[{"a":1}]\n```'), [{ a: 1 }]);
  assert.deepEqual(ai.extractJSON('Sure! Here you go:\n[{"front":"Q","back":"A [x]"}]\nHope it helps'), [{ front: 'Q', back: 'A [x]' }]);
  assert.deepEqual(ai.extractJSON('{"k": "v"}'), { k: 'v' });
  assert.throws(() => ai.extractJSON('no json here'));
  assert.throws(() => ai.extractJSON(''));
});

test('fallback summary is extractive, bulleted and capped', () => {
  const text = 'Photosynthesis is how plants make food from sunlight. Chlorophyll absorbs the light energy in leaves. Stomata let gases move in and out of the leaf. Bananas are yellow fruits that many people enjoy eating daily. The Calvin cycle fixes carbon dioxide into sugar molecules. Roots take water from the soil for the plant.';
  const out = ai.fallbackSummary(text, 3);
  const lines = out.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines.every((l) => l.startsWith('• ')));
  assert.ok(ai.fallbackSummary('tiny').startsWith('• '));
});

test('fallback flashcards find "X is Y" and "X: Y" definitions', () => {
  const cards = ai.fallbackFlashcards('Overfitting is when a model memorises the training data too closely. Cross-validation: splits data into folds to estimate generalisation. Short.');
  assert.equal(cards.length, 2);
  assert.match(cards[0].front, /^What is Overfitting\?$/);
  assert.deepEqual(ai.fallbackFlashcards('nothing definitional appears in this sentence at all really'), []);
});

test('time helpers use the configured timezone, not UTC', () => {
  process.env.APP_TZ_OFFSET_MIN = '330';
  // 20:00 UTC on Dec 18 is 01:30 on Dec 19 in IST
  assert.equal(time.dayKey(new Date('2026-12-18T20:00:00Z')), '2026-12-19');
  assert.equal(time.hourOf(new Date('2026-12-18T20:00:00Z')), 1);
  assert.equal(time.tzString(), '+05:30');
  assert.equal(time.startOfLocalDay(new Date('2026-12-18T20:00:00Z')).toISOString(), '2026-12-18T18:30:00.000Z');
  assert.equal(time.hourLabel(0), '12 AM'); assert.equal(time.hourLabel(13), '1 PM');
  assert.equal(time.lastNDayKeys(7).length, 7);
});

test('pick whitelists fields; parseDate/cleanTags validate', () => {
  assert.deepEqual(pick({ a: 1, userId: 'evil', b: 2 }, ['a', 'b']), { a: 1, b: 2 });
  assert.equal(parseDate(''), null); assert.equal(parseDate(null), null);
  assert.throws(() => parseDate('not-a-date'));
  assert.ok(parseDate('2026-12-20') instanceof Date);
  assert.deepEqual(cleanTags([' ML ', 'ml', 'AI', '']), ['ml', 'ai']);
  assert.deepEqual(cleanTags('nope'), []);
});
