// End-to-end browser test (Playwright + headless Chromium) against `vite preview`: THE ARRIVAL, all four rooms.
// Two complete playthroughs driven through the real UI (clicks and key presses), one per ending.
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
async function walkThroughCorridor(afterStay, beforeGo, { direct = false } = {}) {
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
  check(`${to}: HUD shows the room name`, (await text('#room-name')) === roomName);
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
  'pz.dots': ['0:0', '0:1', '1:1', '1:0', '2:0', '2:1', '2:2', '1:2', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '3:1', '3:0'],
  'pz.power-grid': ['0:0', '1:0', '2:0', '2:1', '2:2', '1:2', '1:1', '0:1', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '3:1', '3:0', '4:0', '4:1', '4:2', '4:3'],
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
    } else if (d.type === 'dots') {
      if (id === 'pz.dots') await shot('09b-puzzle-dots');
      for (const k of DOTS[id]) await page.click(`.dot[data-dot="${k}"]`);
      await page.click('#dots-connect');
    }
    await afterSolve();
    await settleCutscene();
    check(`${id} (${d.type}) solved with real clicks`, await page.evaluate((id) => window.__GENESIS__.puzzles.isCompleted(id), id));
  }
}

/** Through the open exit at the end of the chamber's corridor (after the final code). */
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
async function afterFinalCutscene() {
  await page.waitForFunction(() => window.__GENESIS__.mode !== 'puzzle', null, { timeout: 8000 }).catch(() => {}); // the keypad closes a moment after the right code
  for (let i = 0; i < 30 && (await dbg()).mode === 'cutscene'; i++) await sim(0.5);
}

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

// =================================================================== RUN 1: the truth-seeker (Ending B)
await lightLoop();
await page.click('#menu-new');
await page.waitForTimeout(400);
let s = await dbg();
check('a new game opens with the intro, without the HUD', s.mode === 'intro' && (await visible('#intro')) && !(await visible('#hud')));
await shot('01b-intro');
// Shots wait for NOVA's voice, which does not run faster with the simulation: allow for the longest wait
const introShot = () => page.evaluate(() => window.__GENESIS__.intro?.shot.id);
for (let i = 0; i < 90 && !['wake', undefined].includes(await introShot()); i++) await sim(2);
check('the intro reaches the pod in the present', (await introShot()) === 'wake');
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
check('HUD code counter shows 0/5', (await text('#code-count')) === '0/5');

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
  await solveSequence([1, 3, 0, 2, 3]);
  await afterSolve();
  s = await dbg();
  check('pod puzzle solved: digit 4 on record, 1/5 in the HUD', s.digits['pz.pod-sequence'] === 4 && (await text('#code-count')) === '1/5');
  check('the full code is never shown automatically', !(await text('#hud')).includes('46813') && s.expectedCode === null);
  await look('glass-etching');
  await look('desk-drawer');
  check('the HUD shows 3 Genesis coins at the start', (await text('#coin-count')) === '3' && (await dbg()).coins === 3);
  await look('wall-clock');
  await solve('pz.arrival-clock');
  check('nothing in the first room is punished: no glitch, no strike so far', (await page.evaluate(() => [window.__GENESIS__.punish.active, window.__GENESIS__.punish.waiting])).every((x) => !x));
  const chipVisible = await page.evaluate(() => window.__GENESIS__.room.interactables.find((i) => i.id === 'bench-chip').hidden);
  check('the chip under the bench is a hidden object', chipVisible === true);
  await look('bench-chip');
  s = await dbg();
  check('found the chip: item + digit 3', s.inventory.includes('item.chip-s06') && s.digits['pz.chip-hunt'] === 3);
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
  await intoNextRoom('reception', 'testing', 'TESTING ROOM', async () => {
    // staying a while: Subject 04's three things appear, and go into the inventory for Chapter 2
    await sim(0.3);
    check('staying makes the notes appear', await flag('stay.reception'));
    // Subject 04 waits until NOVA is silent before whispering
    const novaWasTalking = await page.evaluate(() => window.__GENESIS__.voice.speaking);
    let whispered = false;
    await sim(0.3);
    if (novaWasTalking) check('while NOVA is talking, the whisper waits (not shown, not heard)', !(await text('#toasts')).includes('You stayed') && (await page.evaluate(() => !!window.__GENESIS__._pending06)));
    await page.evaluate(() => window.__GENESIS__.voice.stop()); // NOVA has finished (speech timing in a headless browser is not reliable)
    for (let i = 0; i < 10 && !whispered; i++) { await sim(0.1); whispered = (await text('#toasts')).includes('You stayed'); }
    check('Subject 04 whispers once NOVA has finished', whispered, `NOVA was talking: ${novaWasTalking}`);
    for (const n of [1, 2, 3]) await look(`s6-note-${n}`);
    const st = await dbg();
    check('all three are collected into the inventory', ['item.s6-photo', 'item.s6-map-b1', 'item.s6-wristband'].every((i) => st.inventory.includes(i)) && st.flags['s6.reception.all'] === true);
    await page.keyboard.press('KeyI');
    await sim(0.1);
    await page.click('.slot[data-item="item.s6-photo"]');
    check('the inventory marks them as kept for Chapter 2', /chapter 2/i.test(await text('#inv-detail')));
    await shot('04b-inventory-s06');
    await page.keyboard.press('KeyI');
    await sim(0.1);
    await page.evaluate(() => window.__GENESIS__.cameraCtl.yaw = 0);
    await page.evaluate(() => { const g = window.__GENESIS__; g.player.teleport(g.room.data.door.x, -g.room.data.size.d / 2 - 1.0); });
    await sim(0.2);
  });
  check('moving on from the cleared Reception earned exactly 1 coin: 4', (await text('#coin-count')) === '4' && (await dbg()).coins === 4);
  await shot('05-testing-arrival');
}

