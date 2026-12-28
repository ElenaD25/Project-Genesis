// End-to-end browser test of Chapter 3 (THE HIDDEN TRUTH), all five rooms, through the real UI (key presses and clicks).
// It starts from a save made at the start of Chapter 3 (as the end of Chapter 2 leaves it), loaded with Continue.
// Covers: every room's inspections and puzzles, the one-way doors, staying for Subject 04 (ward, dorm, tunnels) and
// going straight on (theatre, control), the scratched messages, NOVA irritated (a repeated question about Subject 04,
// staring at the glass, lingering after the exit opened), a reload mid-chapter, and the chapter-complete screen.
// Usage: node tests/e2e-ch3.mjs [url] [screenshotDir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const url = process.argv[2] ?? 'http://localhost:4173/';
const shotDir = process.argv[3] ?? '.';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  if (!sessionStorage.getItem('e2e-init')) {
    localStorage.clear();
    sessionStorage.setItem('e2e-init', '1');
  }
});

// ------------------------------------------------------------------ helpers (as in tests/e2e.mjs)
const sim = (seconds) =>
  page.evaluate((sec) => {
    const g = window.__GENESIS__;
    const realTick = g.tick;
    g.tick = () => {};
    for (let i = 0; i < Math.round(sec * 60); i++) g.step(1 / 60);
    g.tick = realTick;
  }, seconds);
const dbg = () => page.evaluate(() => window.__GENESIS__.debug());
const lightLoop = () =>
  page.evaluate(() => {
    const g = window.__GENESIS__;
    g.tick = function () {
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.step(dt);
      const n = performance.now();
      if (n - (this._lastRender ?? 0) > 500) {
        this._lastRender = n;
        this.renderer.render(this.scene, this.camera);
      }
    };
  });
const shot = async (n) => {
  await page.evaluate(() => window.__GENESIS__.renderer.render(window.__GENESIS__.scene, window.__GENESIS__.camera)).catch(() => {});
  return page.screenshot({ path: `${shotDir}/${n}.png`, timeout: 60000 }).catch(() => console.log(`(screenshot ${n} skipped: slow software renderer)`));
};
const text = (sel) => page.textContent(sel);
const visible = (sel) => page.isVisible(sel);
const waitMode = (mode, timeout = 9000) => page.waitForFunction((m) => window.__GENESIS__.mode === m, mode, { timeout });
const toasts = () => page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => ({ cls: t.className, text: t.textContent })));
/** NOVA's remarks wait until she has finished speaking, which takes real time (not simulated time): wait for the note. */
const waitToast = (src, timeout = 45000) => page.waitForFunction((s) => [...document.querySelectorAll('#toasts .toast.nova.irritated')].some((t) => new RegExp(s).test(t.textContent)), src, { timeout }).then(() => true, () => false);
const irritation = () => page.evaluate(() => window.__GENESIS__.state.narrative.choices['nova.irritation'] ?? 0);

