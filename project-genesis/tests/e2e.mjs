// End-to-end browser test (Playwright + headless Chromium) against `vite preview`: Chapter 1 (THE ARRIVAL: the Arrival
// Wing, Reception and Testing), then Chapter 2 (THE FORGOTTEN SUBJECT), all three rooms.
// Two complete playthroughs of Chapter 1 driven through the real UI (clicks and key presses): a curious one and a
// compliant one with a game over; the second goes on into Chapter 2 from the Chapter 1 complete screen to its end.
// Usage: node tests/e2e.mjs [url] [screenshotDir]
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

// ------------------------------------------------------------------ helpers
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
    // Software WebGL is very slow in headless Chromium: keep simulating every frame but draw only twice a second,
    // so real clicks and key presses are never starved by rendering.
    const g = window.__GENESIS__;
    const cp = g.closePanel.bind(g);
    window.__closeLog = [];
    g.closePanel = () => { window.__closeLog.push(new Error().stack.split('\n').slice(2, 4).join(' <- ')); cp(); };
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
const flag = async (f) => (await dbg()).flags[f] === true;

/** Stand at a free spot inside the object's range, confirm the game offers it, then press E. Returns the panel text. */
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
    return { ok: false, why: `no spot where the prompt appears (mode=${g.mode}, locked=${g.interaction.locked}, current=${g.interaction.current && g.interaction.current.id})` };
  }, id);
  check(`can reach and target "${id}"`, found.ok, found.why ?? '');
  if (!found.ok) return '';
  await page.keyboard.press('KeyE');
  await sim(0.1);
  return text('#panel-body');
}
async function closePanel() {
  await page.keyboard.press('KeyE');
  await sim(0.1);
  await settleCutscene(); // closing the panel that completed an inspection plays the door cutscene
}
/** interact + close (and wait out the door cutscene if one starts) */
async function look(id) {
  const t = await interact(id);
  await closePanel();
  return t;
}
async function settleCutscene() {
  for (let i = 0; i < 20 && (await dbg()).mode === 'cutscene'; i++) await sim(0.5);
}
async function beginPuzzleFromPanel() {
  await page.waitForTimeout(400);
  try {
    await page.click('#panel-action-btn', { timeout: 5000 });
  } catch (err) {
    const diag = await page.evaluate(() => {
      const r = document.getElementById('panel-action-btn').getBoundingClientRect();
      const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return JSON.stringify({ r: [r.x, r.y, r.width, r.height], hit: e && (e.id || e.className), panel: document.getElementById('panel').getBoundingClientRect().height });
    });
    check('the panel action button can be clicked', false, String(err.message).split('\n')[0] + ' ' + diag);
    await page.keyboard.press('KeyF');
    await sim(0.1);
  }
  await waitMode('puzzle', 3000);
}
async function afterSolve() {
  await page.waitForFunction(() => ['playing', 'cutscene'].includes(window.__GENESIS__.mode), null, { timeout: 8000 });
}

/** walk through the corridor with real key presses until the transition starts */
async function walkThroughCorridor(afterStay, beforeGo, { direct = false, passage = false } = {}) {
  const d = await page.evaluate(() => {
    const g = window.__GENESIS__;
    return { x: g.room.data.door.x, z: -g.room.data.size.d / 2 - 1.0 };
  });
  await page.evaluate(({ x, z }) => {
    const g = window.__GENESIS__;
    g.player.teleport(x, z);
    g.cameraCtl.yaw = 0; // W walks along the camera's heading: face north, like a player looking down the corridor
  }, d);
  await sim(0.2);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 16 && (await dbg()).mode === 'playing'; i++) await sim(0.5);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await page.evaluate(() => window.__GENESIS__.input.clear());
  // Between two areas of the same logical room there is no one-way door: the player simply walks on
  if (passage) {
    const p = await dbg();
    check('between two areas of the same room: no one-way warning, the player walks straight on', p.mode !== 'panel' && !/LEAVING/.test(await page.evaluate(() => document.getElementById('panel-title').textContent)) || p.mode === 'transition', `mode=${p.mode}`);
    return;
  }
  // one-way door warning: first decline (stay), then walk again and accept
  const dlg = async () => page.evaluate(() => ({ mode: window.__GENESIS__.mode, title: document.getElementById('panel-title').textContent, body: document.getElementById('panel-body').textContent, z: window.__GENESIS__.player.position.z }));
  let s = await dlg();
  if (s.mode === 'panel' && /LEAVING/.test(s.title)) {
    check('one-way warning appears before the door and says the room cannot be revisited', /one-way/i.test(s.body) && /cannot return/i.test(s.body) && /optional evidence/i.test(s.body), s.body);
    check('the warning offers two clickable choices', (await page.locator('#panel-choices button').count()) === 2);
    if (direct) {
      await page.waitForTimeout(300);
      if (beforeGo) await beforeGo();
      await page.click('#panel-choices button[data-choice="0"]');
      await sim(0.1);
      return;
    }
    const z0 = s.z;
    await page.click('#panel-choices button[data-choice="1"]');
    await sim(0.3);
    const t = await dbg();
    check('staying closes the warning, keeps the room and steps the player back from the door', t.mode === 'playing' && t.player.z > z0 + 0.5, `mode=${t.mode} z=${t.player.z} z0=${z0}`);
    if (afterStay) await afterStay();
    await page.evaluate(() => { window.__GENESIS__.cameraCtl.yaw = 0; });
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 12 && (await dbg()).mode === 'playing'; i++) await sim(0.4);
    await page.keyboard.up('KeyW');
    await page.evaluate(() => window.__GENESIS__.input.clear());
    const second = await dlg();
    check('having stayed once, the door takes the player straight through: no second question', second.mode !== 'panel', `mode=${second.mode}`);
  } else {
    check('one-way warning appeared', false, JSON.stringify(s));
  }
}
async function intoNextRoom(from, to, roomName, afterStay, beforeGo, opts) {
  await walkThroughCorridor(afterStay, beforeGo, opts);
  check(`${from}: walking through the open exit door starts a transition`, ['transition', 'playing'].includes((await dbg()).mode));
  for (let i = 0; i < 10 && (await dbg()).room !== to; i++) await sim(0.3);
  await sim(1.0);
  const s = await dbg();
  check(`${to}: arrived, playing, at the room's entrance`, s.room === to && s.mode === 'playing' && s.player.z > 4, `room=${s.room} mode=${s.mode} z=${s.player.z.toFixed(1)} x=${s.player.x.toFixed(1)} exitDoor=${s.exitDoor} door=${s.door}`);
  const label = await text('#room-name');
  check(`${to}: HUD shows the logical room and the area`, /^ROOM [1-3]\/[1-3] \u00B7 /.test(label) && label.endsWith(roomName), label);
  check(`${to}: the screen has faded back in`, Number(await page.evaluate(() => document.getElementById('fade').style.opacity)) === 0);
  const prev = await page.evaluate((f) => window.__GENESIS__.state.getFlag(f), `room.${from}.exited`);
  check(`${from}: exit recorded as a flag`, prev === true);
}

async function solveSequence(order) {
  await page.waitForFunction(() => !document.querySelector('.sym-btn').disabled, null, { timeout: 15000 });
  for (const i of order) await page.click(`.sym-btn[data-sym="${i}"]`);
}