// --- AREA 2: TESTING ROOM
{
  // A locked exit door really blocks: walk the corridor before the room is solved
  const t = await interact('testing-terminal');
  check('testing terminal opens a NOVA conversation with answer buttons', (await visible('[data-choice="0"]')) && (await visible('[data-choice="1"]')));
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
  // A free question: T puts the cursor in the box; typing (even the letter E) does not close the panel
  check('NOVA panels offer a free-question box', await visible('#nova-ask-input'));
  await page.keyboard.press('KeyT');
  await sim(0.05);
  check('T puts the cursor in the question box', await page.evaluate(() => document.activeElement?.id === 'nova-ask-input'));
  await page.keyboard.type('Where should I look next?');
  await sim(0.05);
  check('typing a question does not close the panel or move the player', (await dbg()).mode === 'panel');
  await page.keyboard.press('Enter');
  await sim(0.1);
  const freeAnswer = await text('#panel-body');
  check('NOVA answers the free question, naming the next task', (await text('#panel-asked')).includes('Where should I look next?') && /look at this next/.test(freeAnswer), freeAnswer.slice(0, 120));
  check('the conversation\'s own answers stay listed under the free answer', await visible('[data-choice="0"]'));
  await page.click('#nova-ask-input');
  await page.keyboard.type('tell me the code');
  await page.click('#nova-ask-btn');
  await sim(0.1);
  check('asking for an answer is refused kindly', /cannot give you answers/.test(await text('#panel-body')));
  await shot('06b-nova-free-question');
  await closePanel();
  check('nothing was punished after the conversation closed', await page.evaluate(() => { const g = window.__GENESIS__; return !g.punish.active && !g.punish.waiting; }));
  // NOVA notices a long look at the glass: she only worries, she does not punish
  const kindLook = await page.evaluate(() => {
    const g = window.__GENESIS__;
    g.state.setFlag('shadow.testing.seen', true);
    const realWatch = g.room.shadow.watch;
    g.room.shadow.watch = () => true;
    g._calm = 0;
    g.step(1 / 60);
    g.room.shadow.watch = realWatch;
    return { punished: !!(g.punish.active || g.punish.waiting) };
  });
  await sim(0.1);
  check('staring at the glass makes NOVA worry, not punish', !kindLook.punished && /NOVA: (Are you all right|Your eyes|Nothing in the glass)/.test(await text('#toasts')), JSON.stringify(kindLook));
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
  check('switch puzzle awards digit 6', (await dbg()).digits['pz.switch-grid'] === 6);
  await interact('maintenance-panel');
  check('the dials need the desk log: panel offers the puzzle (desk log was read)', await visible('#panel-action-btn'));
  await beginPuzzleFromPanel();
  await page.click('[data-turn="0:1"]');
  for (let i = 0; i < 2; i++) await page.click('[data-turn="1:1"]');
  await shot('08-puzzle-dials');
  await page.click('#dial-engage');
  await afterSolve();
  s = await dbg();
  check('dials award digit 8 and the Service Key', s.digits['pz.maintenance-dials'] === 8 && s.inventory.includes('item.service-key'));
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
  await solve('pz.days-lock', 'pz.station-pattern', 'pz.memory-station', 'pz.number-series');
  s = await dbg();
  await sim(3);
  const panelDone = await interact('door-panel');
  await closePanel();
  check('all tasks done and the corridor exit open: now the door panel says "Inspection complete"', /Inspection complete/.test(panelDone) && (await flag('room.testing.exitOpen')), panelDone);
  s = await dbg();
  check('testing room: inspection and puzzles complete, door 02 open, room solved', s.flags['room.testing.inspected'] && s.flags['room.testing.solved'] && s.door === 'open', JSON.stringify({ obj: s.objectives, mode: s.mode, door: s.door, f: ['dlg.testing-brief.done', 'lamps.seen', 'switch.inspected', 'maint.inspected'].map((f) => s.flags[f]) }));
  await sim(3);
  await intoNextRoom('testing', 'observation', 'OBSERVATION ROOM', null, async () => {
    // a whisper is waiting while the warning is open; going straight on must drop it
    await page.evaluate(() => window.__GENESIS__._say06('Do not go yet.'));
    check('a whisper waits while the warning is open', await page.evaluate(() => !!window.__GENESIS__._pending06));
  }, { direct: true });
  check('going straight on silences Subject 04: no whisper follows through the door', await page.evaluate(() => !window.__GENESIS__._pending06 && !document.querySelector('#toasts .toast.whisper') && !(window.__GENESIS__.voice.current?.channel === 'whisper')));
}