async function interact(id) {
  const found = await page.evaluate((id) => {
    const g = window.__GENESIS__;
    const realTick = g.tick;
    g.tick = () => {};
    const it = g.room.interactables.find((i) => i.id === id);
    if (!it) return { ok: false, why: 'no such interactable' };
    const free = (x, z) =>
      Math.abs(x) < g.room.data.size.w / 2 - 0.4 && Math.abs(z) < g.room.data.size.d / 2 - 0.4 &&
      !g.room.colliders.some((c) => c.enabled && !['floor', 'ceiling'].includes(c.id) && x > c.box.min.x && x < c.box.max.x && z > c.box.min.z && z < c.box.max.z && c.box.min.y < 0.5 && c.box.max.y > 0.5);
    for (const f of [0.35, 0.5, 0.65, 0.8, 0.95]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = it.x + Math.cos(a) * it.radius * f;
        const z = it.z + Math.sin(a) * it.radius * f;
        if (!free(x, z)) continue;
        g.player.teleport(x, z);
        for (let i = 0; i < 6; i++) g.step(1 / 60);
        if (g.interaction.current && g.interaction.current.id === id) {
          g.tick = realTick;
          return { ok: true };
        }
      }
    }
    g.tick = realTick;
    return { ok: false, why: `no spot where the prompt appears (mode=${g.mode}, current=${g.interaction.current && g.interaction.current.id})` };
  }, id);
  check(`can reach and target "${id}"`, found.ok, found.why ?? '');
  if (!found.ok) return '';
  await page.keyboard.press('KeyE');
  await sim(0.1);
  return text('#panel-body');
}
async function settleCutscene() {
  for (let i = 0; i < 20 && (await dbg()).mode === 'cutscene'; i++) await sim(0.5);
}
async function closePanel() {
  await page.keyboard.press('KeyE');
  await sim(0.1);
  await settleCutscene();
}
async function look(id) {
  const t = await interact(id);
  await closePanel();
  return t;
}
async function beginPuzzleFromPanel() {
  await page.waitForTimeout(300);
  try {
    await page.click('#panel-action-btn', { timeout: 5000 });
  } catch (err) {
    check('the panel action button can be clicked', false, String(err.message).split('\n')[0]);
    await page.keyboard.press('KeyF');
    await sim(0.1);
  }
  await waitMode('puzzle', 3000);
}
async function afterSolve() {
  await page.waitForFunction(() => ['playing', 'cutscene'].includes(window.__GENESIS__.mode), null, { timeout: 8000 });
}
async function solveSequence(order) {
  await page.waitForFunction(() => !document.querySelector('.sym-btn').disabled, null, { timeout: 15000 });
  for (const i of order) await page.click(`.sym-btn[data-sym="${i}"]`);
}
async function enterCode(code) {
  await page.click('#kp-clear');
  for (const ch of code) await page.click(`.kp-key[data-key="${ch}"]`);
  await page.click('#kp-enter');
}
const DOTS = {
  'pz.ch3-vent': ['0:0', '1:0', '1:1', '0:1', '0:2', '1:2', '1:3', '0:3', '0:4', '1:4', '2:4', '3:4', '3:3', '2:3', '2:2', '3:2', '3:1', '2:1', '2:0', '3:0', '4:0', '4:1', '4:2', '4:3', '4:4'],
};
async function solve(...ids) {
  for (const id of ids) {
    const d = await page.evaluate((id) => {
      const g = window.__GENESIS__;
      const p = g.puzzles.defs[id];
      return { type: p.type, trigger: p.trigger, config: p.config, done: g.puzzles.isCompleted(id) };
    }, id);
    if (d.done) continue;
    await interact(d.trigger);
    await beginPuzzleFromPanel();
    const c = d.config;
    if (d.type === 'combo') await enterCode(c.solution);
    else if (d.type === 'sequence') await solveSequence(c.sequence);
    else if (d.type === 'switches') {
      for (const [i, v] of c.solution.entries()) if (v) await page.click(`.sw[data-sw="${i}"]`);
      await page.click('#sw-confirm');
    } else if (d.type === 'cells') {
      for (const [r, row] of c.solution.entries()) for (const [k, v] of row.entries()) if (v) await page.click(`.cell[data-cell="${r}:${k}"]`);
      await page.click('#cells-confirm');
    } else if (d.type === 'dial') {
      for (const [i, v] of c.solution.entries()) for (let t = 0; t < (v - c.start[i] + c.symbols.length) % c.symbols.length; t++) await page.click(`[data-turn="${i}:1"]`);
      await page.click('#dial-engage');
    } else if (d.type === 'order') {
      if (id === 'pz.ch3-map') {
        const ui = await page.evaluate(() => ({
          text: document.querySelector('#puzzle')?.textContent ?? document.body.textContent,
          slots: [...document.querySelectorAll('.ord-slot b')].map((b) => b.textContent),
        }));
        check('maintenance map screen: water-flow wording, WATER IN \u2192 DRAIN slots, the journal note, no Chapter 1 "arrival" text',
          /order the water flows/.test(ui.text) && ui.slots[0] === 'WATER IN' && ui.slots.at(-1) === 'DRAIN' && /journal \(J\)/.test(ui.text) && /MAIN \(water in\)/.test(ui.text) && !/arrival|EARLIEST/.test(ui.text), JSON.stringify(ui.slots));
        await shot('ch3-map-puzzle');
      }
      for (const cid of c.solution) await page.click(`.ord-card[data-card="${cid}"]`);
      await page.click('#ord-submit');
    } else if (d.type === 'dots') {
      for (const k of DOTS[id]) await page.click(`.dot[data-dot="${k}"]`);
      await page.click('#dots-connect');
    }
    await afterSolve();
    await settleCutscene();
    check(`${id} (${d.type}) solved with real clicks`, await page.evaluate((id) => window.__GENESIS__.puzzles.isCompleted(id), id));
  }
}
/** Walk down the corridor with real key presses until the one-way question (or the transition) comes. */
async function walkToExit() {
  await page.evaluate(() => {
    const g = window.__GENESIS__;
    g.player.teleport(g.room.data.door.x, -g.room.data.size.d / 2 - 1.0);
    g.cameraCtl.yaw = 0;
  });
  await sim(0.2);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 16 && (await dbg()).mode === 'playing'; i++) await sim(0.5);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await page.evaluate(() => window.__GENESIS__.input.clear());
}
/** Choose at the one-way question: 0 = go on, 1 = stay. */
async function answerDoor(choice) {
  const s = await dbg();
  const title = await text('#panel-title');
  check(`${s.room}: the one-way question appears at the exit`, s.mode === 'panel' && /LEAVING/.test(title), `mode=${s.mode} title=${title}`);
  await page.click(`#panel-choices button[data-choice="${choice}"]`);
  await sim(0.3);
}
async function arrive(to, n, name) {
  for (let i = 0; i < 12 && (await dbg()).room !== to; i++) await sim(0.3);
  await sim(1.0);
  const s = await dbg();
  check(`${to}: arrived, playing, at the room's entrance`, s.room === to && s.mode === 'playing' && s.player.z > 4, `room=${s.room} mode=${s.mode}`);
  check(`${to}: the HUD says ROOM ${n}/5 \u00B7 ${name}`, (await text('#room-name')) === `ROOM ${n}/5 \u00B7 ${name}`, await text('#room-name'));
}
/** Every required inspection of the room (from its own task list), with real key presses. */
async function inspectRoom(room) {
  const ids = await page.evaluate((room) => {
    const g = window.__GENESIS__;
    const req = g.objectives.set.objectives.filter((o) => o.group === 'inspection' && o.required).map((o) => o.flag);
    return req.map((f) => g.room.interactables.find((i) => i.def.setsFlag === f)?.id ?? `?${f}`);
  }, room);
  for (const id of ids) await look(id);
  await settleCutscene();
  const s = await dbg();
  check(`${room}: every inspection done: the room door opens`, s.flags[`room.${room}.inspected`] === true && s.door === 'open', `door=${s.door}`);
}
async function puzzlesOf(room) {
  return page.evaluate((room) => Object.values(window.__GENESIS__.puzzles.defs).filter((p) => p.room === room).map((p) => p.id), room);
}
async function solveRoom(room) {
  await solve(...(await puzzlesOf(room)));
  await sim(3);
  const s = await dbg();
  check(`${room}: all three puzzles solved: the corridor exit opens`, s.flags[`room.${room}.solved`] === true && s.exitDoor === 'open', `exit=${s.exitDoor}`);
}
/** Ask NOVA one question (by its text) at the room's intercom; returns her face and the reply. */
async function ask(intercom, pattern) {
  await interact(intercom);
  const idx = await page.evaluate((src) => [...document.querySelectorAll('#panel-choices button')].findIndex((b) => new RegExp(src).test(b.textContent)), pattern.source);
  check(`the question "${pattern.source}" is offered`, idx >= 0);
  if (idx < 0) return {};
  await page.click(`#panel-choices button[data-choice="${idx}"]`);
  await sim(0.2);
  const r = await page.evaluate(() => ({ mood: window.__GENESIS__.ui.face.mood, body: document.getElementById('panel-body').textContent }));
  await closePanel();
  return r;
}
/** Take everything Subject 04 hid in this room (only there after staying). */
async function collect04() {
  const notes = await page.evaluate(() => window.__GENESIS__.room.interactables.filter((i) => /^s04-note-/.test(i.id)).map((i) => ({ id: i.id, on: i.enabled })));
  check('after staying, Subject 04\'s hiding places can be opened', notes.length >= 2 && notes.every((n) => n.on), JSON.stringify(notes));
  for (const n of notes) await look(n.id);
  return notes.length;
}

