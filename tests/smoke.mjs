// Browser smoke test: serves the site locally and walks through every screen with real audio.
// Run: npm run smoke   (needs Playwright's Chromium: npx playwright install chromium)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.md': 'text/plain' };
const server = http.createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/musichero/, '') || '/';
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file)); }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const URL_ = `http://localhost:${server.address().port}/musichero/`;

let failed = 0;
const check = (cond, name) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) failed++; };

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn) => page.evaluate(fn);
const fits = async () => { const [h, w] = await ev('[document.documentElement.scrollHeight, document.documentElement.scrollWidth]'); return h <= 640 && w <= 360; };
const answerIdx = () => ev('state.q.options.findIndex((o) => o.id === state.q.answerId)');

try {
  await page.goto(URL_);
  await page.waitForTimeout(300);
  check(await ev("document.querySelector('h1').textContent") === 'Music Hero', 'home renders');
  check(await ev("document.querySelectorAll('#home .mode').length") === 6, 'home lists the routine, three quizzes, the improvisation ear and review');
  /* unlock 중수: extra XP goes in as a base so it survives reloads like real records */
  await ev("Store.doc.bases.test = { at: Date.now(), data: { xp: 1000 } }; Store.data.xp += 1000; Store.save()");

  // progression quiz, multiple choice
  await page.click('#m-prog');
  await page.click('#levels [data-v="mid"]');
  await page.click('#start');
  await page.waitForTimeout(2500);
  check(await ev('playing && !!current'), 'progression quiz plays');
  check(await fits(), 'quiz fits one phone screen');
  await page.click('#chart .bar >> nth=2');
  await page.waitForTimeout(150);
  check(await ev("Array.from(document.querySelectorAll('#chart .bar')).findIndex((e) => e.classList.contains('on'))") === 2, 'tapping a bar jumps there');
  const a = await answerIdx();
  await page.click(`.opt >> nth=${a}`);
  check(await ev("state.phase === 'answered' && document.querySelector('#status').textContent.startsWith('정답')"), 'right answer is graded');
  await page.click(`.opt >> nth=${(a + 1) % 4}`);
  await page.waitForTimeout(150);
  check(await ev('playing && state.nowIdx >= 0'), 'switching options keeps playing');
  await page.click('#next');
  await page.waitForTimeout(400);
  check(await ev("state.phase === 'asking'"), 'next question');
  await page.click('#quit');

  // progression quiz, written
  await page.click('#m-prog');
  await page.click('#amode [data-a="free"]');
  await page.click('#start');
  await page.waitForTimeout(400);
  const picks = await ev('state.q.prog.steps.map((st) => state.q.palette.findIndex((x) => x.step[0] === st[0] && x.step[1] === st[1]))');
  for (const i of picks) await page.click(`.pal-btn >> nth=${i}`);
  await page.click('#confirm');
  check(await ev("document.querySelector('#status').textContent.startsWith('정답')"), 'written progression answer is graded');
  check(await fits(), 'written answer fits one phone screen');
  await page.click('#quit');
  await page.click('#m-prog');
  await page.click('#amode [data-a="choice"]');
  await page.click('#setup-back');

  // key quiz
  await page.click('#m-key');
  await page.click('#start');
  await page.waitForTimeout(2500);
  const k = await answerIdx();
  await page.click(`.opt >> nth=${k}`);
  check(await ev('state.sel') === k && await ev('oneShots.length > 0'), 'tapping a note sounds it');
  await page.click('#confirm');
  check(await ev("document.querySelector('#status').textContent.startsWith('정답')"), 'key answer is graded');
  await page.click('#quit');

  // every backing style renders sound in every part, and the quiz shows the style
  const levels = await ev(`(async () => {
    const kit = await loadKit();
    const q = makeProgQuestion('major', null, 0, 'axis');
    prepareVoicing(q.chords);
    const peak = (b) => { const d = b.getChannelData(0); let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return m; };
    const out = {};
    for (const id of STYLE_IDS) {
      const st = renderStems(q.chords, 100, kit, id);
      out[id] = Math.min(peak(st.bufs.chord), peak(st.bufs.bass), STYLES[id].melody.length ? peak(st.bufs.melody) : 1, peak(drumsFor(4, 100, id)));
    }
    return out;
  })()`);
  check(Object.values(levels).every((v) => v > 0.02 && v < 4), 'every style makes sound ' + JSON.stringify(levels));
  await page.click('#m-prog');
  await page.click('#styles [data-s="bossa"]');
  await page.click('#start');
  await page.waitForTimeout(400);
  check(await ev("document.querySelector('#bpmv').textContent.endsWith('보사노바') && currentStyle() === 'bossa'"), 'quiz uses the chosen style');
  await page.click('#quit');
  await page.click('#m-prog');
  await page.click('#styles [data-s="pop"]');
  await page.click('#setup-back');

  // chord-quality quiz
  await page.click('#m-qual');
  check(await ev("document.querySelector('#amode').closest('.field').hidden && document.querySelector('#levels [data-v=custom]').hidden"), 'quality quiz setup hides what does not apply');
  await page.click('#levels [data-v="hard"]');
  await page.click('#start');
  await page.waitForTimeout(300);
  check(await ev("document.querySelectorAll('.opt').length === 9 && oneShots.length >= 3"), 'quality quiz plays the chord and offers nine kinds');
  check(await fits(), 'quality quiz fits one phone screen');
  const qa = await answerIdx();
  await page.click(`.opt >> nth=${qa}`);
  check(await ev("document.querySelector('#status').textContent.startsWith('정답') && /^[A-G]/.test(document.querySelector('#key').textContent)"), 'quality answer is graded and the chord named');
  await page.click(`.opt >> nth=${(qa + 1) % 9}`);
  await page.waitForTimeout(150);
  check(await ev("chords[0].quality === state.q.options[state.nowIdx].id && oneShots.length >= 3"), 'other kinds can be heard after answering');
  await page.click('#next');
  await page.waitForTimeout(200);
  const wrongQ = await answerIdx();
  await page.click(`.opt >> nth=${(wrongQ + 1) % 9}`);
  check(await ev("Store.data.review.some((r) => r.t === 'qual')"), 'a wrong kind goes to review');
  await page.click('#quit');

  // improvisation ear: two solos, one spoiled
  await page.evaluate("showHome()");
  await page.click('#m-improv');
  await page.waitForTimeout(1500);
  check(await ev("imp.playing === 'A' && playing && !!current && oneShots.length > 5"), 'improv: solo A plays over the backing by itself');
  check(await fits(), 'improv: the question fits one phone screen');
  check(await ev("document.querySelector('#imp-go').disabled"), 'improv: needs a side and a reason');
  await page.click('#imp-play [data-s=B]');
  await page.waitForTimeout(300);
  check(await ev("imp.playing === 'B' && playing"), 'improv: tapping B switches');
  await page.click(`#imp-side [data-s=${await ev('imp.q.badSide')}]`);
  await page.click(`#imp-reasons [data-f=${await ev('imp.q.flaw')}]`);
  await page.click('#imp-go');
  check(await ev("imp.phase === 'shown' && !playing && document.querySelector('#imp-status').textContent.startsWith('맞았어요') && document.querySelectorAll('#imp-rolls svg').length === 2 && !!document.querySelector('#imp-rolls .note.bad')"), 'improv: right answer shows both solos');
  await page.click('#imp-levels [data-v=hard]');
  await page.waitForTimeout(300);
  check(await ev("imp.q.level === 'hard' && document.querySelectorAll('#imp-reasons button').length === 4") && await fits(), 'improv: hard adds a fourth reason and still fits');
  const otherSide = await ev("imp.q.badSide === 'A' ? 'B' : 'A'");
  await page.click(`#imp-side [data-s=${otherSide}]`);
  await page.click('#imp-reasons button >> nth=0');
  await page.click('#imp-go');
  check(await ev("ImprovStore.load().stats.hard[imp.q.flaw].seen === 1 && ImprovStore.load().stats.hard[imp.q.flaw].ok === 0 && ImprovStore.load().stats.easy[Object.keys(ImprovStore.load().stats.easy)[0]].ok === 1"), 'improv: results are kept per level and flaw');
  check(await ev('document.documentElement.scrollWidth <= 360'), 'improv: result has no sideways scroll');
  await page.click('#imp-go');
  await page.waitForTimeout(500);
  await page.click('#imp-back');
  await page.waitForTimeout(200);
  check(await ev("state.view === 'home' && !playing && !current && oneShots.length === 0"), 'improv: leaving silences everything');

  // daily routine: drone + degrees, progression quiz with a 10-minute timer, phrase of the day
  await page.click('#m-routine');
  check(await ev("!document.querySelector('#routine').hidden && document.querySelectorAll('#rt-ear-pad button').length === 9 && document.querySelectorAll('#rt-ear-pad button:not([hidden])').length === 2 && document.querySelector('#rt-guitar').hidden"), 'routine opens on the ear quiz at level 1·5; drone controls stay in the guitar section');
  await page.click('#rt-ear-go');
  await page.waitForTimeout(2300);
  check(await ev("earOn() && ear.phase === 'ask' && oneShots.length >= 0 && RoutineStore.day().droneSec >= 1 && !document.querySelector('#rt-ear-pad button').disabled"), 'ear quiz: drone on, a note asked, timer counts');
  check(await ev("drone.root + 12 === earMidi('1')"), 'ear drone root is one octave under the test tonic');
  check(await ev("(() => { const t = ear.tonic; const ok = Array.from({ length: 12 }, (_, pc) => { ear.tonic = pc; const r = earMidi('1') - 12; return r >= 43 && r <= 54 && (r - pc) % 12 === 0; }).every(Boolean); ear.tonic = t; return ok; })()"), 'for every tonic the drone root is G2–F#3, one octave under 1');
  const deg = await ev('ear.deg');
  await page.click(`#rt-ear-pad [data-deg="${deg}"]`);
  check(await ev("RoutineStore.day().earQ === 1 && RoutineStore.day().earOk === 1 && document.querySelector('#rt-ear-status').textContent.startsWith('맞았어요')"), 'a right degree is counted');
  check(await ev("oneShots.length >= 1"), 'the answer resolves to the tonic');
  await page.click('#rt-ear-levels [data-lv="5"]');
  check(await ev("Store.data.pref.earLevel === 5 && document.querySelectorAll('#rt-ear-pad button:not([hidden])').length === 9"), 'a higher level opens more degrees');
  await page.waitForFunction("ear.phase === 'ask'", null, { timeout: 4000 });
  const deg2 = await ev('ear.deg');
  const wrong = await ev(`EAR_DEGREES.find((d) => d !== '${deg2}')`);
  await page.click(`#rt-ear-pad [data-deg="${wrong}"]`);
  check(await ev("RoutineStore.day().earQ === 2 && RoutineStore.day().earOk === 1 && document.querySelector('#rt-ear-status').textContent.startsWith('정답') && document.querySelector('#rt-ear-pad .ok')"), 'a wrong degree shows the answer');
  await ev("ear.streak = 10; Store.setPref('earLevel', 1); renderEar(true)");
  check(await ev("!document.querySelector('#rt-ear-up').hidden"), 'ten right in a row suggests the next level');
  await page.click('#rt-ear-up');
  check(await ev("Store.data.pref.earLevel === 2 && document.querySelector('#rt-ear-up').hidden"), 'moving up a level');
  await ev("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))");
  check(await ev("!droneOn() && !earOn() && oneShots.length === 0"), 'leaving the app stops the drone and notes');
  await ev("Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))");
  await page.waitForTimeout(400);
  check(await ev("!droneOn() && document.querySelector('#rt-ear-go').textContent.includes('시작')"), 'coming back does not start sound by itself');
  await page.click('#rt-drone-done');
  check(await ev("RoutineStore.day().drone && document.querySelector('#rt-steps .rt-step').classList.contains('done')"), 'step 1 can be marked done');
  await page.click('#rt-quiz-go');
  await page.waitForTimeout(2300);
  check(await ev("state.view === 'quiz' && !droneOn() && !earOn() && !document.querySelector('#rt-quizbar').hidden && RoutineStore.day().quizSec >= 1"), 'routine quiz runs with its timer; drone stops');
  check(await fits(), 'routine quiz fits one phone screen');
  await page.click('#quit');
  check(await ev("state.view === 'routine' && !playing"), 'leaving a routine quiz goes back to the routine');
  await page.fill('#rt-phrase-form [name=song]', '테스트 곡');
  await page.fill('#rt-phrase-form [name=notes]', '3 2 1 7 6');
  await page.click('#rt-phrase-form button[type=submit]');
  check(await ev('RoutineStore.phrases().length') === 0, 'a phrase longer than 4 notes is refused');
  await page.fill('#rt-phrase-form [name=notes]', '3 2 1');
  await page.click('#rt-phrase-form button[type=submit]');
  check(await ev("RoutineStore.phrases().length === 1 && RoutineStore.day().phrase && document.querySelectorAll('#rt-phrases li').length === 1"), 'a phrase is saved and listed');
  await page.click('#rt-phrases .rp-del');
  await page.click('#rt-phrases .rp-del');
  check(await ev('RoutineStore.phrases().length') === 0, 'a phrase is deleted on the second tap');
  // guitar day: off by default, a toggle opens it for today only
  check(await ev("document.querySelector('#rt-guitar').hidden"), 'guitar day is off by default');
  await page.fill('#rt-phrase-form [name=notes]', 'E D C');
  await page.click('#rt-phrase-form button[type=submit]');
  await page.click('#rt-guitar-toggle');
  check(await ev("!document.querySelector('#rt-guitar').hidden && document.querySelectorAll('#rt-g-phrases li').length === 1 && document.querySelectorAll('#rt-steps .rt-step').length === 4"), 'guitar day lists saved phrases and adds a step');
  await page.click('#rt-g-phrases [data-m=line]');
  check(await ev("document.querySelectorAll('#rt-tonics .chip').length === 12 && document.querySelectorAll('#rt-targets .rt-deg').length === 3"), 'guitar day has the tonic picker and 1 + two target degrees');
  await page.click('#rt-tonics [data-pc="7"]');
  check(await ev("Store.data.pref.droneTonic === 7 && document.querySelector('#rt-targets .ref small').textContent === 'G'"), 'choosing a tonic renames the degrees');
  const droneBefore = await ev('RoutineStore.day().droneSec');
  await page.click('#rt-drone');
  await page.waitForTimeout(1300);
  await page.click('#rt-targets .rt-deg >> nth=1');
  await page.waitForTimeout(300);
  check(await ev(`droneOn() && droneUse === 'guitar' && oneShots.length > 0 && RoutineStore.day().droneSec === ${droneBefore}`), 'guitar drone plays degrees and does not count as the phone step');
  await page.click('#rt-drone');
  await page.click('#rt-g0-done');
  check(await ev("RoutineStore.phrases()[0].line === true"), 'a phrase remembers it was played on one string');
  await page.fill('#rt-book', '2장 릭 5');
  await page.press('#rt-book', 'Tab');
  for (const st of ['sing', 'play', 'move']) await page.click(`#rt-lick [data-s=${st}]`);
  await page.click('#rt-g1-done');
  check(await ev("RoutineStore.book() === '2장 릭 5' && RoutineStore.day().lick.move && /^오늘 옮길 키: /.test(document.querySelector('#rt-move-key').textContent)"), 'book progress and lick steps are kept');
  check(await ev("RoutineStore.day().heard.length >= 1 && document.querySelectorAll('#rt-heard li').length >= 1"), 'progressions heard in the quiz are listed');
  await page.click('#rt-g-quiz');
  await page.waitForTimeout(1500);
  const ga = await answerIdx();
  await page.click(`.opt >> nth=${ga}`);
  await page.waitForTimeout(300);
  check(await ev("state.view === 'quiz' && playing && document.querySelector('#rt-quizbar-label').textContent.startsWith('기타')"), 'play-along quiz keeps the backing going after the answer');
  await page.click('#quit');
  await page.click('#rt-g3-done');
  check(await ev("state.view === 'routine' && guitarDone(RoutineStore.day()) && document.querySelectorAll('#rt-steps .rt-step.done').length === 3"), 'guitar day completes without changing the phone steps');
  await page.click('#rt-guitar-toggle');
  check(await ev("document.querySelector('#rt-guitar').hidden && document.querySelectorAll('#rt-steps .rt-step').length === 3"), 'guitar day can be switched off');
  await page.click('#routine-back');
  check(await ev("!droneOn() && document.querySelector('#routine-desc').textContent.includes('2/3')"), 'home shows routine progress');
  await page.click('#m-prog');
  await page.click('#start');
  await page.waitForTimeout(1200);
  const qs = await ev('RoutineStore.day().quizSec');
  check(await ev("document.querySelector('#rt-quizbar').hidden"), 'a quiz started from home has no routine timer');
  await page.click('#quit');
  check(await ev(`RoutineStore.day().quizSec === ${qs}`), 'and does not count toward it');

  // records, theme, persistence
  await page.click('#cal');
  check(await ev("document.querySelectorAll('#heat button').length") === 17 * 7, 'activity grid');
  await page.click('#rec-back');
  await page.click('#theme');
  await page.reload();
  await page.waitForTimeout(300);
  check(await ev("document.documentElement.dataset.theme === 'dark' && Store.data.days[today()].q >= 3"), 'theme and progress survive a reload');
  check(await ev("Store.data.xp >= 1000 && Store.doc.events.length === Store.data.days[today()].q"), 'answers are kept as log events');

  // account: the Firebase SDK loads from the app's own files; sign-in and sync run against a stand-in server
  await page.click('#rec-back').catch(() => {});
  check(await ev("!document.querySelector('#account-panel').hidden && document.querySelector('#account-btn').textContent === '구글로 로그인'"), 'account panel offers Google sign-in');
  check(await ev("Cloud.load().then(() => !!Cloud.auth && Cloud.user === null)"), 'Firebase SDK loads; nobody signed in');
  await ev(`(() => {
    const db = { user: null, bases: {}, events: {} };
    let clock = 1;
    window.fakeDb = db;
    Cloud.server = () => ({
      async getUser() { return db.user; }, async setUser(u) { db.user = JSON.parse(JSON.stringify(u)); },
      async getBases() { return db.bases; }, async setBase(d, b) { db.bases[d] = b; },
      async eventsSince(ms) { return Object.values(db.events).filter((x) => x.st > ms).map((x) => ({ e: x.e, st: x.st })); },
      async putEvents(l) { l.forEach((e) => { db.events[e.id] = { e: e, st: clock++ }; }); }
    });
    Cloud.signedIn({ uid: 'u1', displayName: '테스트' });
  })()`);
  await page.waitForTimeout(300);
  check(await ev("Object.keys(fakeDb.events).length === Store.doc.events.length && Store.doc.events.length > 0 && /^테스트 · 동기화됨/.test(document.querySelector('#account-text').textContent) && document.querySelector('#account-btn').textContent === '로그아웃'"), 'signing in uploads the records made before');
  await ev("fakeDb.events['other.1'] = { e: { id: 'other.1', at: Date.now(), k: today(), t: 'key', q: 'C', m: 'major', ok: 1, r: 0, x: 10, g: 10 }, st: 999 }; fakeDb.user.pref.acc = 'sharp'; fakeDb.user.prefAt.acc = Date.now() + 1000");
  const before = await ev('Store.data.days[today()].q');
  await ev('Cloud.syncNow()');
  check(await ev(`Store.data.days[today()].q === ${before} + 1 && ACCIDENTAL === 'sharp' && document.querySelector('#acc [data-a=sharp]').getAttribute('aria-pressed') === 'true'`), 'answers and settings from another device arrive');
  await ev("Cloud.fb = { signOut: async () => {} }; Cloud.signOut()");
  check(await ev("Store.doc.events.length === 0 && !Store.doc.sync && Store.data.xp === 0"), 'signing out leaves this device empty');

  // Android app (Capacitor stubbed): a newer GitHub release shows a banner; tapping it downloads and installs
  const app = await ctx.newPage();
  app.on('pageerror', (e) => errors.push(String(e)));
  await app.route('https://api.github.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({
    tag_name: 'v9.0.0', draft: false, prerelease: false,
    assets: [{ name: 'musichero-v9.0.0-build900.apk', browser_download_url: 'https://github.com/anoband/musichero/releases/download/v9.0.0/musichero-v9.0.0-build900.apk' }]
  }) }));
  await app.addInitScript(() => {
    const listeners = {};
    const on = (name) => ({ addListener: async (ev, fn) => { (listeners[name + ev] = listeners[name + ev] || []).push(fn); return { remove() {} }; } });
    window.installed = [];
    window.Capacitor = { isNativePlatform: () => true, Plugins: {
      App: Object.assign(on('App'), { getInfo: async () => ({ build: '12', version: 'dev-12' }), exitApp() {} }),
      LocalNotifications: { getPending: async () => ({ notifications: [] }), cancel: async () => {}, schedule: async () => {}, requestPermissions: async () => ({ display: 'granted' }) },
      Updater: Object.assign(on('Updater'), {
        info: async () => ({ installer: 'com.google.android.packageinstaller', canInstall: true }),
        allowInstall: async () => {},
        install: async (o) => { (listeners.Updaterprogress || []).forEach((f) => f({ percent: 50 })); window.installed.push(o.url); }
      })
    } };
  });
  await app.goto(URL_);
  await app.waitForTimeout(500);
  check(await app.evaluate("!document.querySelector('#update-bar').hidden && document.querySelector('#update-text').textContent.includes('v9.0.0')"), 'app: a newer release shows the update banner');
  await app.click('#update-btn');
  await app.waitForTimeout(200);
  check(await app.evaluate("installed.length === 1 && installed[0].endsWith('build900.apk') && document.querySelector('#update-text').textContent.startsWith('설치 화면')"), 'app: tapping it downloads and opens the installer');
  check(await app.evaluate("!document.querySelector('#remind-panel').hidden && !document.querySelector('#account-panel').hidden"), 'app: reminder and account panels show');
  await app.close();

  // records saved by an earlier version move into the log on first start
  const old = await ctx.newPage();
  old.on('pageerror', (e) => errors.push(String(e)));
  await old.goto(URL_);
  await old.evaluate(() => {
    localStorage.clear();
    const y = addDays(today(), -1);
    const days = {};
    days[y] = { q: 5, right: 4, practice: 0, best: 3, cur: 1 };
    localStorage.setItem('chord-backing-progress-v1', JSON.stringify({ v: 1, xp: 320, days: days, review: [], prog: {}, quests: {}, weeks: {}, pref: { acc: 'sharp', kit: 'guitar' } }));
  });
  await old.reload();
  await old.waitForTimeout(300);
  check(await old.evaluate("Store.data.xp === 320 && document.querySelector('#streak-n').textContent === '1' && ACCIDENTAL === 'sharp' && state.kit === 'guitar'"), 'old records, streak and settings carry over');
  check(await old.evaluate("document.querySelector('#goal-detail').textContent === '문제 0/10' && !!localStorage.getItem('musichero-log-v2')"), 'new daily goal is 10 and the log is saved');
} catch (e) {
  failed++;
  console.log('FAIL ' + e.message);
}
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
