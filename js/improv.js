/* 즉흥 귀: two solos over the same backing, one of them spoiled in exactly one way. Which one is awkward, and why?
   The top part has no DOM and no audio (tested, needs theory.js); the screen functions below are wired from main.js.
   Results are kept on this device only: they are not part of the synced log, XP or the daily goal.
   Notes: { at, len, midi } on a grid of eighths, 32 to the four bars; bars 1-2 are the call, bars 3-4 the answer. */
const IMP_T = typeof module !== 'undefined' ? require('./theory.js')
  : { POOL: POOL, keyObj: keyObj, chordsFor: chordsFor };
const IMP_EIGHTHS = 32, IMP_HALF = 16;
const IMP_FLAWS = {
  landing: { label: '착지', hint: '끝음이 코드와 부딪힘' },
  rest:    { label: '쉼표', hint: '쉬지 않고 계속 침' },
  rhythm:  { label: '리듬', hint: '음 길이가 다 똑같음' },
  motif:   { label: '연결', hint: '앞뒤가 서로 딴 얘기' }
};
const IMP_LEVELS = {
  easy: { label: '쉬움', flaws: ['landing', 'rest', 'rhythm'] },
  hard: { label: '어려움', flaws: ['landing', 'rest', 'rhythm', 'motif'] }
};
/* triad progressions only, so "a chord tone" is never in doubt */
const IMP_PROGS = ['axis', 'fifties', 'turn', 'three', 'axis2', 'axis4', 'circle6', 'desc-vi', 'min-6375', 'min-67', 'min-3', 'epic', 'min-iv'];
/* two-bar rhythms [start, length]: at least three note lengths, a held last note in bar 2, then room to breathe */
const IMP_CELLS = [
  [[0, 1], [1, 1], [2, 2], [5, 1], [6, 2], [8, 4]],
  [[0, 3], [3, 1], [4, 2], [6, 1], [7, 1], [8, 5]],
  [[2, 1], [3, 1], [4, 3], [7, 1], [8, 4]],
  [[1, 1], [2, 1], [3, 2], [6, 2], [8, 1], [9, 4]],
  [[0, 2], [3, 1], [4, 1], [6, 2], [8, 1], [10, 3]],
  [[0, 1], [1, 2], [3, 1], [4, 3], [8, 4]]
];
/* melodic shapes in scale steps */
const IMP_SHAPES = [[0, 1, 2, 3, 2, 1], [3, 2, 1, 0, 1, 0], [0, 1, 2, 1, 2, 3], [2, 1, 0, 1, 2, 2], [1, 3, 2, 1, 0, 1]];
const IMP_SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const IMP_LOW = 67, IMP_HIGH = 84;