// =================================================================== boot, and a save at the start of Chapter 3
await page.goto(url);
await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
await lightLoop();
await page.click('#menu-new');
await page.waitForTimeout(300);
await page.keyboard.press('Space'); // skip the intro
for (let i = 0; i < 10 && (await dbg()).mode !== 'playing'; i++) await sim(0.5);
await page.evaluate(() => {
  // What the end of Chapter 2 leaves behind: both chapters done, Chapter 3 started, the same save going on
  const g = window.__GENESIS__;
  for (const f of ['chapter.ch1.done', 'chapter.ch2.done', 'room.ch1.r1.done', 'room.ch2.r1.done', 'room.ch2.r2.done', 'room.ch2.r3.done', 'chapter.ch3.started', 'room.ch3.r1.entered', 'room.ward.arrived']) g.state.setFlag(f, true);
  g.inventory.add('item.s04-keycard-half');
  g.journal.add('jr.ch2-scan');
  g.state.room = 'ward';
  g.state.position = null;
  g.save.flush();
});
await page.reload();
await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
await lightLoop();
check('the menu offers Continue and names the Recovery Ward', !(await page.isDisabled('#menu-continue')) && /RECOVERY WARD/.test(await text('#menu-save-info')), await text('#menu-save-info'));
await page.click('#menu-continue');
await page.waitForTimeout(300);
await sim(1);
let s = await dbg();
check('Chapter 3 loads in the Recovery Ward, playing', s.room === 'ward' && s.mode === 'playing');
check('the HUD says ROOM 1/5 \u00B7 RECOVERY WARD', (await text('#room-name')) === 'ROOM 1/5 \u00B7 RECOVERY WARD', await text('#room-name'));
check('NOVA is irritated here, not kind (and she does not punish)', await page.evaluate(() => { const g = window.__GENESIS__; return g._novaIrritated && !g._novaKind && !g._novaPunishes; }));
check('Chapter 2\'s journal and items came along', s.inventory.includes('item.s04-keycard-half') && s.journal.includes('jr.ch2-scan'));
await shot('ch3-01-ward');

