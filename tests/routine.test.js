// Unit tests for the DOM-free part of js/routine.js: daily target degrees, routine streak, phrase length.  Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/routine.js');

test('two target degrees a day, a new pair every day, cycling every 15 days', () => {
  const t = '2026-12-21';
  const a = R.targetsFor(t);
  assert.equal(a.length, 2);
  a.forEach((d) => assert.ok(d in R.DEGREE_SEMI));
  assert.deepEqual(R.targetsFor(R.addDaysR(t, 15)), a);
  for (let i = 0; i < 30; i++) {
    const x = R.targetsFor(R.addDaysR(t, i)), y = R.targetsFor(R.addDaysR(t, i + 1));
    assert.ok(!x.some((d) => y.includes(d)), 'neighbouring days share no degree');
  }
});

test('dates across month and year ends', () => {
  assert.equal(R.addDaysR('2026-12-31', 1), '2027-01-01');
  assert.equal(R.addDaysR('2026-03-01', -1), '2026-02-28');
});

test('routine streak counts fully done days', () => {
  const full = { drone: true, quiz: true, phrase: true };
  const days = { '2026-12-19': full, '2026-12-20': full, '2026-12-21': { drone: true, quiz: true } };
  assert.equal(R.routineDone(days['2026-12-21']), false);
  assert.equal(R.routineStreak(days, '2026-12-21'), 2, 'today not done yet: counts from yesterday');
  days['2026-12-21'].phrase = true;
  assert.equal(R.routineStreak(days, '2026-12-21'), 3);
  assert.equal(R.routineStreak(days, '2026-12-23'), 0);
  assert.deepEqual(R.routineDay({}, '2026-12-21'), { droneSec: 0, quizSec: 0 });
});

test('phrase is counted in notes', () => {
  assert.equal(R.phraseNoteCount('3 2 1'), 3);
  assert.equal(R.phraseNoteCount('E, D, C, B'), 4);
  assert.equal(R.phraseNoteCount('b3-2'), 2);
  assert.equal(R.phraseNoteCount('  '), 0);
});

test('guitar day: key to move the lick into, heard progressions, done', () => {
  const t = '2026-12-21';
  const k0 = R.moveKeyFor(t), k1 = R.moveKeyFor(R.addDaysR(t, 1));
  assert.equal((k1 - k0 + 12) % 12, 5, 'one step round the circle of fourths a day');
  assert.equal(R.moveKeyFor(R.addDaysR(t, 12)), k0);
  let h = R.addHeard(undefined, { id: 'axis', key: 'C 메이저' });
  h = R.addHeard(h, { id: 'turn', key: 'C 메이저' });
  h = R.addHeard(h, { id: 'axis', key: 'C 메이저' });
  assert.deepEqual(h.map((x) => x.id), ['axis', 'turn'], 'newest first, no repeats');
  h = R.addHeard(h, { id: 'axis', key: 'G 메이저' });
  assert.equal(h.length, 3, 'same progression in another key is kept');
  for (let i = 0; i < 20; i++) h = R.addHeard(h, { id: 'p' + i, key: 'C' });
  assert.equal(h.length, 8);
  assert.equal(R.guitarDone({ gPhrase: true, lick: { sing: true, play: true }, gProg: true }), false);
  assert.equal(R.guitarDone({ gPhrase: true, lick: { sing: true, play: true, move: true }, gProg: true }), true);
  assert.equal(R.routineDone({ drone: true, quiz: true, phrase: true, guitarDay: true }), true, 'guitar part does not change the phone routine');
});