function impPick(list, rnd) { return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]; }
function impChordAt(chs, at) { return chs[Math.min(chs.length - 1, Math.floor(at / 8))]; }
function impIsChordTone(c, midi) { return c.intervals.some((i) => (c.pc + i) % 12 === ((midi % 12) + 12) % 12); }
/* nearest note to midi, in range, whose pitch passes test */
function impNearest(midi, test) {
  for (let d = 0; d < 12; d++) {
    for (const m of [midi - d, midi + d]) if (m >= IMP_LOW && m <= IMP_HIGH && test(m)) return m;
  }
  return midi;
}
function impChordTone(c, midi) { return impNearest(midi, (m) => impIsChordTone(c, m)); }
function impScaleNotes(key, mode) {
  const out = [];
  for (let m = IMP_LOW; m <= IMP_HIGH; m++) if (IMP_SCALE[mode].indexOf((m - key.pc + 120) % 12) >= 0) out.push(m);
  return out;
}
/* notes on beats 1 and 3, held notes and the last one sit on the chord; short ones in between walk the scale */
function impLine(cell, shape, base, from, chs, scale, close) {
  return cell.map((e, i) => {
    const last = i === cell.length - 1;
    const at = from + e[0], c = impChordAt(chs, at);
    const step = Math.max(0, Math.min(scale.length - 1, base + shape[last ? 5 : i]));
    let midi = scale[step];
    if (last) {
      const want = close && c.pc === chs.tonic ? 0 : c.intervals[1];     /* the 3rd; the tonic when the solo closes at home */
      midi = impNearest(midi, (m) => (m - c.pc + 120) % 12 === want);
    } else if (e[0] % 4 === 0 || e[1] >= 2) midi = impChordTone(c, midi);
    return { at: at, len: e[1], midi: midi };
  });
}
function impSimilarity(a, b) {
  const on = (h) => h.map((n) => n.at % IMP_HALF);
  const x = on(a), y = on(b);
  return x.filter((t) => y.indexOf(t) >= 0).length / Math.max(x.length, y.length, 1);
}
/* What is wrong with a solo, by rule. Used to prove the good version is clean and the spoiled one has only its own flaw. */
function inspectSolo(notes, chs) {
  const out = [];
  const end = (n) => n.at + n.len;
  const gapAfter = (i) => i === notes.length - 1 ? 99 : notes[i + 1].at - end(notes[i]);
  if (notes.some((n, i) => gapAfter(i) >= 2 && !impIsChordTone(impChordAt(chs, n.at), n.midi))) out.push('landing');
  if (!notes.some((n, i) => i < notes.length - 1 && gapAfter(i) >= 2)) out.push('rest');
  const half = (h) => notes.filter((n) => Math.floor(n.at / IMP_HALF) === h);
  if ([0, 1].every((h) => { const l = half(h).slice(0, -1).map((n) => n.len); return l.every((x) => x === l[0]); })) out.push('rhythm');
  if (impSimilarity(half(0), half(1)) < 0.5) out.push('motif');
  return out;
}
/* no note three times running, no leap past a sixth, at least three pitches in each half */
function impSingable(ns) {
  const m = ns.map((n) => n.midi);
  return !m.some((x, i) => i > 1 && x === m[i - 1] && x === m[i - 2]) && !m.some((x, i) => i && Math.abs(x - m[i - 1]) > 9)
    && [0, 1].every((h) => new Set(ns.filter((n) => Math.floor(n.at / IMP_HALF) === h).map((n) => n.midi)).size >= 3);
}
/* a note a half step off a chord tone. Easy: outside what players use on purpose (no blue 3rd, no major 7th);
   hard: the "avoid" note, usually still in the key */