// =================================================================== Room 1: the Recovery Ward
{
  const before = await page.evaluate(() => window.__GENESIS__.state.journal.length);
  const t = await look('scratch-ward');
  s = await dbg();
  check('a message scratched into the wall, readable without staying: COUNT THE BEDS', /COUNT THE BEDS/.test(t) && s.journal.includes('jr.ch3-scratch-ward') && s.journal.length === before + 1 && !s.flags['stay.ch3.r1']);
  const q1 = await ask('intercom-w', /Where is bed 04/);
  check('asked about bed 04 (Subject 04), NOVA\'s face turns cold', q1.mood === 'cold' && /no bed 04/i.test(q1.body), q1.mood);
  check('the first question about Subject 04 brings no extra remark', await page.evaluate(() => !window.__GENESIS__._novaLater && (window.__GENESIS__.state.narrative.choices['nova.asked04'] === 1)));
  await inspectRoom('ward');
  await solveRoom('ward');
  check('solving the cabinet opens it', await page.evaluate(() => window.__GENESIS__.room.partsState()['med-cabinet-door'] !== undefined));
  // Lingering once the exit is open: NOVA remarks at 30 s
  const irr0 = await irritation();
  await page.evaluate(() => { const g = window.__GENESIS__; g.player.teleport(0, 3); });
  await sim(20);
  check('no remark in the first 20 seconds after the exit opened', !(await toasts()).some((t) => /Please proceed/.test(t.text)) && !(await dbg()).flags['nova.linger.ward.0']);
  await sim(12);
  const said = await waitToast('The door is open, Subject 07\\. Please proceed\\.');
  check('after 30 seconds (once she is quiet): "The door is open, Subject 07. Please proceed." (an irritated note)', said, JSON.stringify((await toasts()).map((t) => t.text)));
  check('the remark is counted and costs nothing', (await irritation()) === irr0 + 1 && (await dbg()).lives === 5 && (await dbg()).flags['nova.linger.ward.0'] === true);
  // Stay at the one-way door: two things of Subject 04's show up
  await walkToExit();
  await answerDoor(1);
  s = await dbg();
  check('staying keeps the player in the ward, and Subject 04 noticed', s.mode === 'playing' && s.flags['stay.ch3.r1'] === true);
  const n = await collect04();
  s = await dbg();
  check('both of Subject 04\'s things are found here: the bed tag and the pill diary', n === 2 && s.inventory.includes('item.s04-bed-tag') && s.inventory.includes('item.s04-pill-diary') && s.flags['s04.ward.all'] === true);
  check('the message says they are kept for later (not "for Chapter 2")', (await toasts()).some((t) => /2 of 2 found here\. Kept for later\./.test(t.text)));
  await shot('ch3-02-ward-solved');
  await walkToExit();
  await arrive('dorm', 2, 'DORMITORY');
}

