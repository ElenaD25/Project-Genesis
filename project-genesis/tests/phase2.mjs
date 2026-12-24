// Headless logic tests for Phase 2 (no DOM / WebGL): puzzles, lives, digits, inventory, journal, difficulty,
// hints, exit status, save system. Run with `npm test`.
import { EventBus } from '../src/core/EventBus.js';
import { GameState, MAX_LIVES, defaultProgress } from '../src/core/GameState.js';
import { SaveManager, MemoryStorage, sanitizeProgress, SAVE_KEY, CORRUPT_KEY, SETTINGS_KEY } from '../src/core/SaveManager.js';
import { LivesManager } from '../src/progression/LivesManager.js';
import { CodeCollectionManager } from '../src/progression/CodeCollectionManager.js';
import { DifficultyManager } from '../src/progression/DifficultyManager.js';
import { ObjectiveManager } from '../src/progression/ObjectiveManager.js';
import { HintManager, FREE_PER_ROOM, OFFER_SECONDS } from '../src/progression/HintManager.js';
import { CoinManager, START_COINS } from '../src/progression/CoinManager.js';
import { InventoryManager } from '../src/inventory/InventoryManager.js';
import { JournalManager } from '../src/investigation/JournalManager.js';
import { PuzzleManager } from '../src/puzzles/PuzzleManager.js';
import { PuzzleRegistry } from '../src/puzzles/PuzzleRegistry.js';
import { ExitController } from '../src/world/ExitController.js';
import { buildColliders } from '../src/world/RoomLogic.js';
import { knownIds } from '../src/core/Game.js';
import { PUZZLES } from '../src/data/puzzles.js';
import { ITEMS } from '../src/data/items.js';
import { JOURNAL } from '../src/data/journal.js';
import { LEVEL } from '../src/data/level.js';
import { ROOMS } from '../src/data/rooms.js';
import { OBJECTIVE_SETS } from '../src/data/objectives.js';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

function world({ setting = 'adaptive', storage = new MemoryStorage() } = {}) {
  const bus = new EventBus();
  const state = new GameState(bus);
  const settings = { difficulty: setting };
  const lives = new LivesManager({ bus, state });
  const codes = new CodeCollectionManager({ bus, state, puzzles: PUZZLES, level: LEVEL });
  const inventory = new InventoryManager({ bus, state, items: ITEMS });
  const journal = new JournalManager({ bus, state, entries: JOURNAL });
  const difficulty = new DifficultyManager({ bus, state, puzzles: PUZZLES, getSetting: () => settings.difficulty });
  const puzzles = new PuzzleManager({
    bus, state, defs: PUZZLES, registry: PuzzleRegistry.withDefaults(), ctx: { codes }, getProfile: () => difficulty.profile,
  });
  const objectives = new ObjectiveManager({ bus, state, set: OBJECTIVE_SETS.reception });
  const coins = new CoinManager({ bus, state });
  const time = { t: 0 };
  const hints = new HintManager({ bus, objectives, coins, state, getProfile: () => difficulty.profile, now: () => time.t });
  const colors = {};
  const exit = new ExitController({ bus, state, codes, level: LEVEL, lock: ROOMS.exit.lock });
  exit.setRoom({ data: { id: 'exit' }, setPropColor: (id, c) => (colors[id] = c), exitDoor: null });
  const save = new SaveManager({ bus, state, known: knownIds(), storage, debounceMs: 0 });
  const events = [];
  for (const e of ['puzzle:completed', 'puzzle:wrong', 'puzzle:forgiven', 'lives:changed', 'lives:depleted', 'code:digit', 'inventory:added', 'journal:added', 'difficulty:changed']) {
    bus.on(e, (p) => events.push([e, p]));
  }
  return { bus, state, lives, codes, inventory, journal, difficulty, puzzles, objectives, coins, hints, time, exit, colors, save, storage, settings, events };
}
const count = (w, name) => w.events.filter(([e]) => e === name).length;
const unlockAll = (w) =>
  ['pod.inspected', 'terminal.read', 'desk.log.read', 'lamps.seen', 'switch.inspected', 'maint.inspected', 'records.read'].forEach((f) => w.state.setFlag(f));