// --- AREA 3: OBSERVATION ROOM
{
  await look('cells');
  const recText = await interact('rec-processing');
  check('the processing recording is readable and gives the order clue', /order|first|last|then/i.test(recText), recText.slice(0, 80));
  await closePanel();
  await interact('records-console');
  const rc = (await text('#panel-body'));
  await closePanel();
  await interact('records-console');
  if (await visible('#panel-action-btn')) {
    await beginPuzzleFromPanel();
    await shot('09-puzzle-order');
    for (const id of ['s02', 's04', 's05', 's06']) await page.click(`.ord-card[data-card="${id}"]`);
    await page.click('#ord-submit');
    await sim(0.1);
    check('a wrong timeline costs a life (3 -> 2)', (await dbg()).lives === 2);
    for (const id of ['s04', 's06', 's05', 's02']) await page.click(`.ord-card[data-card="${id}"]`);
    await page.click('#ord-submit');
    await afterSolve();
  } else check('timeline puzzle offered', false, rc.slice(0, 100));
  check('timeline puzzle awards digit 1', (await dbg()).digits['pz.timeline-order'] === 1);
  await look('file-s04');
  await look('file-s06');
  await look('recorder-s03');
  await look('vent');
  await solve('pz.dots', 'pz.camera-feeds', 'pz.vitals-dials', 'pz.heartbeat', 'pz.missing-subject', 'pz.cell-release');
  const locked = await interact('archive-cabinet');
  await closePanel();
  // the service key from the dials opens it
  const cab = await interact('archive-cabinet');
  check('the Service Key opens the restricted cabinet: termination memo', cab.includes('terminated') || cab.includes('TERMINATION') || (await text('#panel-title')).includes('TERMINATION'));
  await closePanel();
  const ic = await interact('intercom');
  check('NOVA deflects after the evidence found so far (required line 1)', ic.includes('That file is not relevant to your evaluation. I recommend focusing on the task ahead.'), ic.slice(0, 120));
  check('NOVA notices the questions (required line 2)', ic.includes('You seem to be asking questions that were not part of your original assessment.'));
  check('NOVA reacts to a restricted file', ic.includes('beyond your clearance'));
  await shot('10-nova-intercom');
  await page.click('[data-choice="1"]').catch(() => {});
  await sim(0.1);
  await closePanel();
  await settleCutscene();
  s = await dbg();
  check('observation: inspection complete, door 03 open, room solved', s.flags['room.observation.inspected'] && s.flags['room.observation.solved'] && s.door === 'open');
  check('four digits so far (4,6,8,1) + chip 3 = 5 collected', Object.keys(s.digits).length === 5, JSON.stringify(s.digits));
  // mid-level reload: refresh the page and Continue
  await sim(3);
  const coinsBefore = (await dbg()).coins;
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  check('after a refresh the menu offers Continue and names the room', !(await page.isDisabled('#menu-continue')) && (await text('#menu-save-info')).includes('OBSERVATION'));
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  s = await dbg();
  check('Continue restores room, digits, inventory, journal and lives', s.room === 'observation' && Object.keys(s.digits).length === 5 && s.inventory.includes('item.chip-s06') && s.journal.includes('jr.restricted-memo') && s.lives === 2);
  check('Continue keeps the Genesis coins (no reset, no extra reward)', s.coins === coinsBefore && (await text('#coin-count')) === String(coinsBefore), `${s.coins} vs ${coinsBefore}`);
  check('Continue restores the opened door and the solved corridor', s.door === 'open' && s.flags['room.observation.solved']);
  await sim(3);
  check('the exit door is already open after loading', (await dbg()).exitDoor === 'open');
  await intoNextRoom('observation', 'exit', 'EXIT CHAMBER');
}

