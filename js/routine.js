/* 오늘의 루틴: ① 드론 + 도수 부르기 5분 ② 코드 진행 퀴즈 10분 ③ 오늘의 프레이즈.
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
/* "3 2 1", "E D C", "3,2,1" → 3 notes; a phrase is 2–4 notes */
function phraseNoteCount(s) { return String(s).trim().split(/[\s,·-]+/).filter(Boolean).length; }

if (typeof module !== 'undefined') {
  module.exports = { DEGREE_SEMI, TARGET_PAIRS, targetsFor, routineDay, routineDone, routineStreak, addDaysR, phraseNoteCount };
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
  phrases() { try { return JSON.parse(localStorage.getItem(this.PHRASES)) || []; } catch (e) { return []; } },
  savePhrases(list) { localStorage.setItem(this.PHRASES, JSON.stringify(list)); }
};

/* ---- drone: root two slightly detuned saws, octave and fifth above, low-passed ---- */
let drone = null;
function droneOn() { return !!drone; }
function droneVolume() { const v = Number(Store.data.pref.droneVol); return v > 0 ? v : 0.6; }
function droneTonic() { const t = Store.data.pref.droneTonic; return Number.isInteger(t) && t >= 0 && t < 12 ? t : 0; }
function startDrone(pc) {
  stopDrone(0.05);
  if (!ensureAudio()) return;
  const out = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
  out.gain.setValueAtTime(0, ctx.currentTime);
  out.gain.linearRampToValueAtTime(0.16 * droneVolume(), ctx.currentTime + 1.2);
  out.connect(lp); lp.connect(bus.intro);
  let root = 36 + pc;
  if (root < 40) root += 12;                           /* E2–D#3 */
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
  drone = { out: out, oscs: oscs };
}
function stopDrone(fade) {
  if (!drone) return;
  const d = drone;
  drone = null;
  const t = ctx.currentTime, f = fade === undefined ? 0.6 : fade;
  d.out.gain.cancelScheduledValues(t);
  d.out.gain.setValueAtTime(d.out.gain.value, t);
  d.out.gain.linearRampToValueAtTime(0, t + f);
  d.oscs.forEach((o) => o.stop(t + f + 0.05));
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

/* ---- screen ---- */
let routineQuiz = false;           /* the progression quiz was started from the routine: its time counts */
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
  [['drone', '① 드론'], ['quiz', '② 퀴즈'], ['phrase', '③ 프레이즈']].forEach((s) => {
    box.appendChild(el('span', 'rt-step' + (d[s[0]] ? ' done' : ''), (d[s[0]] ? '✓ ' : '') + s[1]));
  });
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
  const b = $('#rt-drone');
  b.textContent = droneOn() ? '■ 드론 끄기' : '▶ 드론 켜기';
  b.setAttribute('aria-pressed', String(droneOn()));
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
  $('#rt-quizbar-label').textContent = d.quiz ? '오늘의 루틴 · 퀴즈 10분 끝!' : '오늘의 루틴 · 퀴즈 10분';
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
  $('#rt-vol').value = String(droneVolume());
  show('routine');
  renderRoutineSteps(); renderTonic(); renderDrone(); renderRoutineQuiz(); renderPhrases();
}
function startRoutineQuiz() {
  stopDrone();
  routineQuiz = true;
  startSession('prog');
  renderRoutineQuiz();
}
/* every second: drone time while the drone sounds on the routine screen, quiz time while a routine quiz is open;
   nothing counts while the page is hidden */
function routineTick() {
  if (document.hidden) return;
  if (state.view === 'routine' && droneOn()) {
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
    if (droneOn()) startDrone(droneTonic());
    renderTonic();
  });
  $('#rt-targets').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-semi]');
    if (b) playDegree(60 + droneTonic() + Number(b.dataset.semi));
  });
  $('#rt-drone').addEventListener('click', () => {
    if (droneOn()) stopDrone();
    else { loadKit().catch(() => {}); startDrone(droneTonic()); }
    renderDrone();
  });
  $('#rt-vol').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    setDroneVolume(v);
    Store.setPref('droneVol', v);
  });
  $('#rt-drone-done').addEventListener('click', () => { RoutineStore.update((d) => Object.assign(d, { drone: true })); renderDrone(); renderRoutineSteps(); });
  $('#rt-quiz-go').addEventListener('click', startRoutineQuiz);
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
    renderPhrases(); renderRoutineSteps();
  });
  /* delete asks twice, like 기록 초기화 */
  $('#rt-phrases').addEventListener('click', (e) => {
    const b = e.target.closest('button.rp-del');
    if (!b) return;
    if (phraseDelArmed && phraseDelArmed.id === b.dataset.id) {
      clearTimeout(phraseDelArmed.t); phraseDelArmed = null;
      RoutineStore.savePhrases(RoutineStore.phrases().filter((p) => p.id !== b.dataset.id));
      renderPhrases();
      return;
    }
    if (phraseDelArmed) clearTimeout(phraseDelArmed.t);
    renderPhrases();
    const again = $('#rt-phrases button.rp-del[data-id="' + b.dataset.id + '"]');
    again.textContent = '한 번 더 누르면 지워져요';
    phraseDelArmed = { id: b.dataset.id, t: setTimeout(() => { phraseDelArmed = null; renderPhrases(); }, 4000) };
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && droneOn() && ctx && ctx.state === 'suspended') ctx.resume(); });
  setInterval(routineTick, 1000);
}