const SOL = {
  'pz.pod-sequence': PUZZLES['pz.pod-sequence'].config.sequence,
  'pz.timeline-order': PUZZLES['pz.timeline-order'].config.solution,
  'pz.maintenance-dials': PUZZLES['pz.maintenance-dials'].config.solution,
  'pz.switch-grid': PUZZLES['pz.switch-grid'].config.solution,
};
const FOUR = ['pz.pod-sequence', 'pz.switch-grid', 'pz.timeline-order', 'pz.maintenance-dials'];
const ALL_INTERACTABLES = Object.values(ROOMS).flatMap((r) => r.interactables);

// ---- 1. Data integrity ----
{
  const ids = new Set(Object.keys(PUZZLES));
  check('every code puzzle exists', LEVEL.codeOrder.every((id) => ids.has(id)));
  check('exit puzzle exists and is a keypad', PUZZLES[LEVEL.exitPuzzle]?.type === 'keypad');
  const interactables = new Set(ALL_INTERACTABLES.map((i) => i.id));
  check('puzzle triggers exist as interactables', Object.values(PUZZLES).filter((p) => p.trigger).every((p) => interactables.has(p.trigger)));
  check('interactable puzzle refs exist', ALL_INTERACTABLES.filter((i) => i.puzzle).every((i) => ids.has(i.puzzle)));
  check('reward items and journal entries exist',
    Object.values(PUZZLES).every((p) => (!p.reward?.item || ITEMS[p.reward.item]) && (!p.reward?.journal || JOURNAL[p.reward.journal])));
  check('interactable journal refs exist (including variants)', ALL_INTERACTABLES.every((i) => (!i.journal || JOURNAL[i.journal]) && (i.variants ?? []).every((v) => !v.journal || JOURNAL[v.journal])));
  const effectOwners = ALL_INTERACTABLES.filter((i) => i.effects || (i.variants ?? []).some((v) => v.effects)).map((i) => i.id);
  check('interactables with world effects have globally unique ids (the save keys effects by id)', new Set(effectOwners).size === effectOwners.length);
  check('guessable puzzles have 5 progressive hints', FREE_PER_ROOM === 2 && Object.values(PUZZLES).filter((p) => p.type !== 'discovery').every((p) => p.hints.length === 5));
  const digits = LEVEL.codeOrder.map((id) => PUZZLES[id].reward.digit);
  check('five digit puzzles, digits unique', digits.length === 5 && new Set(digits).size === 5, digits.join(''));
  const pip = ROOMS.exit.props.map((p) => p.id);
  check('exit lock pips and status props exist in the exit chamber', ROOMS.exit.lock.pips.length === 5 && ROOMS.exit.lock.pips.every((p) => pip.includes(p)) && pip.includes(ROOMS.exit.lock.status));
  const cols = buildColliders(ROOMS.reception);
  const exitDoor = cols.find((c) => c.id === 'exit-door');
  check('exit door has a collider that blocks the vestibule', !!exitDoor && !!cols.find((c) => c.id === 'exit-back'));
}