// One valid line for each connect-the-dots board
const DOTS = {
  'pz.ch2-grid': ['0:0', '0:1', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '2:2', '1:2', '1:1', '1:0', '2:0', '2:1', '3:1', '3:0', '4:0', '4:1', '4:2', '4:3'],
};
/** Walk to each puzzle, open it from its panel and solve it with real clicks, whatever its kind. Already solved ones are skipped. */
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
    else if (d.type === 'choice') await page.click(`.choice-btn[data-opt="${c.answer}"]`);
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
      for (const id of c.solution) await page.click(`.ord-card[data-card="${id}"]`);
      await page.click('#ord-submit');
    } else if (d.type === 'dots') {
      await shot('09b-puzzle-dots');
      for (const k of DOTS[id]) await page.click(`.dot[data-dot="${k}"]`);
      await page.click('#dots-connect');
    }
    await afterSolve();
    await settleCutscene();
    check(`${id} (${d.type}) solved with real clicks`, await page.evaluate((id) => window.__GENESIS__.puzzles.isCompleted(id), id));
  }
}

/** The entry frame of the later area of a room leads back to the earlier one: the player comes out of its corridor. */
async function walkBack(to) {
  await interact('entry-back');
  for (let i = 0; i < 10 && (await dbg()).room !== to; i++) await sim(0.3);
  await sim(1.0);
  return dbg();
}
async function walkOut() {
  await page.evaluate(() => {
    const g = window.__GENESIS__;
    g.player.teleport(g.room.data.door.x, -g.room.data.size.d / 2 - 1.0);
    g.cameraCtl.yaw = 0;
  });
  await sim(0.2);
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 20 && (await dbg()).mode === 'playing'; i++) await sim(0.5);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__GENESIS__.input.clear());
}
async function waitEnding() {
  await page.waitForFunction(() => window.__GENESIS__.mode === 'ending', null, { timeout: 20000 }).catch(async () => {
    for (let i = 0; i < 14 && (await dbg()).mode !== 'ending'; i++) await sim(0.5);
  });
}
/** The state of an animated door or drawer of the room (RoomManager.operate). */
const part = (prop) => page.evaluate((p) => window.__GENESIS__.room.partsState()[p] ?? null, prop);

async function enterCode(code) {
  await page.click('#kp-clear');
  for (const ch of code) await page.click(`.kp-key[data-key="${ch}"]`);
  await page.click('#kp-enter');
}

// =================================================================== boot
await page.goto(url);
await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
check('game boots (main menu visible)', await visible('#start'));
check('menu says Phase 3', (await text('#start')).includes('Phase 3'));
check('Continue is disabled without a save', await page.isDisabled('#menu-continue'));
await shot('01-start');

// =================================================================== RUN 1: the curious subject (finds everything Chapter 1 hides)
await lightLoop();
await page.click('#menu-new');
await page.waitForTimeout(400);
let s = await dbg();
check('a new game opens with the intro, without the HUD', s.mode === 'intro' && (await visible('#intro')) && !(await visible('#hud')));
await shot('01b-intro');
// Shots wait for NOVA's voice, which does not run faster with the simulation: allow for the longest wait
const introShot = () => page.evaluate(() => window.__GENESIS__.intro?.shot.id);
const seenShots = [];
const seenCards = new Set();
const introStart = await page.evaluate(() => performance.now());
for (let i = 0; i < 240 && !['wake', undefined].includes(await introShot()); i++) {
  const id = await introShot();
  if (id && seenShots.at(-1) !== id) {
    seenShots.push(id);
    if (['evening', 'screening', 'journey'].includes(id)) {
      await sim(3);
      await shot(`01c-intro-${id}`);
    }
  }
  for (const c of ['form', 'screening', 'letter', 'pass']) if (await visible(`#intro-${c}`)) seenCards.add(c);
  await sim(1);
}
check('the intro reaches the pod in the present', (await introShot()) === 'wake');
check('the intro tells the whole story, in order', seenShots.join() === 'evening,advert,apply,screening,letter,journey,arrival,pod,sleep,gap', seenShots.join());
check('the intro shows the application, the screening, the letter and the visitor pass', seenCards.size === 4, [...seenCards].join());
check('the living room is gone once the intro leaves home', await page.evaluate(() => window.__GENESIS__.intro.home === null));
console.log(`      (intro up to the wake: ${Math.round(((await page.evaluate(() => performance.now())) - introStart) / 1000)} s of browser time)`);
for (let i = 0; i < 20 && (await dbg()).mode === 'intro'; i++) await sim(2);
s = await dbg();
check('after the intro the player has control, out of the pod', !(await visible('#intro')) && (await visible('#hud')) && s.player.x > -4 && s.player.y < 0.01, JSON.stringify(s.player));
check('the intro leaves the pod closed and the lights on', await page.evaluate(() => { const g = window.__GENESIS__; const p = g.room.props.get('pod-glass'); return p.scale.y === 1 && Math.abs(p.position.y - 1.5) < 1e-6 && g.env.powerTarget === 1 && document.getElementById('fade').style.opacity === '0' && g.model.body.rotation.x === 0; }));

{
  // Standing where the intro leaves the player, looking ahead at the glass: no punishment for that
  const r = await page.evaluate(() => {
    const g = window.__GENESIS__;
    const realTick = g.tick;
    g.tick = () => {};
    let seen = -1;
    for (let i = 0; i < 12 * 60; i++) { g.step(1 / 60); if (seen < 0 && g.state.getFlag('shadow.reception.seen')) seen = i / 60; }
    const quiet = !g.punish.active && !g.punish.waiting;
    g.tick = realTick;
    return { quiet, seen, room: g.state.room };
  });
  check('after the intro, looking ahead at the glass is not punished', r.quiet, JSON.stringify(r));
}

{
  // SPACE jumps (a real key press), and the player lands again
  await page.keyboard.press('Space');
  let top = 0;
  for (let i = 0; i < 8; i++) {
    await sim(0.05);
    top = Math.max(top, await page.evaluate(() => window.__GENESIS__.player.position.y));
  }
  await sim(1);
  const after = await dbg();
  check('SPACE jumps, and the player lands again', top > 0.25 && after.player.y < 0.01 && after.mode === 'playing', `top ${top.toFixed(2)}`);
}

// --- pause and resume, also after a visit to the settings
for (const viaSettings of [false, true]) {
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__GENESIS__.pause());
  if (viaSettings) {
    await page.click('#pause-settings');
    await page.click('#set-back');
  }
  await page.click('#resume-btn');
  check(`RESUME returns to the game${viaSettings ? ' after opening the settings' : ''}`, (await dbg()).mode === 'playing' && !(await visible('#pause')) && !(await visible('#start')) && !(await visible('#settings')));
}
s = await dbg();
check('new game: playing in the Reception Room with 5 lives', s.mode === 'playing' && s.room === 'reception' && s.lives === 5);
check('Chapter 1 has no exit code any more: no code counter in the HUD', !(await page.$('#code')) && !(await page.$('#code-count')));

// --- basic movement and collision still work (facing north, along the room)
await page.evaluate(() => { window.__GENESIS__.cameraCtl.yaw = 0; });
s = await dbg();
const z0 = s.player.z;
await page.keyboard.down('KeyW');
await sim(0.7);
await page.keyboard.up('KeyW');
check('W moves the player forward', z0 - (await dbg()).player.z > 1.8);
await page.evaluate(() => window.__GENESIS__.player.teleport(0, 5.5));
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('KeyW');
await sim(3);
s = await dbg();
check('the desk stops the player', s.player.z > -5.05 && s.player.z < -4.5, `z=${s.player.z.toFixed(2)}`);
await page.keyboard.up('KeyW');
await page.keyboard.up('ShiftLeft');