// =================================================================== a reload in the middle of the chapter
{
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  await page.click('#menu-continue');
  await page.waitForTimeout(300);
  await sim(1);
  s = await dbg();
  check('a reload in Chapter 3 comes back in the Dormitory, with the ward solved and its items', s.room === 'dorm' && s.flags['room.ward.solved'] === true && s.inventory.includes('item.s04-pill-diary') && (await text('#room-name')) === 'ROOM 2/5 \u00B7 DORMITORY');
  check('NOVA\'s irritation count survived the reload', (await irritation()) >= 1 && (await page.evaluate(() => window.__GENESIS__.state.narrative.choices['nova.asked04'])) === 1);
}

// =================================================================== Room 2: the Dormitory
{
  await look('scratch-dorm');
  check('the dormitory\'s scratched message', (await dbg()).journal.includes('jr.ch3-scratch-dorm'));
  // Staring at the glass: the figure is watched for too long (the look is forced here; the logic is the game's own)
  const irr0 = await irritation();
  const stare = await page.evaluate(() => {
    const g = window.__GENESIS__;
    g.state.setFlag('shadow.dorm.seen', true);
    g._calm = 0;
    const sh = g.room.shadow;
    const watch = sh.watch;
    sh.watch = () => true;
    g.step(1 / 60);
    sh.watch = watch;
    return [...document.querySelectorAll('#toasts .toast')].map((t) => ({ cls: t.className, text: t.textContent }));
  });
  check('staring at the glass: "Stop looking at the glass, Subject 07." (irritated, no punishment)', stare.some((t) => /Stop looking at the glass, Subject 07\./.test(t.text) && /irritated/.test(t.cls)) && (await irritation()) === irr0 + 1 && (await dbg()).lives === 5);
  await inspectRoom('dorm');
  await solveRoom('dorm');
  await walkToExit();
  await answerDoor(1);
  const n = await collect04();
  s = await dbg();
  check('three things of Subject 04\'s in the dormitory, among them a small key marked "down"', n === 3 && s.inventory.includes('item.s04-key') && s.inventory.includes('item.s04-drawing') && s.inventory.includes('item.s04-dorm-photo'));
  await shot('ch3-03-dorm');
  await walkToExit();
  await arrive('theatre', 3, 'RESET THEATRE');
}

// =================================================================== Room 3: the Reset Theatre
{
  await inspectRoom('theatre');
  const irr0 = await irritation();
  const q = await ask('theatre-nova', /Was Subject 04 reset/);
  check('asked about Subject 04 again: an angry face', q.mood === 'angry', q.mood);
  const said = await waitToast('You have asked about Subject 04 before, Subject 07\\.');
  check('back in control, NOVA adds: "You have asked about Subject 04 before, Subject 07."', said && (await irritation()) === irr0 + 1);
  await solveRoom('theatre');
  // Going straight on: nothing of Subject 04's appears, and nothing is lost
  await walkToExit();
  await answerDoor(0);
  await arrive('control', 4, 'CYCLE CONTROL');
  check('going straight on: no "stay" recorded for the theatre', !(await dbg()).flags['stay.ch3.r3']);
}