// --- AREA 4: EXIT CHAMBER
{
  check('on arrival the exit lock is unpowered', !(await flag('exit.powered')) && (await dbg()).inventory.includes('item.chip-s06'));
  await look('names-wall');
  await interact('chamber-terminal');
  check('final NOVA dialogue offers a way to challenge', await visible('[data-choice="1"]'));
  await page.click('[data-choice="1"]'); // real click
  await sim(0.1);
  await closePanel();
  await solve('pz.power-grid', 'pz.last-question');
  await interact('exit-lock');
  s = await dbg();
  check('using the Access Chip powers the lock', s.flags['exit.powered'] === true);
  check('the keypad is now offered', await visible('#panel-action-btn'));
  await beginPuzzleFromPanel();
  await shot('11-keypad');
  check('digits are listed by source, not code order, with no full code shown', (await visible('#kp-slots')) && !(await text('#puzzle')).includes('46813'));
  await enterCode('13864');
  await sim(0.1);
  check('the digits in the wrong order are rejected and cost a life (2 -> 1)', (await dbg()).lives === 1 && !(await flag('exit.unlocked')));
  await enterCode('46813');
  await waitMode('cutscene', 5000);
  check('correct code: the final cutscene plays', true);
  await shot('12-final-cutscene');
  await afterFinalCutscene();
  s = await dbg();
  check('after the final cutscene the exit stands open and the player walks out on their own', s.mode === 'playing' && s.exitDoor === 'open' && !s.ending, `mode=${s.mode} exit=${s.exitDoor}`);
  // Looking into the glass once more, hoping to see the figure: NOVA notices, and calms the player
  await page.evaluate(() => { const g = window.__GENESIS__; g.player.teleport(4, 0); g.cameraCtl.yaw = Math.PI * 1.5; g.cameraCtl.pitch = 0; });
  for (let i = 0; i < 12 && (await dbg()).mode === 'playing'; i++) await sim(0.3);
  const calmText = await text('#panel-body');
  check('looking into the glass again: NOVA opens a calming conversation', (await dbg()).mode === 'panel' && /looking into the glass again/.test(calmText), calmText.slice(0, 120));
  check('the glass is empty now, and NOVA does not punish the look', await page.evaluate(() => { const g = window.__GENESIS__; return g.room.shadow.alpha === 0 && !g.punish.active && !g.punish.waiting; }));
  await shot('12b-nova-calm');
  await page.click('[data-choice="0"]');
  await sim(0.1);
  check('her answer is reassuring', /not alone/.test(await text('#panel-body')));
  await closePanel();
  await walkOut();
  await page.waitForFunction(() => window.__GENESIS__.mode === 'ending', null, { timeout: 20000 }).catch(async () => {
    for (let i = 0; i < 12 && (await dbg()).mode !== 'ending'; i++) await sim(0.5);
  });
  s = await dbg();
  check('the ending screen appears', s.mode === 'ending' && (await visible('#ending')));
  const et = await text('#ending');
  check('Ending B is chosen from the evidence and the challenges', s.ending === 'B' && et.includes('UNCOVERING THE TRUTH'));
  check('ending text: congratulations and NOVA remembering line', et.includes('Congratulations, Subject 07. Your performance exceeded expectations.') && et.includes('Subject 07... you were not supposed to remember.'));
  check('the ending leads to the next chapter', et.includes('CHAPTER 2'));
  await sim(0);
  await page.waitForTimeout(500);
  await shot('13-ending-B');
  // refresh on the ending screen
  await page.evaluate(() => window.__GENESIS__.save.flush());
  await page.reload();
  await page.waitForFunction(() => !!window.__GENESIS__, null, { timeout: 15000 });
  await lightLoop();
  await page.click('#menu-continue');
  await page.waitForTimeout(400);
  check('Continue after finishing shows the saved ending again', (await dbg()).mode === 'ending' && (await text('#ending-title')) === 'UNCOVERING THE TRUTH');
  await page.click('#ending-menu');
  check('Main Menu from the ending works', (await visible('#start')) && (await dbg()).mode === 'menu');
}