// --- AREA 1: RECEPTION
{
  const t = await interact('terminal-01');
  check('reception terminal: NOVA greets Subject 07 in a panel', (await visible('#panel')) && t.includes('Welcome, Subject 07'));
  await shot('02-reception-panel');
  await closePanel();
  await look('pod-07');
  // the pod puzzle needs the desk log first? (it only needs the pod inspected) -> try it now through the UI
  const t2 = await interact('pod-07');
  check('the pod offers its memory puzzle after inspection', await visible('#panel-action-btn'), JSON.stringify(await page.evaluate(() => ({ mode: window.__GENESIS__.mode, log: window.__closeLog.slice(-3), title: document.getElementById('panel-title').textContent, lock: !!document.pointerLockElement }))));
  await beginPuzzleFromPanel();
  await shot('03-puzzle-sequence');
  // a wrong symbol first: costs exactly one life
  await page.waitForFunction(() => !document.querySelector('.sym-btn').disabled, null, { timeout: 15000 });
  await page.click('.sym-btn[data-sym="0"]');
  await sim(0.1);
  check('the first wrong symbol of the opening puzzle is forgiven (still 5 lives)', (await dbg()).lives === 5);
  check('a calm info note explains the forgiveness', (await text('#toasts')).includes('first mistake') || (await text('#pz-feedback')).includes('no life lost'));
  await page.waitForFunction(() => !document.querySelector('.sym-btn').disabled, null, { timeout: 15000 });
  await page.click('.sym-btn[data-sym="0"]');
  await sim(0.1);
  check('the second wrong answer costs exactly one life', (await dbg()).lives === 4 && (await text('#lives')).length > 0);
  await solveSequence([1, 3, 0]); // Chapter 1 is very easy: three symbols
  await afterSolve();
  s = await dbg();
  check('pod puzzle solved, with no code digit', s.flags['puzzle.pz.pod-sequence.done'] === true && (await page.evaluate(() => !('digits' in window.__GENESIS__.state))));
  await look('glass-etching');
  // The desk drawer slides open while it is looked at, and closes with the panel
  await interact('desk-drawer');
  await sim(0.8);
  const drawerOpen = await part('desk-drawer');
  check('the desk drawer slides out when it is opened', drawerOpen?.open === 1 && drawerOpen.target === 1, JSON.stringify(drawerOpen));
  await closePanel();
  await sim(0.8);
  const drawerShut = await part('desk-drawer');
  check('and slides back in when the panel closes', drawerShut?.open === 0 && drawerShut.target === 0, JSON.stringify(drawerShut));
  check('the HUD shows 3 Genesis coins at the start', (await text('#coin-count')) === '3' && (await dbg()).coins === 3);
  await look('wall-clock');
  await solve('pz.arrival-clock');
  check('nothing in the first room is punished: no glitch, no strike so far', (await page.evaluate(() => [window.__GENESIS__.punish.active, window.__GENESIS__.punish.waiting])).every((x) => !x));
  const ch1 = await page.evaluate(() => { const g = window.__GENESIS__; return { shadow: g.room.shadow, whispers: g.room.data.whispers ?? null, stash: g.room.interactables.filter((i) => /^s04-note|bench-chip/.test(i.id)).length, signs: g.room.signs.map((x) => x.text) }; });
  check('Chapter 1: no figure in the glass, no whispers, nothing hidden by Subject 04', ch1.shadow === null && ch1.whispers === null && ch1.stash === 0, JSON.stringify(ch1));
  check('the door of the Reception carries its sign: DOOR 01 \u00B7 TESTING ROOM', ch1.signs.includes('DOOR 01 \u00B7 TESTING ROOM'), ch1.signs.join(' | '));
  s = await dbg();
  check('inspection complete: room.reception.inspected', s.flags['room.reception.inspected'] === true);
  await sim(0.2);
  check('a door cutscene started or has completed', s.cutscene === true || s.door !== 'locked' || (await dbg()).mode === 'cutscene');
  await settleCutscene();
  s = await dbg();
  check('Door 01 is open and the player can move again', s.door === 'open' && s.mode === 'playing');
  check('clearing the room alone does not pay yet: still 3', (await text('#coin-count')) === '3');
  check('all three reception puzzles are done: room solved, exit door opening', s.flags['room.reception.solved'] === true);
  await sim(3);
  check('the corridor exit door is open', (await dbg()).exitDoor === 'open');
  await shot('04-reception-solved');
  await intoNextRoom('reception', 'testing', 'TESTING ROOM', null, null, { passage: true });
  check('moving on from the cleared Reception earned exactly 1 coin: 4', (await text('#coin-count')) === '4' && (await dbg()).coins === 4);
  check('Reception and Testing are one room: no new checkpoint between them', await page.evaluate(() => window.__GENESIS__.save.checkpoint.room === 'reception'));
  await shot('05-testing-arrival');
}
// --- AREA 2: TESTING ROOM
{
  // A locked exit door really blocks: walk the corridor before the room is solved
  const t = await interact('testing-terminal');
  check('testing terminal opens a NOVA conversation with answer buttons', (await visible('[data-choice="0"]')) && (await visible('[data-choice="1"]')));
  check('the first talk with NOVA says nothing about a file not being relevant', !/not relevant|not part of your original assessment/.test(t), t.slice(0, 200));
  await page.keyboard.press('Digit2'); // "I do not remember arriving here" -> challenge
  await sim(0.1);
  check('keys 1-3 pick an answer (challenge recorded)', (await page.evaluate(() => window.__GENESIS__.state.narrative.choices['testing.brief'])) === 'challenge');
  check('the conversation reaches its end and shows NOVA reply', (await text('#panel-body')).includes('Gaps in your memory'));
  check('NOVA\'s face is shown beside her words', await visible('#nova-face'));
  check('the other answers are offered after the reply', (await visible('[data-choice="0"]')) && (await visible('.choices-label')));
  // Chapter 1: NOVA is kind. A challenging answer brings no alarm, no glitch and no punishment
  check('a challenging answer is not flagged as "unexpected" while NOVA is kind', !(await text('#panel-reaction')).includes('UNEXPECTED') && (await page.evaluate(() => document.getElementById('panel').dataset.reaction)) !== 'unexpected');
  // A used answer stays listed, ticked, and cannot be used again
  check('the used answer is still listed but disabled', await page.evaluate(() => { const b = document.querySelector('[data-choice="1"]'); return !!b && b.disabled && b.classList.contains('asked') && b.textContent.includes('ASKED'); }));
  await page.click('[data-choice="1"]', { force: true }).catch(() => {});
  await page.keyboard.press('Digit2');
  await sim(0.1);
  check('clicking or pressing a used answer does nothing', (await text('#panel-body')).includes('Gaps in your memory') && (await flag('asked.dlg.testing-brief.start.1')));
  await shot('06-dialogue');
  await closePanel();
  check('nothing was punished after the conversation closed', await page.evaluate(() => { const g = window.__GENESIS__; return !g.punish.active && !g.punish.waiting; }));
  check('the Testing Room shows no figure in the glass either', await page.evaluate(() => window.__GENESIS__.room.shadow === null && !window.__GENESIS__.room.data.whispers));
  // Inspected objects: marker and prompt change once looked at
  check('an object not yet looked at is "new"', await page.evaluate(() => { const g = window.__GENESIS__; return g._inspectStatus(g.room.interactables.find((i) => i.id === 'lamp-rack')) === 'new'; }));
  await interact('lamp-rack');
  await closePanel();
  await sim(0.1);
  const status = await page.evaluate(() => {
    const g = window.__GENESIS__;
    const it = (id) => g.room.interactables.find((i) => i.id === id);
    const ind = g.interaction.indicators.get('lamp-rack');
    return { lamp: g._inspectStatus(it('lamp-rack')), switch: g._inspectStatus(it('switch-panel')), ring: ind.userData.ring.visible, color: ind.material.color.getHex() };
  });
  check('a looked-at object is marked inspected: green marker with a ring', status.lamp === 'done' && status.ring && status.color === 0x34f5a1, JSON.stringify(status));
  check('the prompt says it was already inspected', (await text('#prompt-text')).includes('INSPECTED'));
  await shot('06c-inspected-marker');
  await look('tally-wall');
  await look('station-monitor');
  await look('floor-hatch');
  await interact('switch-panel');
  await closePanel();
  check('an object with its puzzle still to do is marked amber ("still to solve")', await page.evaluate(() => { const g = window.__GENESIS__; return g._inspectStatus(g.room.interactables.find((i) => i.id === 'switch-panel')) === 'open'; }) && (await text('#prompt-text')).includes('STILL TO SOLVE'));
  // switch puzzle, wrong first
  await interact('switch-panel');
  await beginPuzzleFromPanel();
  await page.click('#sw-confirm');
  await sim(0.1);
  check('wrong switch setting costs one life (4 -> 3)', (await dbg()).lives === 3);
  for (const i of [0, 2, 3]) await page.click(`.sw[data-sw="${i}"]`);
  await shot('07-puzzle-switches');
  await page.click('#sw-confirm');
  await afterSolve();
  check('switch puzzle solved', await flag('puzzle.pz.switch-grid.done'));
  await interact('maintenance-panel');
  check('the dials need the desk log: panel offers the puzzle (desk log was read)', await visible('#panel-action-btn'));
  await beginPuzzleFromPanel();
  await page.click('[data-turn="0:1"]');
  for (let i = 0; i < 2; i++) await page.click('[data-turn="1:1"]');
  await shot('08-puzzle-dials');
  await page.click('#dial-engage');
  await afterSolve();
  s = await dbg();
  check('dials solved (no Service Key any more)', s.flags['puzzle.pz.maintenance-dials.done'] === true && !s.inventory.includes('item.service-key'));
  await settleCutscene();
  check('switches and dials alone no longer solve the testing room', !(await flag('room.testing.solved')));
  {
    const p = await interact('door-panel');
    await closePanel();
    check('door unlocked but tasks left: the door panel does not say "Inspection complete"', !/Inspection complete/i.test(p) && /still open: 4/.test(p), p);
    const finished = await page.evaluate(() => { const g = window.__GENESIS__; const sn = g.objectives.snapshot(); return { done: sn.groups.flatMap((x) => x.items).filter((i) => i.done).length, shown: document.querySelectorAll('#obj-list li.done').length, all: sn.groups.flatMap((x) => x.items).length, rows: document.querySelectorAll('#obj-list li:not(.grp)').length, collapsed: !!document.querySelector('#obj-list li.done-count') }; });
    check('finished tasks stay in the list, ticked, in their place', finished.done > 0 && finished.shown === finished.done && finished.rows === finished.all && !finished.collapsed, JSON.stringify(finished));
  }
  {
    const before = Number(await text('#coin-count'));
    await interact('supply-locker');
    await sim(0.1);
    const rattle = await part('supply-locker-door');
    check('the locked supply locker rattles, and stays shut', rattle?.rattling === true && rattle.open === 0, JSON.stringify(rattle));
    await beginPuzzleFromPanel();
    check('the hint button says the hints are free here', /2 FREE/.test(await text('#pz-hint')));
    for (let i = 0; i < 2; i++) {
      await page.click('#pz-hint');
      await page.waitForTimeout(700);
    }
    check('two free hints in this room, then the button shows the price before anything is spent', /1 COIN/.test(await text('#pz-hint')) && Number(await text('#coin-count')) === before);
    await page.click('#pz-hint');
    check('the first press only asks to confirm, nothing is spent', /BUY/.test(await text('#pz-hint')) && Number(await text('#coin-count')) === before && /Press H again/.test(await text('#hint-card')));
    await page.waitForTimeout(700);
    await page.click('#pz-hint');
    await page.click('#pz-hint'); // a double click
    check('the second press buys the hint: exactly one coin less, even with a double click', Number(await text('#coin-count')) === before - 1 && /BOUGHT/.test(await text('#hint-card')), await text('#hint-card'));
    check('the extra hint guides without giving the code', !(await text('#hint-card')).includes('238'));
    await shot('07b-extra-hint');
    await page.click('#pz-close');
    await sim(0.1);
  }
  await solve('pz.days-lock');
  await sim(0.9);
  const swung = await part('supply-locker-door');
  check('once its code is right the locker door swings open on its hinge', swung?.open === 1 && swung.target === 1 && !swung.rattling, JSON.stringify(swung));
  const doorAngle = await page.evaluate(() => window.__GENESIS__.room.props.get('supply-locker-door').rotation.y);
  check('the locker door is really turned', Math.abs(doorAngle) > 1.2, String(doorAngle));
  await sim(3);
  check('and closes again by itself a moment later', (await part('supply-locker-door'))?.open === 0);
  await solve('pz.station-pattern', 'pz.memory-station', 'pz.number-series');
  s = await dbg();
  await sim(3);
  const panelDone = await interact('door-panel');
  await closePanel();
  check('all tasks done and the corridor exit open: now the door panel says "Inspection complete"', /Inspection complete/.test(panelDone) && (await flag('room.testing.exitOpen')), panelDone);
  s = await dbg();
  check('testing room: inspection and puzzles complete, door 02 open, room solved', s.flags['room.testing.inspected'] && s.flags['room.testing.solved'] && s.door === 'open', JSON.stringify({ obj: s.objectives, mode: s.mode, door: s.door, f: ['dlg.testing-brief.done', 'lamps.seen', 'switch.inspected', 'maint.inspected'].map((f) => s.flags[f]) }));
  await sim(3);
  const again = await interact('testing-terminal');
  check('NOVA notices the files read so far, kindly', again.includes('That file is not relevant to your evaluation. I recommend focusing on the task ahead.'), again.slice(0, 160));
  check('NOVA no longer says she will keep the first answer', !/first answer/i.test(again));
  await closePanel();
  // mid-chapter reload: refresh the page and Continue
  const coinsBefore = (await dbg()).coins;
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  check('after a refresh the menu offers Continue and names the room', !(await page.isDisabled('#menu-continue')) && (await text('#menu-save-info')).includes('TESTING'), await text('#menu-save-info'));
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  s = await dbg();
  check('Continue restores room, inventory, journal and lives', s.room === 'testing' && s.journal.includes('jr.visitor-log') && s.journal.includes('jr.test-brief') && s.lives === 3, JSON.stringify({ room: s.room, lives: s.lives }));
  check('Continue keeps the Genesis coins (no reset, no extra reward)', s.coins === coinsBefore && (await text('#coin-count')) === String(coinsBefore), `${s.coins} vs ${coinsBefore}`);
  check('Continue restores the opened door and the solved room', s.door === 'open' && s.flags['room.testing.solved']);
  await sim(3);
  check('the corridor exit is already open after loading', (await dbg()).exitDoor === 'open');
  // The Testing corridor is the end of Chapter 1: a plain question (Subject 04 left nothing here to stay for)
  await walkOut();
  let q = await page.evaluate(() => ({ mode: window.__GENESIS__.mode, title: document.getElementById('panel-title').textContent, body: document.getElementById('panel-body').textContent, buttons: [...document.querySelectorAll('#panel-choices button')].map((b) => b.textContent) }));
  check('the end of the Testing corridor asks plainly: leave the Arrival Wing?', q.mode === 'panel' && /LEAVE THE ARRIVAL WING\?/.test(q.title) && /cannot return/.test(q.body) && q.buttons.length === 2 && /Go through the door$/.test(q.buttons[0]) && /Not yet$/.test(q.buttons[1]) && !/Subject 04|optional evidence|keep looking/i.test(q.body + q.buttons.join()), JSON.stringify(q));
  const zAsked = (await dbg()).player.z;
  await page.click('#panel-choices button[data-choice="1"]');
  await sim(0.3);
  s = await dbg();
  check('"Not yet" steps the player back, and is no "stay": nothing appears, Subject 04 says nothing', s.mode === 'playing' && s.player.z > zAsked + 0.5 && !s.flags['stay.ch1.r1'] && !(await text('#toasts')).includes('You stayed'));
  await walkOut();
  q = await page.evaluate(() => ({ mode: window.__GENESIS__.mode, title: document.getElementById('panel-title').textContent }));
  check('walking up again asks again (it can be declined as often as the player likes)', q.mode === 'panel' && /LEAVE THE ARRIVAL WING\?/.test(q.title));
  await page.click('#panel-choices button[data-choice="0"]');
  await waitEnding();
  s = await dbg();
  check('walking out of the Arrival Wing ends Chapter 1', s.mode === 'ending' && (await visible('#ending')) && s.flags['chapter.ch1.done'] === true && s.flags['room.ch1.r1.done'] === true && s.flags['room.testing.exited'] === true);
  const et = await text('#ending');
  check('the CHAPTER 1 COMPLETE screen: THE ARRIVAL', (await text('#ending-tag')) === 'CHAPTER 1 COMPLETE' && (await text('#ending-title')) === 'THE ARRIVAL');
  check('NOVA is kind at the end of Chapter 1', et.includes('Well done, Subject 07. You did very well today.'));
  check('no endings in Chapter 1 any more', !/ENDING [AB]|UNCOVERING THE TRUTH|COMPLIANT SUBJECT/.test(et) && (await page.evaluate(() => window.__GENESIS__.state.ending)) === null);
  check('Chapter 1 hides nothing of Subject 04, so the screen does not count it', !/Left by Subject 04/.test(et));
  check('the screen offers to continue into Chapter 2', (await visible('#ending-next')) && /CONTINUE \u2014 CHAPTER 2/.test(await text('#ending-next')));
  await page.waitForTimeout(500);
  await shot('13-chapter1-complete');
  // refresh on the chapter-complete screen
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  check('Continue after Chapter 1 shows its completion screen again', (await dbg()).mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 1 COMPLETE' && (await visible('#ending-next')));
  await page.click('#ending-menu');
  check('Main Menu from the chapter-complete screen works', (await visible('#start')) && (await dbg()).mode === 'menu');
}

// =================================================================== RUN 2: the compliant subject + game over / retry
page.on('dialog', (d) => d.accept());
await page.click('#menu-new');
await page.waitForSelector('#confirm:not(.hidden)', { timeout: 2000 }).catch(() => {});
if (await visible('#confirm')) await page.click('#confirm-yes');
await page.waitForTimeout(200);
await page.keyboard.press('Space');
await sim(0.1);
check('SPACE skips the intro', (await dbg()).mode === 'playing' && !(await visible('#intro')));
await page.waitForTimeout(400);
s = await dbg();
check('run 2: new game starts a fresh Reception Room (old save replaced)', s.room === 'reception' && s.lives === 5 && s.inventory.length === 0 && (await page.evaluate(() => window.__GENESIS__.state.ending)) === null);
check('a genuinely new game resets the Genesis coins to 3', s.coins === 3 && (await text('#coin-count')) === '3');

{
  // reception, mandatory only
  await look('terminal-01');
  await look('pod-07');
  await look('desk-drawer');
  await look('wall-clock');
  await solve('pz.arrival-clock');
  await interact('pod-07');
  await beginPuzzleFromPanel();
  await solveSequence([1, 3, 0]);
  await afterSolve();
  await settleCutscene();
  await sim(3);
  // before solving everything the exit door must have blocked: now it is solved. Walk to the end.
  await intoNextRoom('reception', 'testing', 'TESTING ROOM', null, null, { passage: true });
  // testing
  await interact('testing-terminal');
  await page.click('[data-choice="0"]'); // comply
  await sim(0.1);
  await closePanel();
  await look('lamp-rack');
  await look('switch-panel');
  await look('maintenance-panel');
  await look('tally-wall');
  await look('station-monitor');
  await solve('pz.days-lock', 'pz.station-pattern', 'pz.memory-station', 'pz.number-series');
  // game over by wrong switch settings, then retry from the last autosave
  await interact('switch-panel');
  await beginPuzzleFromPanel();
  for (let i = 0; i < 5 && (await dbg()).mode === 'puzzle'; i++) {
    await page.click('#sw-confirm');
    await sim(0.1);
    await page.waitForTimeout(150);
  }
  await waitMode('gameover', 3000).catch(() => {});
  s = await dbg();
  const coinsAtGameOver = s.coins;
  check('five wrong switch settings use all lives: game over', s.mode === 'gameover' && s.lives === 0 && (await visible('#gameover')), `mode=${s.mode} lives=${s.lives}`);
  await shot('14-gameover');
  const spotAtGameOver = s.player;
  await page.click('#retry-btn');
  await page.waitForTimeout(400);
  s = await dbg();
  check('Retry resumes exactly where the last autosave was, with full lives', s.room === 'testing' && s.lives === 5 && s.mode === 'playing' && Math.hypot(s.player.x - spotAtGameOver.x, s.player.z - spotAtGameOver.z) < 0.5, JSON.stringify([s.player, spotAtGameOver]));
  check('nothing found or solved is lost by the Retry (journal, the solved puzzles)', s.journal.includes('jr.visitor-log') && s.flags['room.reception.solved'] === true && s.flags['puzzle.pz.days-lock.done'] === true && s.flags['puzzle.pz.number-series.done'] === true);
  check('Retry keeps the Genesis coins', s.coins === coinsAtGameOver && (await text('#coin-count')) === String(coinsAtGameOver));
  await interact('switch-panel');
  await beginPuzzleFromPanel();
  for (const i of [0, 2, 3]) await page.click(`.sw[data-sw="${i}"]`);
  await page.click('#sw-confirm');
  await afterSolve();
  await interact('maintenance-panel');
  await beginPuzzleFromPanel();
  await page.click('[data-turn="0:1"]');
  for (let i = 0; i < 2; i++) await page.click('[data-turn="1:1"]');
  await page.click('#dial-engage');
  await afterSolve();
  await settleCutscene();
  await sim(3);
  s = await dbg();
  check('run 2: only mandatory content done, the room is solved', s.flags['room.testing.solved'] === true && s.exitDoor === 'open', `exit=${s.exitDoor}`);
  await walkOut();
  const finalDoor = await page.evaluate(() => ({ mode: window.__GENESIS__.mode, title: document.getElementById('panel-title').textContent, body: document.getElementById('panel-body').textContent }));
  check('the end of the Testing corridor asks before the door out of the Arrival Wing', finalDoor.mode === 'panel' && /LEAVE THE ARRIVAL WING\?/.test(finalDoor.title), JSON.stringify(finalDoor));
  // a whisper is waiting while the warning is open; going straight on must drop it
  await page.evaluate(() => window.__GENESIS__._say04('Do not go yet.'));
  check('a whisper waits while the warning is open', await page.evaluate(() => !!window.__GENESIS__._pending04));
  await page.click('#panel-choices button[data-choice="0"]');
  await sim(0.1);
  check('going straight on silences Subject 04: no whisper follows through the door', await page.evaluate(() => !window.__GENESIS__._pending04 && !document.querySelector('#toasts .toast.whisper') && !(window.__GENESIS__.voice.current?.channel === 'whisper')));
  await waitEnding();
  s = await dbg();
  const at = await text('#ending');
  check('run 2 also ends on the Chapter 1 complete screen', s.mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 1 COMPLETE' && s.flags['chapter.ch1.done'] === true);
  check('no Subject 04 count on the Chapter 1 screen', !/Left by Subject 04/.test(at));
  await page.waitForTimeout(500);
  await shot('15-chapter1-complete-run2');
}

// =================================================================== CHAPTER 2: THE FORGOTTEN SUBJECT (from the end of run 2)
{
  const before = await dbg();
  check('Chapter 2: the Chapter 1 complete screen offers to continue', (await visible('#ending-next')) && /CHAPTER 2/.test(await text('#ending-next')));
  await page.click('#ending-next');
  await page.waitForTimeout(400);
  let c = await dbg();
  const label = await text('#room-name');
  check('Chapter 2 starts in the Transfer Corridor, playing, with full lives', c.mode === 'playing' && c.room === 'transfer' && c.chapter === 'ch2' && c.lives === 5 && c.player.z > 4, `room=${c.room} mode=${c.mode} lives=${c.lives}`);
  check('the HUD names the room: ROOM 1/3 \u00B7 TRANSFER CORRIDOR', label === 'ROOM 1/3 \u00B7 TRANSFER CORRIDOR', label);
  check('the chapter banner is shown', /CHAPTER 2/.test(await text('#banner')));
  check('no message from the end of Chapter 1 is left on screen', !/Kept for later|Walk out through/.test(await text('#toasts')) && /Your evaluation continues/.test(await text('#toasts')));
  check('the inventory and journal of Chapter 1 are kept', before.inventory.every((i) => c.inventory.includes(i)) && before.journal.every((j) => c.journal.includes(j)) && c.journal.includes('jr.visitor-log') && !c.inventory.some((i) => /s04/.test(i)));
  check('the chapter checkpoint is saved on arrival', c.flags['room.ch2.r1.entered'] === true && c.flags['chapter.ch2.started'] === true && (await page.evaluate(() => window.__GENESIS__.save.checkpoint?.room)) === 'transfer');
  await shot('16-ch2-transfer');
  const tSigns = await page.evaluate(() => window.__GENESIS__.room.signs.map((x) => x.text));
  check('the Transfer Corridor numbers its sealed rooms and signs the way in', ['ROOM W1 \u00B7 SEALED', 'ROOM W3 \u00B7 SEALED', 'ROOM W2 \u00B7 READY', 'ROOM W4 \u00B7 READY', 'ENTRANCE \u00B7 FROM THE ARRIVAL WING', 'GATE B \u00B7 RECORDS ARCHIVE'].every((t) => tSigns.includes(t)), tSigns.join(' | '));
  const fig = await page.evaluate(() => {
    let im = null;
    window.__GENESIS__.scene.traverse((o) => { const c = o.material?.map?.image; if (c?.width === 256 && c.height === 384) im = c; });
    const px = (x, y) => [...im.getContext('2d').getImageData(x, y, 1, 1).data];
    return { collar: px(128, 111), face: px(128, 64), chest: px(110, 160) };
  });
  check('the figure in the glass is drawn like the player: a dark head with no lit visor, a lit collar, a dark jumpsuit', fig.collar[2] > 120 && fig.collar[2] > fig.collar[0] + 50 && fig.face[2] < 60 && fig.chest[2] < 60 && fig.chest[3] > 200, JSON.stringify(fig));
  check('the entrance behind the player is a closed double door', await page.evaluate(() => ['entry-leaf-l', 'entry-leaf-r', 'entry-lintel', 'entry-lock'].every((id) => window.__GENESIS__.room.props.get(id)?.visible)));
  // A reload and Continue bring the player back into Chapter 2 (not to the Chapter 1 ending)
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  check('the menu shows the Chapter 2 save', /Chapter 2/.test(await text('#menu-save-info')), await text('#menu-save-info'));
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  c = await dbg();
  check('Continue resumes Chapter 2 in the Transfer Corridor', c.mode === 'playing' && c.room === 'transfer');

  // ---------------- Room 1: the Transfer Corridor
  const t1 = await interact('transfer-terminal');
  check('the transfer record lists Subject 04 with entries out of order and missing times', /SUBJECT 04/.test(t1) && /--:--/.test(t1) && !(await visible('#panel-action-btn')));
  await closePanel();
  await look('protocol-board');
  await look('window-left');
  const right = await interact('window-right');
  check('looking at both sides shows the prepared room (optional evidence)', /SUBJECT 08/.test(right));
  await closePanel();
  await look('maint-cabinet');
  c = await dbg();
  check('Room 1 inspection unlocks Gate B', c.flags['room.transfer.inspected'] === true && c.door !== 'locked', `door=${c.door}`);
  const lockedLog = await interact('transfer-terminal');
  check('the transfer log stays locked until its missing times are found', /missing|no time/i.test(lockedLog) && !(await visible('#panel-action-btn')), lockedLog.slice(-120));
  await closePanel();
  // the locked cabinet rattles; once its dials are right it swings open, then closes again
  await interact('maint-cabinet');
  await sim(0.1);
  const cabRattle = await part('maint-cabinet-door');
  check('the locked maintenance cabinet rattles and stays shut', cabRattle?.rattling === true && cabRattle.open === 0, JSON.stringify(cabRattle));
  await closePanel();
  await solve('pz.ch2-cabinet');
  await sim(0.9);
  const cabOpen = await part('maint-cabinet-door');
  check('solved: the cabinet door swings open', cabOpen?.open === 1 && !cabOpen.rattling, JSON.stringify(cabOpen));
  const cab = await interact('maint-cabinet');
  check('the opened cabinet holds the escort roster and a note: the destination was removed on purpose', /06:45/.test(cab) && /on purpose/.test(cab));
  await closePanel();
  await solve('pz.ch2-gate');
  const g = await interact('gate-console');
  check('the gate camera: the gate opened at 07:20 and nobody passed', /07:20/.test(g) && /Nobody passed/.test(g));
  await closePanel();
  await solve('pz.ch2-breaker');
  // A "logical" order is wrong: the times decide
  await interact('transfer-terminal');
  await beginPuzzleFromPanel();
  const livesBefore = (await dbg()).lives;
  for (const id of ['request', 'escort', 'gate', 'amended', 'cleared']) await page.click(`.ord-card[data-card="${id}"]`);
  await page.click('#ord-submit');
  await sim(0.1);
  check('a wrong transfer order costs a life', (await dbg()).lives === livesBefore - 1);
  await page.keyboard.press('Escape');
  await sim(0.2);
  await solve('pz.ch2-transfer-log');
  c = await dbg();
  check('the filed log: TR-0447, withdrawn, no destination', c.journal.includes('jr.ch2-transfer-filed'));
  // She waits until her own announcements are over (real speech time), then reacts
  const reacted = await page.waitForFunction(() => document.getElementById('toasts').textContent.includes('That was careful work, Subject 07.'), null, { timeout: 30000 }).then(() => true, () => false);
  check('NOVA reacts to the filed log kindly, in the Transfer Corridor', reacted, reacted ? '' : JSON.stringify(await page.evaluate(() => ({ later: window.__GENESIS__._novaLater, speaking: window.__GENESIS__.voice.speaking, mode: window.__GENESIS__.mode }))));
  const grate = await interact('grate-note');
  check('Subject 04\'s optional hidden clue under the grate points at drawer R', /Drawer R/.test(grate));
  await closePanel();
  await interact('intercom-t');
  const asks = await page.evaluate(() => [...document.querySelectorAll('#panel-choices button')].map((b) => b.textContent));
  check('NOVA can be asked about what was found', asks.some((t) => /Where was Subject 04 transferred/.test(t)) && asks.some((t) => /cleared the destination/.test(t)), asks.join(' | '));
  const qi = asks.findIndex((t) => /Where was Subject 04 transferred/.test(t));
  await page.click(`#panel-choices button[data-choice="${qi}"]`);
  await sim(0.1);
  const kindAnswer = await text('#panel-body');
  check('in the Transfer Corridor NOVA is kind and supportive, even about Subject 04', kindAnswer.includes('I cannot say more about it right now. I am sorry.') && kindAnswer.includes('One step at a time'), kindAnswer.slice(0, 200));
  check('no "unexpected answer" alarm for that question here', await page.evaluate(() => document.getElementById('panel').dataset.reaction !== 'unexpected'));
  check('an unwanted question gets no punishment in Chapter 2', await page.evaluate(() => !window.__GENESIS__.punish.active && !window.__GENESIS__.punish.waiting));
  await closePanel();
  await sim(2);
  c = await dbg();
  check('Room 1 solved: its corridor exit opens', c.flags['room.transfer.solved'] === true && c.exitDoor === 'open', `exit=${c.exitDoor}`);
  await intoNextRoom('transfer', 'archive', 'RECORDS ARCHIVE', async () => {
    check('staying in Room 1 reveals what Subject 04 left there', await flag('stay.ch2.r1'));
    await page.evaluate(() => window.__GENESIS__.voice.stop()); // NOVA has finished: Subject 04 may whisper now
    let told = false;
    for (let i = 0; i < 10 && !told; i++) { await sim(0.1); told = (await text('#toasts')).includes('2 things'); }
    check('Subject 04 whispers that there are two things here', told);
    // A hiding place opens like a drawer and closes again when the panel closes
    await interact('s04-note-10');
    await sim(0.8);
    const coverOpen = await part('s04-cover-10');
    await closePanel();
    await sim(0.8);
    const coverShut = await part('s04-cover-10');
    check('Subject 04\'s hiding place slides open while it is looked into, and closes after', coverOpen?.open === 1 && coverShut?.open === 0, JSON.stringify([coverOpen, coverShut]));
    await look('s04-note-14');
    const inv = (await dbg()).inventory;
    check('map piece B2 and half a keycard are found in the Transfer Corridor', inv.includes('item.s04-map-b2') && inv.includes('item.s04-keycard-half'));
    const empty = await interact('s04-note-10');
    check('opened again, the hiding place is empty', /EMPTY NOW/.test(await text('#panel-title')) && /empty/.test(empty));
    await closePanel();
    await page.evaluate(() => { const g = window.__GENESIS__; g.player.teleport(g.room.data.door.x, -g.room.data.size.d / 2 - 1.0); });
  });
  check('ROOM 2/3 in the HUD', (await text('#room-name')) === 'ROOM 2/3 \u00B7 RECORDS ARCHIVE');

  // ---------------- Room 2: the Records Archive
  await look('index-terminal');
  await look('photo-wall');
  await look('personnel-drawers');
  await look('server-racks');
  const blade = await page.evaluate(() => { const r = window.__GENESIS__.room; const b = r.props.get('s04-cover-12'); const rack = r.props.get('rack-0'); return { y: b.position.y, inRack: Math.abs(b.position.z - rack.position.z) < 0.4, lit: ['rack-0-blade-0-led', 'rack-0-blade-1-led'].every((id) => r.props.get(id)?.visible) }; });
  check('Subject 04\'s box is hidden in a dark blade of the first server rack, among lit ones', blade.y > 1 && blade.inRack && blade.lit, JSON.stringify(blade));
  c = await dbg();
  check('Room 2 inspection unlocks the archive door', c.flags['room.archive.inspected'] === true);
  await look('memo-template');
  // Subject 04's file in the old records cabinet: its drawer slides out while it is read
  const s04file = await interact('file-s04');
  await sim(0.7);
  const fileDrawer = await part('records-cabinet-drawer');
  check('Subject 04\'s file: its drawer slides out', fileDrawer?.open === 1, JSON.stringify(fileDrawer));
  check('the file says WITHDRAWN', /WITHDRAWN/i.test(s04file), s04file.slice(0, 100));
  await closePanel();
  await sim(0.7);
  check('and slides back in when it is closed', (await part('records-cabinet-drawer'))?.open === 0);
  await solve('pz.ch2-archive-search', 'pz.ch2-memo', 'pz.ch2-modified', 'pz.ch2-cycles', 'pz.ch2-tape');
  c = await dbg();
  check('the archive search used the reference from Room 1 and retrieved the cycle reports', c.journal.includes('jr.ch2-cycle-reports') && c.journal.includes('jr.ch2-tape') && c.journal.includes('jr.ch2-memo'));
  await solve('pz.ch2-restricted');
  c = await dbg();
  check('the optional restricted drawer opens with the day from the hidden note', c.journal.includes('jr.ch2-restricted'));
  await interact('archive-nova');
  const aAsks = await page.evaluate(() => [...document.querySelectorAll('#panel-choices button')].map((b) => b.textContent));
  const ai = aAsks.findIndex((t) => /photographs show three/.test(t));
  await page.click(`#panel-choices button[data-choice="${ai}"]`);
  await sim(0.1);
  check('NOVA grows defensive about the records', (await text('#panel-body')).includes('These records are incomplete. Their contents should not be interpreted without the appropriate research context.'));
  await shot('17-ch2-archive-nova');
  await closePanel();
  await sim(2);
  check('Room 2 solved', (await flag('room.archive.solved')) && (await dbg()).exitDoor === 'open');
  await intoNextRoom('archive', 'wing', 'OBSERVATION WING', null, null, { direct: true });
  check('ROOM 3/3 in the HUD', (await text('#room-name')) === 'ROOM 3/3 \u00B7 OBSERVATION WING');

  // ---------------- Room 3: the Observation Wing
  await look('wing-cells');
  await look('monitor-bank');
  await look('booth-door');
  await look('voice-console');
  c = await dbg();
  check('Room 3 inspection unlocks the wing door', c.flags['room.wing.inspected'] === true);
  const notReady = await interact('presence-terminal');
  check('the scan waits for every system of the wing', /NOT READY/.test(await text('#panel-title')) && !(await flag('ch2.presence.seen')), notReady.slice(0, 80));
  await closePanel();
  const signs = await page.evaluate(() => window.__GENESIS__.room.signs.map((x) => x.text));
  check('the cells and the booth door carry signs', ['CELL 1', 'CELL 2 \u00B7 SUBJECT 04', 'CELL 3', 'CELL 4', 'OBSERVATION BOOTH \u00B7 RESTRICTED', 'WING DOOR \u00B7 EXIT'].every((t) => signs.includes(t)), signs.join(' | '));
  const opened = await interact('hidden-compartment');
  check('the keycard half from the Transfer Corridor opens the hatch (optional evidence)', (await flag('ch2.compartment.open')) && /they started 07/.test(opened));
  await closePanel();
  check('before its code the booth door blocks the way in', await page.evaluate(() => window.__GENESIS__.room.colliders.find((c) => c.id === 'booth-door-panel').enabled));
  await solve('pz.ch2-booth');
  const boothOpen = await interact('booth-door');
  check('the opened booth invites the player inside', /Step inside/.test(boothOpen));
  await closePanel();
  // Walk into the booth with real key presses
  await page.evaluate(() => { const g = window.__GENESIS__; g.player.teleport(-5.4, 2.4); g.cameraCtl.yaw = Math.PI / 2; g.cameraCtl.pitch = 0; });
  await sim(0.2);
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 8 && (await dbg()).player.x > -8.0; i++) await sim(0.25);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__GENESIS__.input.clear());
  const inside = (await dbg()).player;
  check('the player walks through the open booth door, into the booth', inside.x < -7.2 && inside.z > 1.8 && inside.z < 5.5, JSON.stringify(inside));
  await shot('18a-ch2-booth-inside');
  const log = await interact('booth-log');
  check('inside, the log on the desk shows Subject 04 present after the official withdrawal', /Day 126: Subject 04 present/.test(log) && /withdrawn on day 112/.test(log) && (await dbg()).journal.includes('jr.ch2-booth-log'));
  await closePanel();
  // The journal keeps its scroll position when an entry low in the list is picked
  await page.keyboard.press('KeyJ');
  await sim(0.1);
  const scroll = await page.evaluate(() => { const l = document.getElementById('jr-list'); l.scrollTop = l.scrollHeight; return { top: l.scrollTop, can: l.scrollHeight > l.clientHeight }; });
  await page.locator('#jr-list .jr-item').last().click();
  const after = await page.evaluate(() => document.getElementById('jr-list').scrollTop);
  check('the journal list does not jump back to the top when an entry is picked', scroll.can && scroll.top > 0 && Math.abs(after - scroll.top) < 2, JSON.stringify({ ...scroll, after }));
  await page.keyboard.press('KeyJ');
  await sim(0.1);
  await solve('pz.ch2-voice', 'pz.ch2-grid', 'pz.ch2-feeds');
  // The life-sign scan
  await interact('presence-terminal');
  check('the scan runs', /RUNNING/.test(await text('#panel-title')));
  await sim(3);
  check('SUBJECT 04 \u2014 PRESENCE DETECTED', (await text('#panel-body')).includes('SUBJECT 04 \u2014 PRESENCE DETECTED'));
  check('for a moment the figure shows clearly in the glass', await page.evaluate(() => window.__GENESIS__.room.shadow.panes.some((p) => p.alpha > 0.3)));
  await shot('18-ch2-presence');
  await sim(3);
  check('then: NO ACTIVE SUBJECTS DETECTED', (await text('#panel-body')).includes('NO ACTIVE SUBJECTS DETECTED'));
  await sim(2);
  check('NOVA: "Your evaluation is becoming increasingly irregular, Subject 07. We will continue."', (await text('#panel-body')).includes('Your evaluation is becoming increasingly irregular, Subject 07. We will continue.') && (await text('#panel-title')) === 'NOVA');
  c = await dbg();
  check('the scan completes the wing', c.flags['ch2.presence.seen'] === true && c.journal.includes('jr.ch2-scan'));
  await closePanel();
  await sim(3);
  c = await dbg();
  check('Room 3 solved: the way out of the chapter opens', c.flags['room.wing.solved'] === true && c.exitDoor === 'open', `exit=${c.exitDoor}`);
  await walkOut();
  check('the last door of the chapter is one way too', (await dbg()).mode === 'panel' && /LEAVING THE OBSERVATION WING/.test(await text('#panel-title')));
  await page.click('#panel-choices button[data-choice="0"]');
  await page.waitForFunction(() => window.__GENESIS__.mode === 'ending', null, { timeout: 20000 }).catch(async () => {
    for (let i = 0; i < 14 && (await dbg()).mode !== 'ending'; i++) await sim(0.5);
  });
  c = await dbg();
  const end = await text('#ending');
  check('the chapter-complete screen appears', c.mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 2 COMPLETE' && (await text('#ending-title')) === 'THE FORGOTTEN SUBJECT');
  check('it leads on to Chapter 3, with a button into it (Chapter 3 is built)', /CHAPTER 3/.test(end) && (await visible('#ending-next')) && /CONTINUE \u2014 CHAPTER 3/.test(await text('#ending-next')), await text('#ending-next'));
  check('chapter completion is saved', c.flags['chapter.ch2.done'] === true && c.flags['room.ch2.r3.done'] === true);
  check('the screen counts the restricted file and what Subject 04 left in this chapter', /Restricted files opened\s*1/.test(end) && /Left by Subject 04 in this chapter\s*2 \/ 8/.test(end), end.match(/Left by[^\n]*/)?.[0] ?? '');
  await page.waitForTimeout(500);
  await shot('19-ch2-complete');
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  check('Continue after Chapter 2 shows its completion screen again', (await dbg()).mode === 'ending' && (await text('#ending-tag')) === 'CHAPTER 2 COMPLETE');
  // CONTINUE \u2014 CHAPTER 3: the same save goes on, in the Recovery Ward
  const inv0 = (await dbg()).inventory;
  await page.click('#ending-next');
  await sim(1.5);
  c = await dbg();
  check('CONTINUE leads into Chapter 3: the Recovery Ward, playing, full lives', c.room === 'ward' && c.mode === 'playing' && c.lives === 5 && c.flags['chapter.ch3.started'] === true && c.flags['room.ch3.r1.entered'] === true, `room=${c.room} mode=${c.mode}`);
  check('the HUD names Chapter 3\'s first room', (await text('#room-name')) === 'ROOM 1/5 \u00B7 RECOVERY WARD', await text('#room-name'));
  check('what Subject 04 left in Chapter 2 and the journal come along', inv0.every((i) => c.inventory.includes(i)) && c.journal.includes('jr.ch2-scan'), `items ${inv0.length} -> ${c.inventory.length}`);
  await shot('20-ch3-ward');
}

// =================================================================== corrupt save
{
  if (await visible('#ending-menu')) await page.click('#ending-menu');
  await page.evaluate(() => {
    window.__GENESIS__.save.enabled = false;
    localStorage.setItem('genesis.save', '{"version":1,"progress":{"room":"exit","flags":');
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  check('a corrupt save does not crash and is reported', (await visible('#start')) && (await page.isDisabled('#menu-continue')));
}

check('no console or page errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failures ? `\n${failures} browser check(s) FAILED.` : '\nAll browser tests passed (Chapter 1: the Arrival Wing, two runs; Chapter 2: three rooms to the end; into Chapter 3).');
process.exit(failures ? 1 : 0);