// ---- 2. Lives ----
{
  const w = world();
  unlockAll(w);
  check('lives start at 5', w.state.lives === 5);
  w.puzzles.submit('pz.pod-sequence', [SOL['pz.pod-sequence'][0]]);
  check('a correct prefix (partial) costs nothing', w.state.lives === 5);
  const firstWrong = w.puzzles.submit('pz.pod-sequence', [0]);
  check('the first wrong symbol of the opening puzzle is forgiven (no life lost)', firstWrong.status === 'wrong' && firstWrong.forgiven === true && w.state.lives === 5 && count(w, 'puzzle:forgiven') === 1);
  check('the forgiveness is recorded in the puzzle state (persisted)', w.state.puzzles['pz.pod-sequence'].forgiven === true && w.state.puzzles['pz.pod-sequence'].wrong === 1);
  w.puzzles.submit('pz.pod-sequence', [0]);
  check('a wrong mandatory answer costs exactly one life', w.state.lives === 4);
  w.puzzles.submit('pz.pod-sequence', [0]);
  check('the forgiveness is used only once', w.state.lives === 3 && count(w, 'puzzle:forgiven') === 1);
  w.state.lives = 4; // keep the rest of this scenario unchanged
  w.hints.requestFor(PUZZLES['pz.pod-sequence']);
  w.bus.emit('hint:show', { kind: 'puzzle', id: 'pz.pod-sequence' });
  w.state.setFlag('glass.examined');
  check('hints and exploring cost nothing', w.state.lives === 4);
  w.puzzles.submit('pz.timeline-order', ['s02', 's04', 's05', 's06']);
  w.puzzles.submit('pz.maintenance-dials', [0, 0, 0]);
  w.puzzles.submit('pz.maintenance-dials', [0, 0, 1]);
  w.puzzles.submit('pz.maintenance-dials', [0, 1, 1]);
  check('lives never go below zero and depletion fires once', w.state.lives === 0 && count(w, 'lives:depleted') === 1);
  w.lives.lose('extra');
  check('losing at zero is a no-op', w.state.lives === 0 && count(w, 'lives:depleted') === 1);
  w.lives.reset();
  check('reset restores 5 lives', w.state.lives === 5);
}

// ---- 3. Puzzle completion, rewards, digits, inventory ----
{
  const w = world();
  const lockedA = w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  check('a puzzle cannot be solved before its requirements', lockedA.status === 'locked' && !w.puzzles.isCompleted('pz.pod-sequence'));
  check('a locked puzzle costs no life', w.state.lives === 5);
  check('locked message is profile-aware (standard)', w.puzzles.check('pz.timeline-order').message.length > 10);
  unlockAll(w);
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  check('correct sequence completes puzzle and updates state', w.puzzles.isCompleted('pz.pod-sequence') && w.state.getFlag('puzzle.pz.pod-sequence.done'));
  check('correct answer awards its digit', w.state.digits['pz.pod-sequence'] === 4);
  check('reward item and journal entry granted', w.state.inventory.includes('item.memory-fragment-1') && w.state.journal.includes('jr.fragment-1'));
  w.puzzles.complete('pz.pod-sequence');
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  check('rewards are granted only once', count(w, 'code:digit') === 1 && count(w, 'inventory:added') === 1 && count(w, 'puzzle:completed') === 1);
  check('inventory refuses duplicates', w.inventory.add('item.memory-fragment-1') === false && w.state.inventory.length === 1);
  check('unknown items are ignored', w.inventory.add('item.nope') === false);
  check('journal refuses duplicates and tracks unread', w.journal.add('jr.fragment-1') === false && w.journal.unreadCount === 1);
  w.journal.markRead('jr.fragment-1');
  check('reading marks the entry read', w.journal.unreadCount === 0);
  w.journal.add('jr.glass-etching');
  w.journal.add('jr.restricted-memo');
  check('optional/restricted entries are recorded in the narrative state',
    w.state.narrative.evidence.includes('jr.glass-etching') && w.state.narrative.restricted.includes('jr.restricted-memo'));
  const before = w.state.lives;
  w.puzzles.submit('pz.timeline-order', ['s02', 's04', 's05', 's06']);
  check('wrong order puzzle answer costs a life', w.state.lives === before - 1);
  w.puzzles.submit('pz.timeline-order', SOL['pz.timeline-order']);
  check('correct order puzzle awards digit 1', w.state.digits['pz.timeline-order'] === 1);
  w.puzzles.submit('pz.maintenance-dials', SOL['pz.maintenance-dials']);
  check('dial puzzle awards digit 8 and the service key', w.state.digits['pz.maintenance-dials'] === 8 && w.state.inventory.includes('item.service-key'));
  check('puzzle stats record attempts and wrong answers', w.state.puzzles['pz.timeline-order'].wrong === 1 && w.state.puzzles['pz.timeline-order'].attempts === 2);
}