function impClash(c, midi, hard) {
  const minor = c.intervals[1] === 3;
  const set = hard ? (minor ? [8] : [5]) : (minor ? [1, 4] : [1, 8]);
  const near = (degrees) => impNearest(midi, (m) => m !== midi && degrees.indexOf((m - c.pc + 120) % 12) >= 0);
  const m = near(set);
  /* a big leap would give it away: then any clashing note close by */
  return Math.abs(m - midi) <= 5 ? m : near(minor ? [1, 4, 8] : [1, 5, 8]);
}
/* returns { notes, marks }: marks are the indexes to point at after answering */
function spoilSolo(good, flaw, chs, scale, hard, rnd, parts) {
  const copy = good.map((n) => Object.assign({}, n));
  const split = copy.findIndex((n) => n.at >= IMP_HALF);
  if (flaw === 'landing') {
    const marks = hard ? [copy.length - 1] : [split - 1, copy.length - 1];
    marks.forEach((i) => { copy[i].midi = impClash(impChordAt(chs, copy[i].at), copy[i].midi, hard); });
    return { notes: copy, marks: marks };
  }
  if (flaw === 'rhythm') {
    let i = 0;
    copy.forEach((n, j) => {
      if (j === split) i = 0;
      const from = j < split ? 0 : IMP_HALF, last = j === split - 1 || j === copy.length - 1;
      n.at = from + i * 2; n.len = hard && last ? 3 : 2; i++;
      if (last || n.at % 4 === 0) n.midi = impChordTone(impChordAt(chs, n.at), n.midi);
    });
    return { notes: copy, marks: copy.map((n, j) => j) };
  }
  if (flaw === 'rest') {
    const out = [], marks = [];
    [[copy.slice(0, split), IMP_HALF + copy[split].at % IMP_HALF], [copy.slice(split), hard ? 0 : IMP_EIGHTHS]].forEach((h) => {
      h[0].forEach((n) => out.push(n));
      if (!h[1]) return;
      const tail = out[out.length - 1];
      tail.len = 2;
      let at = tail.at + 2, k = 0, idx = scale.reduce((b, m, i) => Math.abs(m - tail.midi) < Math.abs(scale[b] - tail.midi) ? i : b, 0);
      let dir = idx > scale.length / 2 ? -1 : 1;
      const lens = [1, 1, 2, 1, 1, 1, 2];
      while (at < h[1]) {
        const len = Math.min(lens[k % lens.length], h[1] - at);
        if (idx + dir < 0 || idx + dir >= scale.length || k % 4 === 3) dir = -dir;
        idx = Math.max(0, Math.min(scale.length - 1, idx + dir));
        const c = impChordAt(chs, at);
        const midi = at % 4 === 0 || len >= 2 || at + len >= h[1] ? impChordTone(c, scale[idx]) : scale[idx];
        marks.push(out.length);
        out.push({ at: at, len: len, midi: midi });
        at += len; k++;
      }
    });
    return { notes: out, marks: marks };
  }
  /* motif: the answer drops the call's rhythm, turns its shape over and jumps to another register */
  const call = copy.slice(0, split);
  const cells = IMP_CELLS.filter((c) => impSimilarity(call, c.map((e) => ({ at: e[0] }))) < 0.5);
  const cell = impPick(cells, rnd);
  const shape = parts.shape.map((s) => 3 - s);
  const base = parts.base >= scale.length / 2 - 2 ? 0 : scale.length - 4;
  const other = impLine(cell, shape, base, IMP_HALF, chs, scale, true);
  return { notes: call.concat(other), marks: other.map((n, i) => split + i) };
}
/* flaws often missed come up more; ones hardly seen yet count as half known */
function impFlawWeight(s) { return !s || s.seen < 3 ? 2 : 1 + 2 * (1 - s.ok / s.seen); }
function pickFlaw(list, stats, rnd) {
  const w = list.map((f) => impFlawWeight(stats[f]));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i]; }
  return list[list.length - 1];
}
function makeImprovQuestion(levelId, stats, rnd, forced) {
  rnd = rnd || Math.random;
  const hard = levelId === 'hard';
  const flaw = forced || pickFlaw((IMP_LEVELS[levelId] || IMP_LEVELS.easy).flaws, stats || {}, rnd);
  const progId = impPick(IMP_PROGS, rnd);
  const prog = IMP_T.POOL.find((p) => p.id === progId);
  const key = IMP_T.keyObj(prog.mode, Math.floor(rnd() * 12));
  const chs = IMP_T.chordsFor(prog, key);
  chs.tonic = key.pc;
  const scale = impScaleNotes(key, prog.mode);
  /* motif needs a cell that has an unlike partner */
  const cells = flaw === 'motif' ? IMP_CELLS.filter((c) => IMP_CELLS.some((d) =>
    impSimilarity(c.map((e) => ({ at: e[0] })), d.map((e) => ({ at: e[0] }))) < 0.5)) : IMP_CELLS;
  /* draw again when the line hangs on one note or jumps about, so the good one is worth listening to */
  let shape, base, good;
  for (let i = 0; i < 60; i++) {
    const cell = impPick(cells, rnd), shift = impPick([-1, 0, 1], rnd);
    shape = impPick(IMP_SHAPES, rnd);
    base = 1 + Math.floor(rnd() * (scale.length - 5));
    good = impLine(cell, shape, base, 0, chs, scale, false).concat(impLine(cell, shape, base + shift, IMP_HALF, chs, scale, true));
    if (impSingable(good)) break;
  }
  const bad = spoilSolo(good, flaw, chs, scale, hard, rnd, { shape: shape, base: base });
  return { level: hard ? 'hard' : 'easy', flaw: flaw, badSide: rnd() < 0.5 ? 'A' : 'B', prog: prog, key: key, chords: chs,
    good: good, bad: bad.notes, marks: bad.marks, bpm: 84 + Math.floor(rnd() * 17), style: impPick(['pop', 'ballad', 'rock'], rnd) };
}
/* stats per flaw: seen, both parts right, side right, and which reason was picked instead */
function recordImprov(stats, flaw, sideOk, reason) {
  const s = stats[flaw] || (stats[flaw] = { seen: 0, ok: 0, side: 0, picked: {} });
  s.seen++;
  if (sideOk) s.side++;
  if (sideOk && reason === flaw) s.ok++;
  s.picked[reason] = (s.picked[reason] || 0) + 1;
  return stats;
}
/* the flaw missed most, once there is enough to say so */
function impWeakest(stats) {
  const l = Object.keys(IMP_FLAWS).filter((f) => stats[f] && stats[f].seen >= 3 && stats[f].ok < stats[f].seen);
  return l.sort((a, b) => stats[a].ok / stats[a].seen - stats[b].ok / stats[b].seen)[0] || null;
}
const IMP_DEGREE = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
function impDegree(c, midi) { return IMP_DEGREE[(midi - c.pc + 120) % 12]; }
function impExplain(q) {
  if (q.flaw === 'landing') {
    const n = q.bad[q.bad.length - 1], c = impChordAt(q.chords, n.at), g = q.good[q.good.length - 1];
    return '마지막 음이 ' + c.root + c.quality + ' 코드의 ' + impDegree(c, n.midi) + '예요. 코드음과 반음으로 부딪힌 채 길게 끌려요. 괜찮은 쪽은 코드음인 '
      + impDegree(c, g.midi) + '에 내려앉아요.';
  }
  if (q.flaw === 'rest') return '앞 2마디가 끝나도 쉬지 않고 음을 채워서 어디서 말이 끝났는지 들리지 않아요. 괜찮은 쪽은 끝음을 끌고 쉬어요.';
  if (q.flaw === 'rhythm') return '음 길이가 전부 똑같아서 밋밋해요. 괜찮은 쪽은 긴 음과 짧은 음이 섞여 있어요.';
  return '뒤 2마디가 앞의 리듬을 버리고 다른 음역으로 뛰어서 이야기가 끊겨요. 괜찮은 쪽은 앞의 리듬을 다시 써요.';
}

