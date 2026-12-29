/* 오늘의 루틴: ① 드론 위 도수 맞히기 5분 ② 코드 진행 퀴즈 10분 ③ 오늘의 프레이즈.
   기타 있는 날(토글, 그날만): 드론 깔고 지판에서 도수 짚기, 프레이즈 짚기, 블루스 스케일 책 릭, 퀴즈 진행 같이 치기. 폰 루틴 완료·연속 일수와는 별개.
   The top part has no DOM (tested); the screen functions below it are called from main.js.
   Routine days and phrases are kept on this device only (not part of the synced log). */
const DRONE_SEC = 300, ROUTINE_QUIZ_SEC = 600;
const DEGREE_SEMI = { 1: 0, 2: 2, b3: 3, 3: 4, 4: 5, 5: 7, 6: 9, b7: 10, 7: 11 };
/* two of b3·4·b7·6·2·7 a day, 15 pairs; neighbouring days share no degree */
const TARGET_PAIRS = [['b3', '6'], ['4', '7'], ['b7', '2'], ['b3', '4'], ['6', '7'], ['4', 'b7'], ['b3', '2'], ['4', '6'],
  ['b7', '7'], ['6', '2'], ['b3', 'b7'], ['4', '2'], ['b3', '7'], ['b7', '6'], ['2', '7']];
function dayNumber(k) { const p = k.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); }
function targetsFor(k) { return TARGET_PAIRS[((dayNumber(k) % 15) + 15) % 15]; }
function routineDay(days, k) { return Object.assign({ droneSec: 0, quizSec: 0 }, days[k] || {}); }
function routineDone(d) { return !!(d && d.drone && d.quiz && d.phrase); }
/* streak: from today if today is done, otherwise from yesterday */
function routineStreak(days, k) {
  let d = routineDone(days[k]) ? k : addDaysR(k, -1);
  let n = 0;
  while (routineDone(days[d])) { n++; d = addDaysR(d, -1); }
  return n;
}
function addDaysR(k, n) {
  const p = k.split('-').map(Number);
  const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
}
/* guitar day: the key to move today's lick into, round the circle of fourths one step a day */
const MOVE_KEYS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];
function moveKeyFor(k) { return MOVE_KEYS[((dayNumber(k) % 12) + 12) % 12]; }
/* progressions heard in the quiz today: newest first, one per progression and key, at most 8 */
function addHeard(list, h) {
  return [h].concat((list || []).filter((x) => !(x.id === h.id && x.key === h.key))).slice(0, 8);
}
function guitarDone(d) { return !!(d && d.gDrone && d.gPhrase && d.lick && d.lick.sing && d.lick.play && d.lick.move && d.gProg); }
/* ear quiz over the drone: today's two degrees come up 20% of the time each, the other seven share the rest;
   never the same degree twice running */
const EAR_DEGREES = ['1', '2', 'b3', '3', '4', '5', '6', 'b7', '7'];
/* the answer set grows a step at a time: 1·5, then 3, 4, 6 one by one, then 2·7, then all (b3·b7) */
const EAR_LEVELS = [['1', '5'], ['1', '5', '3'], ['1', '5', '3', '4'], ['1', '5', '3', '4', '6'], ['1', '5', '3', '4', '6', '2', '7'], EAR_DEGREES];
const EAR_LEVEL_LABELS = ['1·5', '+3', '+4', '+6', '+2·7', '+♭3·♭7'];
const EAR_LEVEL_UP = 10;            /* this many right in a row suggests the next level */
function earLevelPool(n) { return EAR_LEVELS[Math.max(0, Math.min(EAR_LEVELS.length - 1, Number(n) || 0))]; }
/* after each answer the tested note walks to the nearest tonic along the major scale (semitones from 1) */
const EAR_RESOLVE = { 1: [0], 2: [2, 0], b3: [3, 2, 0], 3: [4, 2, 0], 4: [5, 4, 2, 0], 5: [7, 9, 11, 12], 6: [9, 11, 12], b7: [10, 12], 7: [11, 12] };
/* today's target degrees that are in the set come up 20% of the time each, the rest share what is left;
   with more than three choices the same degree never comes twice running */