// ---- 4. Discovery puzzle + code collection + keypad ----
{
  const w = world();
  w.state.setFlag('chip.found');
  check('finding the chip completes the discovery puzzle (digit 3)', w.state.digits['pz.chip-hunt'] === 3 && w.puzzles.isCompleted('pz.chip-hunt'));
  check('code is not available until every digit is collected', w.codes.expectedCode() === null && !w.state.getFlag(LEVEL.solvedFlag));
  check('exit lock reports offline without the chip', w.exit.status() === 'offline');
  unlockAll(w);
  for (const id of FOUR) w.puzzles.submit(id, SOL[id]);
  check('all five digits set the solved flag', w.codes.count === 5 && w.state.getFlag(LEVEL.solvedFlag));
  check('code follows the level order (4 6 8 1 3)', w.codes.expectedCode() === '46813');
  check('slots are listed by source, not code order', w.codes.slots().map((s) => s.digit).join('') !== '46813');
  check('exit shows "powered" colours only after the chip is used', w.exit.status() === 'offline');
  w.state.setFlag('exit.powered');
  check('exit becomes ready after chip + all digits', w.exit.status() === 'ready');
  check('exit pips light for each digit', ROOMS.exit.lock.pips.every((id) => w.colors[id] === 0x34f5a1));
  w.state.setFlag('puzzle.pz.power-grid.done'); // the chamber's own puzzles come before the lock
  w.state.setFlag('puzzle.pz.last-question.done');
  const lives = w.state.lives;
  check('a short entry is partial and free', w.puzzles.submit('pz.exit-lock', '46').status === 'partial' && w.state.lives === lives);
  check('a wrong final code costs a life', w.puzzles.submit('pz.exit-lock', '13864').status === 'wrong' && w.state.lives === lives - 1);
  check('the wrong order of the right digits is rejected', !w.state.getFlag(LEVEL.exitFlag));
  check('the correct final code is accepted', w.puzzles.submit('pz.exit-lock', '46813').status === 'correct');
  check('accepted code unlocks the exit', w.state.getFlag(LEVEL.exitFlag) && w.exit.status() === 'open');
  check('the exit puzzle awards no digit', Object.keys(w.state.digits).length === 5);
}
{
  const w = world();
  w.state.setFlag('exit.powered');
  check('exit lock cannot be tried before all puzzles are solved', w.puzzles.submit('pz.exit-lock', '00000').status === 'locked' && w.state.lives === 5);
  check('exit lock is "powered" (waiting) with chip only', w.exit.status() === 'powered');
}

// ---- 5. Difficulty (adaptive, silent) ----
{
  const w = world();
  unlockAll(w);
  check('adaptive profile starts at standard', w.difficulty.profile === 'standard');
  w.puzzles.start('pz.pod-sequence');
  w.puzzles.submit('pz.pod-sequence', [0]);
  w.puzzles.submit('pz.pod-sequence', [0]);
  check('repeated wrong answers move the player to guided', w.difficulty.profile === 'guided');
  check('the profile change is announced to systems only (no UI message exists for it)', count(w, 'difficulty:changed') === 1);
  const e = world();
  unlockAll(e);
  for (const id of ['pz.pod-sequence', 'pz.timeline-order', 'pz.maintenance-dials']) e.puzzles.submit(id, SOL[id]);
  check('clean solves never make the puzzles harder: the adaptive profile stays standard', e.difficulty.profile === 'standard' && count(e, 'difficulty:changed') === 0);
  e.state.difficulty.profile = 'expert'; // an old save
  check('an old adaptive "expert" profile is read as standard', e.difficulty.profile === 'standard');
  const p = world({ setting: 'guided' });
  unlockAll(p);
  for (const id of ['pz.pod-sequence', 'pz.timeline-order', 'pz.maintenance-dials']) p.puzzles.submit(id, SOL[id]);
  check('a pinned player setting overrides the adaptive profile', p.difficulty.profile === 'guided');
  check('hint puzzles/discovery do not feed the profile', (() => {
    const q = world();
    q.state.setFlag('chip.found');
    return q.state.difficulty.recent.length === 0;
  })());
}