// =================================================================== RUN 2: the compliant subject (Ending A) + game over / retry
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
check('run 2: new game starts a fresh Reception Room (old save replaced)', s.room === 'reception' && s.lives === 5 && Object.keys(s.digits).length === 0 && s.ending === null);
check('a genuinely new game resets the Genesis coins to 3', s.coins === 3 && (await text('#coin-count')) === '3');

{
  // reception, mandatory only
  await look('terminal-01');
  await look('pod-07');
  await look('desk-drawer');
  await look('bench-chip');
  await look('wall-clock');
  await solve('pz.arrival-clock');
  await interact('pod-07');
  await beginPuzzleFromPanel();
  await solveSequence([1, 3, 0, 2, 3]);
  await afterSolve();
  await settleCutscene();
  await sim(3);
  // before solving everything the exit door must have blocked: now it is solved. Walk to the end.
  await intoNextRoom('reception', 'testing', 'TESTING ROOM');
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
  await intoNextRoom('testing', 'observation', 'OBSERVATION ROOM');
  // observation: mandatory only
  await look('cells');
  await look('rec-processing');
  await interact('records-console');
  await closePanel();
  await interact('records-console');
  await beginPuzzleFromPanel();
  for (const id of ['s04', 's06', 's05', 's02']) await page.click(`.ord-card[data-card="${id}"]`);
  await page.click('#ord-submit');
  await afterSolve();
  await look('file-s04');
  await look('vent');
  await solve('pz.dots', 'pz.camera-feeds', 'pz.vitals-dials', 'pz.heartbeat', 'pz.missing-subject', 'pz.cell-release');
  await settleCutscene();
  await sim(3);
  s = await dbg();
  check('run 2: only mandatory content done, restricted memo never read', !s.journal.includes('jr.restricted-memo') && s.flags['room.observation.solved']);
  await intoNextRoom('observation', 'exit', 'EXIT CHAMBER');
  // exit chamber: power the lock, then game over by wrong codes, then retry from the room's checkpoint
  await interact('chamber-terminal');
  await page.click('[data-choice="0"]'); // comply
  await sim(0.1);
  await closePanel();
  await look('names-wall');
  await solve('pz.power-grid', 'pz.last-question');
  await interact('exit-lock');
  await beginPuzzleFromPanel();
  for (let i = 0; i < 5; i++) {
    await enterCode('00000');
    await sim(0.1);
  }
  await waitMode('gameover', 3000).catch(() => {});
  s = await dbg();
  const coinsAtGameOver = s.coins;
  check('five wrong final codes use all lives: game over', s.mode === 'gameover' && s.lives === 0 && (await visible('#gameover')));
  await shot('14-gameover');
  await page.click('#retry-btn');
  await page.waitForTimeout(400);
  s = await dbg();
  check('Retry returns to the start of the exit chamber, not the game start', s.room === 'exit' && s.lives === 5 && s.mode === 'playing');
  check('earlier areas stay solved after Retry (digits and chip kept)', Object.keys(s.digits).length === 5 && s.inventory.includes('item.chip-s06') && s.flags['room.observation.solved'] === true);
  check('the lock must be powered again after the retry', s.flags['exit.powered'] !== true);
  check('Retry keeps the Genesis coins', s.coins === coinsAtGameOver && (await text('#coin-count')) === String(coinsAtGameOver));
  await look('names-wall');
  await solve('pz.power-grid', 'pz.last-question'); // skipped if the checkpoint kept them
  await interact('exit-lock');
  await beginPuzzleFromPanel();
  await enterCode('46813');
  await afterFinalCutscene();
  await walkOut();
  await page.waitForFunction(() => window.__GENESIS__.mode === 'ending', null, { timeout: 20000 }).catch(async () => {
    for (let i = 0; i < 14 && (await dbg()).mode !== 'ending'; i++) await sim(0.5);
  });
  check('walking straight out, without looking into the glass, NOVA says nothing more', !(await flag('nova.glass.calmed')));
  s = await dbg();
  const at = await text('#ending');
  check('Ending A: the compliant subject', s.ending === 'A' && at.includes('COMPLIANT SUBJECT'));
  check('Ending A text: congratulations, no "remember" line, next chapter', at.includes('Congratulations, Subject 07. Your performance exceeded expectations.') && !at.includes('not supposed to remember') && at.includes('CHAPTER 2'));
  await page.waitForTimeout(500);
  await shot('15-ending-A');
}

// =================================================================== corrupt save
{
  await page.click('#ending-menu');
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
console.log(failures ? `\n${failures} browser check(s) FAILED.` : '\nAll browser tests passed (Phase 3: four rooms, both endings).');
process.exit(failures ? 1 : 0);