function pickEarDegree(pool, targets, last, rnd) {
  rnd = rnd || Math.random;
  const tg = targets.filter((d) => pool.indexOf(d) >= 0);
  const rest = pool.filter((d) => tg.indexOf(d) < 0);
  const avoid = pool.length > 3;
  for (let i = 0; i < 20; i++) {
    const r = rnd();
    let deg;
    if (r < 0.2 * tg.length) deg = tg[Math.min(tg.length - 1, Math.floor(r / 0.2))];
    else { const x = (r - 0.2 * tg.length) / (1 - 0.2 * tg.length); deg = rest[Math.min(rest.length - 1, Math.floor(x * rest.length))]; }
    if (!avoid || deg !== last) return deg;
  }
  return pool.filter((d) => d !== last)[0];
}
/* "3 2 1", "E D C", "3,2,1" → 3 notes; a phrase is 2–4 notes */
function phraseNoteCount(s) { return String(s).trim().split(/[\s,·-]+/).filter(Boolean).length; }

if (typeof module !== 'undefined') {
  module.exports = { DEGREE_SEMI, TARGET_PAIRS, EAR_DEGREES, EAR_LEVELS, EAR_RESOLVE, earLevelPool, pickEarDegree, targetsFor, moveKeyFor, addHeard, guitarDone, routineDay, routineDone, routineStreak, addDaysR, phraseNoteCount };
}

/* ---- device storage ---- */
const RoutineStore = {
  KEY: 'musichero-routine-v1',
  PHRASES: 'musichero-phrases-v1',
  all() { try { return JSON.parse(localStorage.getItem(this.KEY)) || { days: {} }; } catch (e) { return { days: {} }; } },
  day(k) { return routineDay(this.all().days, k || today()); },
  update(fn, k) {
    k = k || today();
    const a = this.all();
    a.days[k] = fn(routineDay(a.days, k));
    try { localStorage.setItem(this.KEY, JSON.stringify(a)); } catch (e) {}
    return a.days[k];
  },
  streak() { return routineStreak(this.all().days, today()); },
  book() { return this.all().book || ''; },
  setBook(t) { const a = this.all(); a.book = t; try { localStorage.setItem(this.KEY, JSON.stringify(a)); } catch (e) {} },
  phrases() { try { return JSON.parse(localStorage.getItem(this.PHRASES)) || []; } catch (e) { return []; } },
  savePhrases(list) { localStorage.setItem(this.PHRASES, JSON.stringify(list)); }
};