// ---- 6. Puzzle hints (free, progressive) ----
{
  const w = world();
  unlockAll(w);
  const out = [];
  w.bus.on('hint:show', (h) => out.push(h));
  const def = PUZZLES['pz.pod-sequence'];
  const press = (x, d = def) => {
    x.time.t += 1000; // presses a second apart
    return x.hints.requestFor(d);
  };
  const offers = [];
  const poor = [];
  w.bus.on('hint:offer', (o) => offers.push(o));
  w.bus.on('hint:poor', (o) => poor.push(o));
  check('a new game starts with 3 Genesis coins', START_COINS === 3 && w.state.coins === 3);
  press(w);
  press(w);
  check('the first two hints in a room are free', out.map((h) => h.stage).join('') === '12' && out.every((h) => h.kind === 'puzzle' && !h.paid) && w.state.coins === 3 && out[1].freeLeft === 0);
  press(w);
  check('the third hint is offered for 1 coin first: nothing is spent yet', out.length === 2 && offers.length === 1 && offers[0].cost === 1 && w.state.coins === 3);
  check('the hint button now asks to confirm', w.hints.nextFor(def) === 'confirm');
  press(w);
  check('the second press buys it: 3 -> 2 coins', out.length === 3 && out[2].stage === 3 && out[2].paid && w.state.coins === 2);
  const other = PUZZLES['pz.timeline-order'];
  press(w, other);
  check('the free hints belong to the room: another puzzle here gets none', out.length === 3 && offers.length === 2 && w.hints.nextFor(other) === 'confirm');
  w.time.t += 1000;
  w.hints.requestFor(other);
  w.time.t += 120;
  w.hints.requestFor(other);
  w.time.t += 120;
  w.hints.requestFor(other);
  check('a double (or triple) click buys exactly one hint', out.length === 4 && w.state.coins === 1);
  press(w);
  press(w);
  check('the last coin buys one more', out.length === 5 && w.state.coins === 0);
  press(w);
  check('with no coins a paid hint is refused, and the balance never goes below zero', poor.length === 1 && w.state.coins === 0 && out.length === 5);
  w.state.room = 'testing';
  press(w, PUZZLES['pz.switch-grid']);
  check('free hints are counted per room: the next room has its 2 free hints again', out.length === 6 && !out[5].paid && out[5].freeLeft === 1 && w.state.coinLog.hints.reception === 5 && w.state.coinLog.hints.testing === 1, JSON.stringify(w.state.coinLog));
  const one = { id: 'one', hints: ['only'] };
  press(w, one);
  press(w, one);
  check('a hint already seen is shown again for free, and does not use up a free hint', out.length === 8 && w.state.coinLog.hints.testing === 2);
  check('puzzle hints are counted for adaptation', w.state.puzzles['pz.pod-sequence'].hints === 4);
  // NOVA's own suggestion is free
  const nv = world();
  nv.hints.offerFor(def);
  check('NOVA\'s unasked suggestion does not use up the free hints', nv.hints.freeLeft === 2 && nv.state.coins === 3);
  // the offer runs out
  const t2 = world();
  const shown2 = [];
  t2.bus.on('hint:show', (h) => shown2.push(h));
  for (let i = 0; i < 3; i++) press(t2);
  t2.time.t += (OFFER_SECONDS + 1) * 1000;
  t2.hints.requestFor(def);
  check('an offer not taken within a few seconds runs out: the next press offers again, nothing bought', shown2.length === 2 && t2.state.coins === 3 && t2.hints.nextFor(def) === 'confirm');
  // the room reward
  const c = world();
  const changes = [];
  c.bus.on('coins:changed', (x) => changes.push(x));
  c.bus.emit('room:solved', { id: 'reception' });
  check('clearing a room alone does not pay yet (only moving on does)', c.state.coins === 3);
  const first = c.coins.rewardRoom('reception');
  const again = c.coins.rewardRoom('reception');
  check('moving on from a cleared room earns exactly 1 coin, once', first && !again && c.state.coins === 4 && changes.length === 1 && changes[0].reason === 'room' && changes[0].room === 'reception');
  check('spending more than the balance is refused', !c.coins.spend(5) && c.state.coins === 4);
  c.state.coins = 2;
  c.state.coinLog.hints.testing = 3;
  const back = sanitizeProgress(JSON.parse(JSON.stringify(c.state.serialize())), knownIds());
  check('the coins, the rewarded rooms and the hints per room are saved', back.coins === 2 && back.coinLog.rewarded.join() === 'reception' && back.coinLog.hints.testing === 3);
  check('a save without coins (or with a bad value) gets the starting 3', sanitizeProgress({ room: 'reception' }, knownIds()).coins === 3 && sanitizeProgress({ room: 'reception', coins: -3 }, knownIds()).coins === 3);
  check('a broken coin log is cleaned up', JSON.stringify(sanitizeProgress({ room: 'reception', coinLog: { rewarded: ['nowhere', 'testing', 4], hints: { testing: -1, reception: 2, x: 3 } } }, knownIds()).coinLog) === '{"rewarded":["testing"],"hints":{"reception":2}}');
  check('puzzle hints cost no lives', w.state.lives === 5);
  const n = world();
  const o2 = [];
  n.bus.on('hint:show', (h) => o2.push(h));
  n.hints.offerFor(def);
  n.hints.offerFor(def);
  check('NOVA offers only the first hint on its own, once', o2.length === 1 && o2[0].stage === 1 && o2[0].source === 'nova');
}

