// Unit tests for the DOM-free part of js/improv.js: solos, their single flaw, and what gets asked.  Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../js/improv.js');
function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

test('the good solo is clean and the other has exactly its one flaw', () => {
  ['easy', 'hard'].forEach((lv) => I.IMP_LEVELS[lv].flaws.forEach((f) => {
    for (let i = 0; i < 1500; i++) {
      const q = I.makeImprovQuestion(lv, {}, rng(i * 7919 + 13), f);
      const where = lv + ' ' + f + ' #' + i + ' ' + q.prog.id;
      assert.deepEqual(I.inspectSolo(q.good, q.chords), [], where + ' good');
      assert.deepEqual(I.inspectSolo(q.bad, q.chords), [f], where + ' bad');
      assert.ok(I.impSingable(q.good), where + ' singable');
      assert.notDeepEqual(q.good, q.bad);
      if (f === 'landing') q.marks.forEach((m) => assert.ok(Math.abs(q.bad[m].midi - q.good[m].midi) <= 6, where + ' leap'));
      assert.ok(q.marks.length && q.marks.every((m) => q.bad[m]));
      assert.ok(I.impExplain(q).length > 10);
    }
  }));
});
test('notes stay in range, in order, without overlap, inside four bars', () => {
  for (let i = 0; i < 3000; i++) {
    const q = I.makeImprovQuestion(i % 2 ? 'hard' : 'easy', {}, rng(i * 104729 + 7));
    [q.good, q.bad].forEach((ns) => ns.forEach((n, j) => {
      assert.ok(n.midi >= I.IMP_LOW && n.midi <= I.IMP_HIGH && n.len > 0 && n.at + n.len <= 32);
      if (j) assert.ok(n.at >= ns[j - 1].at + ns[j - 1].len);
    }));
  }
});
test('missed flaws come up more often; both sides are used', () => {
  const stats = { landing: { seen: 10, ok: 10 }, rest: { seen: 10, ok: 10 }, rhythm: { seen: 10, ok: 0 } };
  const r = rng(5), n = { landing: 0, rest: 0, rhythm: 0 }, side = { A: 0, B: 0 };
  for (let i = 0; i < 4000; i++) { const q = I.makeImprovQuestion('easy', stats, r); n[q.flaw]++; side[q.badSide]++; }
  assert.ok(n.rhythm > 2 * n.landing && n.rhythm > 2 * n.rest && n.landing > 300, JSON.stringify(n));
  assert.ok(Math.abs(side.A - side.B) < 400);
});
test('answers are kept with what was picked instead', () => {
  const s = {};
  I.recordImprov(s, 'rest', true, 'rhythm');
  I.recordImprov(s, 'rest', true, 'rest');
  I.recordImprov(s, 'rest', false, 'rest');
  assert.deepEqual(s.rest, { seen: 3, ok: 1, side: 2, picked: { rhythm: 1, rest: 2 } });
  assert.equal(I.impWeakest(s), 'rest');
  assert.equal(I.impWeakest({}), null);
});
