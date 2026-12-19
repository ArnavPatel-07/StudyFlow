// SM-2 spaced repetition (the algorithm behind Anki).
// quality: 0-5  (0-2 = forgot, 3 = hard, 4 = good, 5 = easy)
function sm2(card, quality, now = new Date()) {
  const q = Math.max(0, Math.min(5, Math.round(Number(quality))));
  let ease = card.ease ?? 2.5;
  let interval = card.interval ?? 0;
  let repetitions = card.repetitions ?? 0;
  let lapses = card.lapses ?? 0;

  if (q < 3) {
    repetitions = 0;
    interval = 1;
    lapses += 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = 6;
    else interval = Math.max(1, Math.round(interval * ease));
  }

  ease = Math.max(1.3, +(ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2));
  const dueDate = new Date(new Date(now).getTime() + interval * 86400000);
  return { ease, interval, repetitions, lapses, dueDate, lastReviewedAt: new Date(now) };
}

module.exports = { sm2 };