if (typeof module !== 'undefined') {
  module.exports = { IMP_FLAWS, IMP_LEVELS, IMP_CELLS, IMP_LOW, IMP_HIGH, inspectSolo, impSingable, makeImprovQuestion, pickFlaw, recordImprov, impWeakest, impExplain, impSimilarity };
}

/* ---- device storage ---- */
const ImprovStore = {
  KEY: 'musichero-improv-v1',
  load() { try { return Object.assign({ level: 'easy', stats: { easy: {}, hard: {} } }, JSON.parse(localStorage.getItem(this.KEY))); } catch (e) { return { level: 'easy', stats: { easy: {}, hard: {} } }; } },
  save(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) {} }
};

/* ---- playing: backing (without its own melody line) plus the solo on another instrument ---- */
const imp = { q: null, phase: 'idle', side: null, reason: null, playing: null, timer: null, asked: 0, right: 0 };
function impNotes(side) { return side === imp.q.badSide ? imp.q.bad : imp.q.good; }
function impMessage(t, cls) { const s = $('#imp-status'); s.textContent = t; s.className = 'rt-ear-status' + (cls ? ' ' + cls : ''); }
function impStop() {
  clearTimeout(imp.timer);
  imp.playing = null;
  playToken++;
  if (playing) stop(null, true); else haltSound();
  renderImpPlay();
}
async function impPlay(side, then) {
  impStop();
  if (!ensureAudio()) { impMessage('이 브라우저에서는 소리를 낼 수 없어요.', 'ng'); return; }
  const token = playToken, q = imp.q;
  imp.playing = side;
  renderImpPlay();
  let kit, lead;
  try {
    kit = await loadKit();
    lead = await loadInstrument(kit.id === 'guitar' ? 'acoustic_grand_piano' : 'acoustic_guitar_steel', HI_NOTES);
  } catch (e) {
    if (token === playToken) { imp.playing = null; renderImpPlay(); impMessage('악기 소리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', 'ng'); }
    return;
  }
  if (token !== playToken || state.view !== 'improv') return;
  if (!q.stems || q.stemsKit !== kit.id) {
    prepareVoicing(q.chords);
    q.stems = renderStems(q.chords, q.bpm, kit, q.style);
    q.stemsKit = kit.id;
  }
  const beat = 60 / q.bpm, t0 = ctx.currentTime + 0.08, when = t0 + 2 * beat, end = when + q.stems.dur;
  click(t0, true); click(t0 + beat, false);
  /* the part buttons of the quizzes don't apply here: straight to the master, chords and bass always on */
  const bufs = { chord: q.stems.bufs.chord, bass: q.stems.bufs.bass, drums: drumsFor(4, q.bpm, q.style) };
  const srcs = Object.keys(bufs).map((k) => {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = bufs[k];
    g.gain.setValueAtTime(k === 'drums' ? 0.6 : 0.8, when);
    src.connect(g); g.connect(bus.master);
    src.start(when); src.stop(end);
    return { src: src, g: g };
  });
  current = { preview: true, t0: when, when: when, dur: q.stems.dur, bars: 4, tempo: q.bpm, tonal: srcs, drum: [] };
  playing = true;
  lockScreen();
  impNotes(side).forEach((n) => playOne(lead, n.midi, when + n.at * beat / 2, Math.max(0.08, n.len * beat / 2 - 0.05), n.at % 8 === 0 ? 1 : 0.88));
  imp.timer = setTimeout(() => {
    if (token !== playToken) return;
    impStop();
    if (then) then();
  }, (end - ctx.currentTime + 0.25) * 1000);
}