// =================================================================== Room 4: Cycle Control
{
  const dark = await page.evaluate(() => window.__GENESIS__.room.props.get('monitor-1').material.color.getHex());
  await inspectRoom('control');
  await solveRoom('control');
  const lit = await page.evaluate(() => ({ m1: window.__GENESIS__.room.props.get('monitor-1').material.color.getHex(), m4: window.__GENESIS__.room.props.get('monitor-4').material.color.getHex() }));
  check('the feeds light up once restored, all but Subject 04\'s', dark !== 0x22d3ee && lit.m1 === 0x22d3ee && lit.m4 !== 0x22d3ee, JSON.stringify({ dark, ...lit }));
  await shot('ch3-04-control');
  await walkToExit();
  await answerDoor(0);
  await arrive('tunnels', 5, 'SERVICE TUNNELS');
}

// =================================================================== Room 5: the Service Tunnels, and the end of the chapter
{
  await look('scratch-tunnels');
  await inspectRoom('tunnels');
  await solveRoom('tunnels');
  await walkToExit();
  await answerDoor(1);
  s = await dbg();
  check('the last door is one way too: staying keeps the player in the tunnels', s.mode === 'playing' && s.flags['stay.ch3.r5'] === true);
  const n = await collect04();
  s = await dbg();
  check('three things in the tunnels: map fragment B1, the cassette, the candle', n === 3 && ['item.s04-map-b1', 'item.s04-tape', 'item.s04-candle'].every((i) => s.inventory.includes(i)));
  const box = await look('tin-box');
  s = await dbg();
  check('the small key from the dormitory opens the tin box: Subject 04\'s list', s.flags['ch3.box.open'] === true && s.journal.includes('jr.ch3-box') && /still here/.test(box));
  await shot('ch3-05-tunnels');
  await walkToExit();
  check('having stayed once, the door takes the player straight on', (await dbg()).mode !== 'panel' || !/LEAVING/.test(await text('#panel-title')));
  await page.waitForFunction(() => window.__GENESIS__.mode === 'ending', null, { timeout: 20000 }).catch(async () => {
    for (let i = 0; i < 14 && (await dbg()).mode !== 'ending'; i++) await sim(0.5);
  });
  s = await dbg();
  const end = await text('#ending');
  check('the chapter-complete screen: CHAPTER 3 COMPLETE \u2014 THE HIDDEN TRUTH', s.mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 3 COMPLETE' && (await text('#ending-title')) === 'THE HIDDEN TRUTH');
  check('it names Chapter 4 next, with no button to a chapter that is not built yet', /CHAPTER 4/.test(end) && !(await visible('#ending-next')));
  check('it counts what Subject 04 left in this chapter: 8 of 12', /Left by Subject 04 in this chapter\s*8 \/ 12/.test(end), end.match(/Left by[^\n]*/)?.[0] ?? '');
  check('chapter completion is saved', s.flags['chapter.ch3.done'] === true && s.flags['room.ch3.r5.done'] === true);
  const lingered = Object.keys(s.flags).filter((f) => /^nova\.linger\./.test(f)).length;
  check('NOVA\'s irritation is counted: each linger remark, the stare and the repeated question; no life was lost to it', (await irritation()) === lingered + 2 && lingered >= 1 && s.lives === 5, `irritation=${await irritation()} linger remarks=${lingered}`);
  await shot('ch3-06-complete');
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  check('Continue after Chapter 3 shows its completion screen again', (await dbg()).mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 3 COMPLETE');
}

check('no console or page errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `\n${failures} browser check(s) FAILED.` : '\nAll Chapter 3 browser tests passed (five rooms to the end).');
process.exit(failures ? 1 : 0);