// ---- 7. Save system ----
{
  const st = new MemoryStorage();
  const w = world({ storage: st });
  w.save.captureCheckpoint(); // level start
  unlockAll(w);
  for (const id of ['pz.pod-sequence', 'pz.timeline-order']) w.puzzles.submit(id, SOL[id]);
  w.puzzles.submit('pz.maintenance-dials', [0, 0, 0]);
  w.state.effects.push('desk-drawer');
  w.state.position = { x: 1.5, z: -2.25, yaw: 0.5 };
  w.save.flush();
  const raw = st.getItem(SAVE_KEY);
  check('progress is written to storage', typeof raw === 'string' && raw.length > 50);

  const r = world({ storage: st });
  const res = r.save.load();
  check('save loads', res.ok === true);
  r.state.hydrate(res.progress);
  check('puzzles, digits, lives, items, journal survive a reload',
    r.state.digits['pz.pod-sequence'] === 4 && r.state.digits['pz.timeline-order'] === 1 && r.state.lives === 4 &&
    r.state.inventory.includes('item.memory-fragment-1') && r.state.journal.includes('jr.fragment-1') &&
    r.puzzles.isCompleted('pz.pod-sequence') && r.state.getFlag('terminal.read'));
  check('world effects and position are saved', r.state.effects.includes('desk-drawer') && r.state.position.x === 1.5 && r.state.position.yaw === 0.5);
  check('the checkpoint is saved and is the level start', res.checkpoint && res.checkpoint.lives === 5 && Object.keys(res.checkpoint.digits).length === 0);
  check('a restored puzzle cannot be farmed again', (() => { r.puzzles.complete('pz.pod-sequence'); return Object.keys(r.state.digits).length === 2; })());

  // New game clears the save but not the settings
  r.save.saveSettings({ volume: 0.2, muted: true, difficulty: 'expert' });
  r.save.clear();
  check('clear removes the save', st.getItem(SAVE_KEY) == null && !r.save.hasSave());
  const s = r.save.loadSettings();
  check('settings survive a cleared save', s.volume === 0.2 && s.muted === true && s.difficulty === 'expert');
}
{
  const mk = (raw) => {
    const st = new MemoryStorage();
    if (raw !== undefined) st.setItem(SAVE_KEY, raw);
    return { st, w: world({ storage: st }) };
  };
  let { st, w } = mk('{not json');
  let res = w.save.load();
  check('corrupt JSON is rejected without crashing', res.ok === false && res.recovered === true);
  check('the corrupt save is set aside for debugging', st.getItem(CORRUPT_KEY) === '{not json' && st.getItem(SAVE_KEY) == null);
  ({ w } = mk(JSON.stringify({ version: 999, progress: {} })));
  check('an unsupported version is rejected', w.save.load().ok === false);
  ({ w } = mk(JSON.stringify({ version: 1, progress: 'nope' })));
  check('a non-object progress is rejected', w.save.load().ok === false);
  ({ w } = mk(JSON.stringify({ version: 1, progress: { room: 'nowhere' } })));
  check('an unknown room is rejected', w.save.load().ok === false);
  ({ w } = mk());
  check('no save is reported as none', w.save.load().reason === 'none');

  const bad = sanitizeProgress(
    {
      room: 'reception', lives: 99, flags: { a: true, b: 'yes', c: false }, inventory: ['item.chip-s06', 'item.fake', 7, 'item.chip-s06'],
      usedItems: ['item.service-key'], journal: ['jr.chip', 'jr.fake'], puzzles: { 'pz.pod-sequence': { completed: true, wrong: -5, attempts: 'x' }, 'pz.fake': {} },
      digits: { 'pz.pod-sequence': 42, 'pz.fake': 1 }, difficulty: { profile: 'godmode', recent: [1, 'a', 2] }, position: { x: 'a' },
    },
    knownIds(),
  );
  check('lives are clamped to a valid value', bad.lives === MAX_LIVES);
  check('only true boolean flags survive', bad.flags.a === true && !('b' in bad.flags) && !('c' in bad.flags));
  check('unknown or duplicate items are dropped', bad.inventory.length === 1 && bad.inventory[0] === 'item.chip-s06');
  check('used items must be in the inventory', bad.usedItems.length === 0);
  check('unknown journal entries and puzzles are dropped', bad.journal.join() === 'jr.chip' && !('pz.fake' in bad.puzzles));
  check('invalid digits are dropped', !('pz.fake' in bad.digits) && !(bad.digits['pz.pod-sequence'] > 9));
  check('invalid difficulty falls back to a valid profile', ['guided', 'standard', 'expert'].includes(bad.difficulty.profile));
  check('invalid position is dropped', bad.position === null);
  check('an empty object sanitizes to defaults', JSON.stringify(sanitizeProgress({ room: 'reception' }, knownIds()).flags) === '{}');

  // A storage that always throws (quota / private mode) must never crash the game
  const evil = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  const bus = new EventBus();
  const sm = new SaveManager({ bus, state: new GameState(bus), known: knownIds(), storage: evil });
  check('a failing storage never throws (save)', sm.save() === false && !!sm.lastError);
  check('a failing storage never throws (load)', sm.load().ok === false);
  check('a failing storage never throws (settings)', sm.loadSettings().volume > 0 && sm.saveSettings({}) === false);
  const st2 = new MemoryStorage();
  st2.setItem(SETTINGS_KEY, '{"volume": 9, "muted": "x", "difficulty": "nope"}');
  const s2 = new SaveManager({ bus, state: new GameState(bus), known: knownIds(), storage: st2 }).loadSettings();
  check('bad settings fall back to safe values', s2.volume === 1 && s2.muted === false && s2.difficulty === 'adaptive');
}
{
  // Autosave is triggered by gameplay events
  const st = new MemoryStorage();
  const w = world({ storage: st });
  w.state.setFlag('terminal.read');
  await new Promise((r) => setTimeout(r, 30));
  check('autosave fires after a state change', JSON.parse(st.getItem(SAVE_KEY) ?? '{}').progress?.flags?.['terminal.read'] === true);
  const clone = JSON.parse(JSON.stringify(defaultProgress()));
  check('default progress is JSON-safe', JSON.stringify(clone) === JSON.stringify(defaultProgress()));
}

console.log(failures ? `\n${failures} Phase 2 test(s) FAILED.` : '\nAll Phase 2 logic tests passed.');
process.exit(failures ? 1 : 0);