/* ---- screen ---- */
function openImprov() {
  clearTimeout(beatTimer);
  if (playing) stop();
  state.phase = 'idle';
  routineQuiz = false;
  imp.asked = 0; imp.right = 0;
  show('improv');
  nextImprov();
}
function nextImprov() {
  const d = ImprovStore.load();
  imp.q = makeImprovQuestion(d.level, d.stats[d.level]);
  imp.phase = 'ask'; imp.side = null; imp.reason = null;
  impMessage('A와 B를 차례로 들려 드려요');
  renderImprov();
  window.scrollTo(0, 0);
  impPlay('A', () => { if (imp.phase === 'ask' && state.view === 'improv') impPlay('B', () => { if (imp.phase === 'ask') impMessage('한 번 더 들어도 돼요'); }); });
}
function setImpLevel(id) {
  const d = ImprovStore.load();
  if (d.level === id || !IMP_LEVELS[id]) return;
  d.level = id;
  ImprovStore.save(d);
  imp.asked = 0; imp.right = 0;
  nextImprov();
}
function answerImprov() {
  if (imp.phase !== 'ask' || !imp.side || !imp.reason) return;
  const q = imp.q, sideOk = imp.side === q.badSide, ok = sideOk && imp.reason === q.flaw;
  imp.phase = 'shown';
  imp.asked++;
  if (ok) imp.right++;
  const d = ImprovStore.load();
  recordImprov(d.stats[q.level], q.flaw, sideOk, imp.reason);
  ImprovStore.save(d);
  impStop();
  const what = '어색한 쪽은 ' + q.badSide + ', 이유는 ' + IMP_FLAWS[q.flaw].label;
  impMessage(ok ? '맞았어요 · ' + what : sideOk ? '쪽은 맞았어요 · 이유는 ' + IMP_FLAWS[q.flaw].label : '아쉬워요 · ' + what, ok ? 'ok' : 'ng');
  renderImprov();
}
function renderImpPlay() {
  $$('#imp-play button').forEach((b) => {
    const on = imp.playing === b.dataset.s;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '■ ' + b.dataset.s + ' 멈추기' : '▶ ' + b.dataset.s + ' 듣기';
  });
}
function renderImprov() {
  const d = ImprovStore.load(), q = imp.q, shown = imp.phase === 'shown';
  $$('#imp-levels button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === d.level)));
  $('#imp-score').textContent = imp.asked ? '맞힘 ' + imp.right + '/' + imp.asked : '';
  $$('#imp-side button').forEach((b) => {
    b.disabled = shown;
    b.setAttribute('aria-pressed', String(imp.side === b.dataset.s));
    b.classList.toggle('ok', shown && b.dataset.s === q.badSide);
    b.classList.toggle('ng', shown && b.dataset.s === imp.side && imp.side !== q.badSide);
  });
  const box = $('#imp-reasons');
  box.textContent = '';
  IMP_LEVELS[d.level].flaws.forEach((f) => {
    const b = el('button', 'imp-pick' + (shown && f === q.flaw ? ' ok' : shown && f === imp.reason ? ' ng' : ''));
    b.type = 'button'; b.dataset.f = f; b.disabled = shown;
    b.setAttribute('aria-pressed', String(imp.reason === f));
    b.append(el('b', '', IMP_FLAWS[f].label), el('small', '', IMP_FLAWS[f].hint));
    box.appendChild(b);
  });
  const go = $('#imp-go');
  go.textContent = shown ? '다음 문제' : '답하기';
  go.disabled = !shown && !(imp.side && imp.reason);
  $('#imp-result').hidden = !shown;
  if (shown) {
    $('#imp-why').textContent = impExplain(q);
    const rolls = $('#imp-rolls');
    rolls.textContent = '';
    ['A', 'B'].forEach((s) => rolls.appendChild(impRoll(s)));
    const weak = impWeakest(d.stats[d.level]);
    const w = weak && d.stats[d.level][weak];
    $('#imp-weak').textContent = weak ? '지금 약한 것: ' + IMP_FLAWS[weak].label + ' (' + w.ok + '/' + w.seen + ') · 더 자주 나와요' : '';
  }
  renderImpPlay();
}
/* piano roll of one solo; the spoiled notes are outlined, and landings carry their degree */
function impRoll(side) {
  const q = imp.q, notes = impNotes(side), bad = side === q.badSide;
  const all = q.good.concat(q.bad).map((n) => n.midi);
  const lo = Math.min.apply(null, all) - 1, hi = Math.max.apply(null, all) + 1;
  const W = 320, top = 16, H = 78, x = (e) => e * W / IMP_EIGHTHS, rh = H / (hi - lo + 1), y = (m) => top + (hi - m) * rh;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (t, a, text) => { const e = document.createElementNS(NS, t); Object.keys(a).forEach((k) => e.setAttribute(k, a[k])); if (text) e.textContent = text; return e; };
  const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + (top + H), class: 'imp-roll', role: 'img', 'aria-label': side + (bad ? ': 어색한 쪽' : ': 괜찮은 쪽') });
  q.chords.forEach((c, i) => {
    svg.appendChild(mk('rect', { x: x(i * 8), y: top, width: x(8), height: H, class: 'bar' + (i % 2) }));
    svg.appendChild(mk('text', { x: x(i * 8) + 4, y: 11, class: 'ch' }, c.root + c.quality));
  });
  const ends = notes.map((n, i) => i === notes.length - 1 || notes[i + 1].at - n.at - n.len >= 2);
  notes.forEach((n, i) => {
    const h = Math.max(6, rh), marked = bad && q.marks.indexOf(i) >= 0;
    svg.appendChild(mk('rect', { x: x(n.at) + 1, y: y(n.midi) + rh / 2 - h / 2, width: x(n.len) - 2, height: h, rx: 2, class: 'note' + (marked ? ' bad' : '') }));
    if (ends[i]) svg.appendChild(mk('text', { x: Math.min(W - 14, x(n.at + n.len) + 2), y: Math.min(top + H - 2, y(n.midi) + rh / 2 + 4), class: 'deg' }, impDegree(impChordAt(q.chords, n.at), n.midi)));
  });
  const fig = el('figure', 'imp-fig');
  fig.append(el('figcaption', bad ? 'bad' : '', side + (bad ? ' · 어색한 쪽' : ' · 괜찮은 쪽')), svg);
  return fig;
}
function wireImprov() {
  $('#m-improv').addEventListener('click', openImprov);
  $('#imp-back').addEventListener('click', showHome);
  $('#imp-levels').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) setImpLevel(b.dataset.v); });
  $('#imp-play').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]');
    if (!b) return;
    if (imp.playing === b.dataset.s) impStop(); else impPlay(b.dataset.s);
  });
  $('#imp-side').addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (b && imp.phase === 'ask') { imp.side = b.dataset.s; renderImprov(); } });
  $('#imp-reasons').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (b && imp.phase === 'ask') { imp.reason = b.dataset.f; renderImprov(); } });
  $('#imp-go').addEventListener('click', () => { if (imp.phase === 'shown') nextImprov(); else answerImprov(); });
}