/* ---- drone: root two slightly detuned saws, octave and fifth above, low-passed ---- */
let drone = null;
let droneUse = null;                /* 'ear' (phone step 1) or 'guitar' (guitar day) */
function droneOn() { return !!drone; }
function droneVolume() { const v = Number(Store.data.pref.droneVol); return v > 0 ? v : 0.6; }
function droneTonic() { const t = Store.data.pref.droneTonic; return Number.isInteger(t) && t >= 0 && t < 12 ? t : 0; }
function startDrone(pc, rootMidi) {
  stopDrone(0.05);
  if (!ensureAudio()) return;
  const out = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
  out.gain.setValueAtTime(0, ctx.currentTime);
  out.gain.linearRampToValueAtTime(0.16 * droneVolume(), ctx.currentTime + 1.2);
  out.connect(lp); lp.connect(bus.intro);
  let root = rootMidi || 36 + pc;
  if (!rootMidi && root < 40) root += 12;              /* guitar day: E2–D#3; the ear quiz passes its own */
  const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const oscs = [];
  const add = (midi, type, amp, detune) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f(midi); o.detune.value = detune || 0; g.gain.value = amp;
    o.connect(g); g.connect(out); o.start(); oscs.push(o);
  };
  add(root, 'sawtooth', 0.35, -4); add(root, 'sawtooth', 0.35, 4);
  add(root + 12, 'triangle', 0.5);
  add(root + 19, 'triangle', 0.3);
  drone = { out: out, oscs: oscs, root: root };
}
function stopDrone(fade) {
  if (!drone) return;
  const d = drone;
  drone = null;
  droneUse = null;
  const t = ctx.currentTime, f = fade === undefined ? 0.6 : fade;
  d.out.gain.cancelScheduledValues(t);
  d.out.gain.setValueAtTime(d.out.gain.value, t);
  d.out.gain.linearRampToValueAtTime(0, t + f);
  d.oscs.forEach((o) => o.stop(t + f + 0.05));
}
/* ---- ear quiz over the drone ---- */
const EAR_PER_TONIC = 12;           /* a new tonic every 12 notes */
const ear = { tonic: 0, deg: null, n: 0, phase: 'idle', token: 0, streak: 0 };
function earLevel() { const n = Number(Store.data.pref.earLevel); return n >= 0 && n < EAR_LEVELS.length ? n : 0; }
function earOn() { return droneOn() && droneUse === 'ear'; }
function earMidi(deg) { return 55 + ((ear.tonic - 7 + 12) % 12) + DEGREE_SEMI[deg]; }   /* tonic G3 to F#4 */
function newEarTonic() { let t; do { t = Math.floor(Math.random() * 12); } while (t === ear.tonic && ear.n); ear.tonic = t; }
function startEar() {
  ear.n = 0; ear.deg = null; ear.streak = 0;
  newEarTonic();
  loadKit().catch(() => {});
  startDrone(ear.tonic, earMidi('1') - 12);   /* always one octave under the test notes' 1 */
  droneUse = 'ear';
  earNext(1400);
}
function stopEar() { if (earOn()) stopDrone(); ear.phase = 'idle'; ear.token++; }
function earNext(delay) {
  const tk = ++ear.token;
  ear.phase = 'wait';
  renderEar(true);
  setTimeout(() => {
    if (tk !== ear.token || !earOn()) return;
    if (ear.n && ear.n % EAR_PER_TONIC === 0 && ear.deg !== null) {
      newEarTonic();
      startDrone(ear.tonic, earMidi('1') - 12); droneUse = 'ear';
      ear.deg = null;
      const st = $('#rt-ear-status');
      st.className = 'rt-ear-status';
      st.textContent = '으뜸음이 ' + noteLabel(ear.tonic) + '(으)로 바뀌었어요';
      earNext(1800);
      return;
    }
    ear.deg = pickEarDegree(earLevelPool(earLevel()), targetsFor(today()), ear.deg);
    ear.phase = 'ask';
    playDegree(earMidi(ear.deg));
    renderEar();
  }, delay);
}
function earAnswer(deg) {
  if (ear.phase !== 'ask') return;
  const ok = deg === ear.deg;
  ear.phase = 'shown';
  ear.n++;
  RoutineStore.update((d) => Object.assign(d, { earQ: (d.earQ || 0) + 1, earOk: (d.earOk || 0) + (ok ? 1 : 0) }));
  const st = $('#rt-ear-status');
  const name = noteLabel(ear.tonic + DEGREE_SEMI[ear.deg]);
  st.className = 'rt-ear-status ' + (ok ? 'ok' : 'ng');
  st.textContent = ok ? '맞았어요 · ' + ear.deg + ' (' + name + ')' : '정답 ' + ear.deg + ' (' + name + ') · 고른 답 ' + deg;
  $$('#rt-ear-pad button').forEach((b) => {
    b.classList.toggle('ok', b.dataset.deg === ear.deg);
    b.classList.toggle('ng', !ok && b.dataset.deg === deg);
  });
  ear.streak = ok ? ear.streak + 1 : 0;
  const len = playResolve(ear.deg);
  renderEar(true);
  earNext(len * 1000 + (ok ? 500 : 900));
}
/* the tested note, then the steps down (or up) to the tonic; returns how long it takes in seconds */
const RESOLVE_STEP = 0.42;
function playResolve(deg) {
  const path = EAR_RESOLVE[deg] || [0];
  const base = earMidi('1');
  if (ensureAudio()) {
    loadKit().then((kit) => {
      const t0 = ctx.currentTime + 0.05;
      path.forEach((semi, i) => playOne(kit.chord, base + semi, t0 + i * RESOLVE_STEP, i === path.length - 1 ? 0.7 : 0.36, 0.75));
    }).catch(() => {});
  }
  return path.length * RESOLVE_STEP + 0.4;
}
function setEarLevel(n) {
  Store.setPref('earLevel', n);
  ear.streak = 0;
  if (earOn() && ear.phase === 'ask' && earLevelPool(n).indexOf(ear.deg) < 0) earNext(300);
  renderEar(ear.phase === 'shown');
}
function renderEar(keepMarks) {
  const on = earOn();
  const d = RoutineStore.day();
  const targets = targetsFor(today());
  $('#rt-ear-go').textContent = on ? '■ 멈추기' : '▶ 시작';
  $('#rt-ear-go').setAttribute('aria-pressed', String(on));
  $('#rt-ear-again').disabled = !(on && ear.phase === 'ask');
  $('#rt-ear-key').textContent = on ? '으뜸음 ' + noteLabel(ear.tonic) : '오늘의 도수: ' + targets.join(' · ');
  $('#rt-ear-score').textContent = d.earQ ? '오늘 맞힘 ' + (d.earOk || 0) + '/' + d.earQ : '';
  const lv = earLevel(), pool = earLevelPool(lv);
  $$('#rt-ear-levels button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.lv) === lv)));
  const up = $('#rt-ear-up');
  up.hidden = !(ear.streak >= EAR_LEVEL_UP && lv < EAR_LEVELS.length - 1);
  if (!up.hidden) up.textContent = '연속 ' + ear.streak + '개! 다음 단계(' + EAR_LEVEL_LABELS[lv + 1] + ')로 ▶';
  $$('#rt-ear-pad button').forEach((b) => {
    b.hidden = pool.indexOf(b.dataset.deg) < 0;
    b.disabled = !(on && ear.phase === 'ask');
    b.classList.toggle('target', targets.indexOf(b.dataset.deg) >= 0);
    if (!keepMarks) { b.classList.toggle('ok', false); b.classList.toggle('ng', false); }
  });
  const st = $('#rt-ear-status');
  if (!on) { st.className = 'rt-ear-status'; st.textContent = ''; }
  else if (ear.phase === 'ask' && !keepMarks) { st.className = 'rt-ear-status'; st.textContent = '몇 도일까요?'; }
}
function setDroneVolume(v) {
  if (drone) drone.out.gain.setTargetAtTime(0.16 * v, ctx.currentTime, 0.05);
}
/* one note of the chosen instrument over the drone */
async function playDegree(midi) {
  if (!ensureAudio()) return;
  let kit;
  try { kit = await loadKit(); } catch (e) { return; }
  playOne(kit.chord, midi, ctx.currentTime + 0.004, 0.9, 0.8);
}

function silenceInBackground() {
  if (droneOn()) { stopEar(); stopDrone(0.05); }
  ear.phase = 'idle'; ear.token++;
  if (state.view === 'improv') impStop();
  if (playing) stop(null, true);
  haltSound();
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  if (state.view === 'routine') renderDrone();
}

/* ---- screen ---- */
let routineQuiz = false;           /* 'phone' or 'guitar' when the progression quiz was started from the routine: its time counts */
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
function noteLabel(pc) { return keyLabel(keyObj('major', ((pc % 12) + 12) % 12)); }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

function routineSummary() {
  const d = RoutineStore.day();
  const n = ['drone', 'quiz', 'phrase'].filter((x) => d[x]).length;
  return routineDone(d) ? '오늘 끝! 연속 ' + RoutineStore.streak() + '일' : n + '/3 · 연속 ' + RoutineStore.streak() + '일';
}
function renderRoutineSteps() {
  const d = RoutineStore.day();
  const box = $('#rt-steps');
  box.textContent = '';
  [['drone', '① 도수'], ['quiz', '② 퀴즈'], ['phrase', '③ 프레이즈']].forEach((s) => {
    box.appendChild(el('span', 'rt-step' + (d[s[0]] ? ' done' : ''), (d[s[0]] ? '✓ ' : '') + s[1]));
  });
  if (d.guitarDay) box.appendChild(el('span', 'rt-step' + (guitarDone(d) ? ' done' : ''), (guitarDone(d) ? '✓ ' : '') + '🎸 기타'));
  $('#rt-streak').textContent = routineSummary();
}
function renderTonic() {
  const tonic = droneTonic();
  $$('#rt-tonics button').forEach((b) => {
    b.textContent = noteLabel(Number(b.dataset.pc));
    b.setAttribute('aria-pressed', String(Number(b.dataset.pc) === tonic));
  });
  const targets = targetsFor(today());
  const noteOf = (deg) => noteLabel(tonic + DEGREE_SEMI[deg]);
  const box = $('#rt-targets');
  box.textContent = '';
  ['1'].concat(targets).forEach((deg, i) => {
    const b = el('button', 'rt-deg' + (i === 0 ? ' ref' : ''));
    b.type = 'button';
    b.dataset.semi = String(DEGREE_SEMI[deg]);
    b.append(el('b', '', deg), el('small', '', noteOf(deg)));
    box.appendChild(b);
  });
  $('#rt-target-text').textContent = '오늘의 도수: ' + targets.join(' · ') + ' (으뜸음 ' + noteLabel(tonic) + '에서 ' + targets.map(noteOf).join(' · ') + ')';
}
function renderDrone() {
  const d = RoutineStore.day();
  $('#rt-drone-time').textContent = d.drone ? '✓ 5분 끝 (' + fmtTime(d.droneSec) + ')' : fmtTime(Math.max(0, DRONE_SEC - d.droneSec)) + ' 남음';
  $('#rt-drone-bar').style.width = Math.min(100, 100 * d.droneSec / DRONE_SEC) + '%';
  const g = droneOn() && droneUse === 'guitar';
  const b = $('#rt-drone');
  b.textContent = g ? '■ 드론 끄기' : '▶ 드론 켜기';
  b.setAttribute('aria-pressed', String(g));
  renderEar(true);
}
function renderRoutineQuiz() {
  const d = RoutineStore.day();
  const t = d.quiz ? '✓ 10분 끝 (' + fmtTime(d.quizSec) + ')' : '오늘 ' + fmtTime(d.quizSec) + ' / 10:00';
  $('#rt-quiz-time').textContent = t;
  $('#rt-quiz-bar').style.width = Math.min(100, 100 * d.quizSec / ROUTINE_QUIZ_SEC) + '%';
  /* the same numbers on the quiz screen while a routine quiz runs */
  const bar = $('#rt-quizbar');
  bar.hidden = !routineQuiz;
  bar.classList.toggle('done', !!d.quiz);
  $('#rt-quizbar-time').textContent = d.quiz ? '✓ ' + fmtTime(d.quizSec) : fmtTime(Math.max(0, ROUTINE_QUIZ_SEC - d.quizSec));
  $('#rt-quizbar-label').textContent = routineQuiz === 'guitar' ? '기타 · 답한 뒤 배킹에 맞춰 같이 쳐 보세요'
    : d.quiz ? '오늘의 루틴 · 퀴즈 10분 끝!' : '오늘의 루틴 · 퀴즈 10분';
}
function renderGuitar() {
  const d = RoutineStore.day();
  const on = !!d.guitarDay;
  $('#rt-guitar-toggle').setAttribute('aria-pressed', String(on));
  $('#rt-guitar').hidden = !on;
  if (!on) return;
  const mark = (sel, v) => { const b = $(sel); b.setAttribute('aria-pressed', String(!!v)); b.textContent = v ? '✓ 했어요' : '했어요'; };
  /* 1. saved phrases: one string first, then one position */
  const ul = $('#rt-g-phrases');
  ul.textContent = '';
  const list = RoutineStore.phrases();
  $('#rt-g-none').hidden = list.length > 0;
  list.forEach((p) => {
    const li = el('li', 'rt-gphrase');
    const t = el('div', 'rg-text');
    t.append(el('strong', '', p.song || '(곡 이름 없음)'), el('span', 'rp-notes', p.notes));
    if (p.memo) t.appendChild(el('span', 'rp-memo', p.memo));
    const chips = el('div', 'rg-chips');
    [['line', '한 줄'], ['pos', '한 포지션']].forEach((c) => {
      const b = el('button', 'chip', (p[c[0]] ? '✓ ' : '') + c[1]);
      b.type = 'button'; b.dataset.id = p.id; b.dataset.m = c[0];
      b.setAttribute('aria-pressed', String(!!p[c[0]]));
      chips.appendChild(b);
    });
    li.append(t, chips);
    ul.appendChild(li);
  });
  mark('#rt-g0-done', d.gDrone);
  mark('#rt-g1-done', d.gPhrase);
  /* 2. blues scale book: sing, play, move to another key */
  const lick = d.lick || {};
  $$('#rt-lick button').forEach((b) => b.setAttribute('aria-pressed', String(!!lick[b.dataset.s])));
  $('#rt-move-key').textContent = '오늘 옮길 키: ' + noteLabel(moveKeyFor(today()));
  /* 3. progressions heard in the quiz today */
  const hl = $('#rt-heard');
  hl.textContent = '';
  (d.heard || []).forEach((h) => {
    const li = el('li', 'rt-heard-item');
    li.append(el('span', 'rh-key', h.key), el('strong', 'rh-chords', h.chords), el('span', 'rh-roman', h.roman + (h.name ? ' · ' + h.name : '')));
    hl.appendChild(li);
  });
  $('#rt-heard-none').hidden = !!(d.heard && d.heard.length);
  mark('#rt-g3-done', d.gProg);
}
/* called by the quiz after any progression answer (any quiz, not just the routine) */
function noteHeard(q) {
  try {
    RoutineStore.update((d) => Object.assign(d, { heard: addHeard(d.heard, {
      id: q.prog.id, roman: q.prog.roman, name: q.prog.name || '', key: keyLabel(q.key) + ' ' + modeWord(q.mode), chords: chordText(q.chords)
    }) }));
  } catch (e) {}
}
let phraseDelArmed = null;
function renderPhrases() {
  const list = RoutineStore.phrases();
  const k = today();
  $('#rt-phrase-count').textContent = '프레이즈 모음 (' + list.length + ')';
  const ul = $('#rt-phrases');
  ul.textContent = '';
  list.forEach((p) => {
    const li = el('li', 'rt-phrase' + (p.date === k ? ' today' : ''));
    const head = el('div', 'rp-head');
    head.append(el('strong', '', p.song || '(곡 이름 없음)'), el('span', '', p.date));
    li.append(head, el('div', 'rp-notes', p.notes));
    if (p.memo) li.appendChild(el('div', 'rp-memo', p.memo));
    const del = el('button', 'ghost rp-del', '지우기');
    del.type = 'button';
    del.dataset.id = p.id;
    li.appendChild(del);
    ul.appendChild(li);
  });
}
function openRoutine() {
  clearTimeout(beatTimer);
  if (playing) stop();
  state.phase = 'idle';
  routineQuiz = false;
  const now = new Date();
  $('#rt-date').textContent = (now.getMonth() + 1) + '월 ' + now.getDate() + '일 (' + WEEK[now.getDay()] + ')';
  $$('.rt-vol-in').forEach((x) => { x.value = String(droneVolume()); });
  show('routine');
  renderRoutineSteps(); renderTonic(); renderDrone(); renderRoutineQuiz(); renderPhrases(); renderGuitar();
}
function startRoutineQuiz(mode) {
  stopDrone();
  routineQuiz = mode === 'guitar' ? 'guitar' : 'phone';
  startSession('prog');
  renderRoutineQuiz();
}
/* every second: drone time while the drone sounds on the routine screen, quiz time while a routine quiz is open;
   nothing counts while the page is hidden */
function routineTick() {
  if (document.hidden) return;
  if (state.view === 'routine' && earOn()) {
    const d = RoutineStore.update((x) => Object.assign(x, { droneSec: x.droneSec + 1, drone: x.drone || x.droneSec + 1 >= DRONE_SEC }));
    renderDrone();
    if (d.droneSec === DRONE_SEC) renderRoutineSteps();
  } else if (state.view === 'quiz' && routineQuiz) {
    const before = RoutineStore.day();
    if (before.quizSec >= ROUTINE_QUIZ_SEC) return;
    RoutineStore.update((x) => { const s = Math.min(ROUTINE_QUIZ_SEC, x.quizSec + 1); return Object.assign(x, { quizSec: s, quiz: x.quiz || s >= ROUTINE_QUIZ_SEC }); });
    renderRoutineQuiz();
  }
}
function wireRoutine() {
  const tb = $('#rt-tonics');
  for (let pc = 0; pc < 12; pc++) {
    const b = el('button', 'chip');
    b.type = 'button'; b.dataset.pc = String(pc);
    tb.appendChild(b);
  }
  tb.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pc]');
    if (!b) return;
    Store.setPref('droneTonic', Number(b.dataset.pc));
    if (droneOn() && droneUse === 'guitar') { startDrone(droneTonic()); droneUse = 'guitar'; }
    renderTonic();
  });
  $('#rt-targets').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-semi]');
    if (b) playDegree(60 + droneTonic() + Number(b.dataset.semi));
  });
  $('#rt-drone').addEventListener('click', () => {
    if (droneOn() && droneUse === 'guitar') stopDrone();
    else { stopEar(); loadKit().catch(() => {}); startDrone(droneTonic()); droneUse = 'guitar'; }
    renderDrone();
  });
  const pad = $('#rt-ear-pad');
  EAR_DEGREES.forEach((deg) => { const b = el('button', '', deg); b.type = 'button'; b.dataset.deg = deg; pad.appendChild(b); });
  pad.addEventListener('click', (e) => { const b = e.target.closest('button[data-deg]'); if (b) earAnswer(b.dataset.deg); });
  $('#rt-ear-go').addEventListener('click', () => { if (earOn()) stopEar(); else startEar(); renderDrone(); });
  const lvBox = $('#rt-ear-levels');
  EAR_LEVEL_LABELS.forEach((t, n) => { const b = el('button', 'chip', t); b.type = 'button'; b.dataset.lv = String(n); lvBox.appendChild(b); });
  lvBox.addEventListener('click', (e) => { const b = e.target.closest('button[data-lv]'); if (b) setEarLevel(Number(b.dataset.lv)); });
  $('#rt-ear-up').addEventListener('click', () => setEarLevel(Math.min(EAR_LEVELS.length - 1, earLevel() + 1)));
  $('#rt-ear-again').addEventListener('click', () => { if (earOn() && ear.phase === 'ask') playDegree(earMidi(ear.deg)); });
  $$('.rt-vol-in').forEach((x) => x.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    setDroneVolume(v);
    Store.setPref('droneVol', v);
    $$('.rt-vol-in').forEach((y) => { if (y !== e.target) y.value = String(v); });
  }));
  $('#rt-drone-done').addEventListener('click', () => { RoutineStore.update((d) => Object.assign(d, { drone: true })); renderDrone(); renderRoutineSteps(); });
  $('#rt-quiz-go').addEventListener('click', () => startRoutineQuiz('phone'));
  $('#rt-g-quiz').addEventListener('click', () => startRoutineQuiz('guitar'));
  $('#rt-guitar-toggle').addEventListener('click', () => {
    RoutineStore.update((d) => Object.assign(d, { guitarDay: !d.guitarDay }));
    if (!RoutineStore.day().guitarDay && droneOn() && droneUse === 'guitar') stopDrone();
    renderGuitar(); renderRoutineSteps(); renderDrone();
  });
  const flip = (key) => () => { RoutineStore.update((d) => { d[key] = !d[key]; return d; }); renderGuitar(); renderRoutineSteps(); };
  $('#rt-g0-done').addEventListener('click', flip('gDrone'));
  $('#rt-g1-done').addEventListener('click', flip('gPhrase'));
  $('#rt-g3-done').addEventListener('click', flip('gProg'));
  $('#rt-lick').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-s]');
    if (!b) return;
    RoutineStore.update((d) => { d.lick = Object.assign({}, d.lick); d.lick[b.dataset.s] = !d.lick[b.dataset.s]; return d; });
    renderGuitar(); renderRoutineSteps();
  });
  const book = $('#rt-book');
  book.value = RoutineStore.book();
  book.addEventListener('change', () => RoutineStore.setBook(book.value.trim()));
  $('#rt-g-phrases').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-m]');
    if (!b) return;
    RoutineStore.savePhrases(RoutineStore.phrases().map((p) => {
      if (p.id !== b.dataset.id) return p;
      const n = Object.assign({}, p);
      if (n[b.dataset.m]) delete n[b.dataset.m]; else n[b.dataset.m] = true;
      return n;
    }));
    renderGuitar();
  });
  $('#rt-quizbar-back').addEventListener('click', openRoutine);
  $('#routine-back').addEventListener('click', showHome);

  const form = $('#rt-phrase-form');
  form.notes.addEventListener('input', () => form.notes.setCustomValidity(''));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const notes = form.notes.value.trim();
    const n = phraseNoteCount(notes);
    if (n < 2 || n > 4) { form.notes.setCustomValidity('2~4음을 띄어 써 주세요 (예: 3 2 1 또는 E D C)'); form.notes.reportValidity(); return; }
    const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: today(), song: form.song.value.trim(), notes: notes };
    const memo = form.memo.value.trim();
    if (memo) item.memo = memo;
    try { RoutineStore.savePhrases([item].concat(RoutineStore.phrases())); }
    catch (err) { $('#rt-phrase-note').textContent = '저장하지 못했어요. 이 환경에서는 기기에 저장할 수 없어요.'; return; }
    RoutineStore.update((d) => Object.assign(d, { phrase: true }));
    form.reset();
    renderPhrases(); renderRoutineSteps(); renderGuitar();
  });
  /* delete asks twice, like 기록 초기화 */
  $('#rt-phrases').addEventListener('click', (e) => {
    const b = e.target.closest('button.rp-del');
    if (!b) return;
    if (phraseDelArmed && phraseDelArmed.id === b.dataset.id) {
      clearTimeout(phraseDelArmed.t); phraseDelArmed = null;
      RoutineStore.savePhrases(RoutineStore.phrases().filter((p) => p.id !== b.dataset.id));
      renderPhrases(); renderGuitar();
      return;
    }
    if (phraseDelArmed) clearTimeout(phraseDelArmed.t);
    renderPhrases();
    const again = $('#rt-phrases button.rp-del[data-id="' + b.dataset.id + '"]');
    again.textContent = '한 번 더 누르면 지워져요';
    phraseDelArmed = { id: b.dataset.id, t: setTimeout(() => { phraseDelArmed = null; renderPhrases(); }, 4000) };
  });
  /* leaving the app (another app, screen off, tab hidden) silences everything; nothing starts again by itself */
  document.addEventListener('visibilitychange', () => { if (document.hidden) silenceInBackground(); });
  window.addEventListener('pagehide', silenceInBackground);
  setInterval(routineTick, 1000);
}
