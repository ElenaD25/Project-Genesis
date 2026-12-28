// Headless logic tests for Phase 3 (Chapter 1 THE ARRIVAL, Chapter 2 THE FORGOTTEN SUBJECT): room data integrity, switch puzzle,
// room progress, dialogue, cabinets and drawers, save migration, and scripted playthroughs through the real managers.
import { EventBus } from '../src/core/EventBus.js';
import { GameState } from '../src/core/GameState.js';
import { SaveManager, MemoryStorage, sanitizeProgress, SAVE_KEY, SAVE_VERSION, migrate } from '../src/core/SaveManager.js';
import { LivesManager } from '../src/progression/LivesManager.js';
import { ObjectiveManager } from '../src/progression/ObjectiveManager.js';
import { RoomProgress } from '../src/progression/RoomProgress.js';
import { InventoryManager } from '../src/inventory/InventoryManager.js';
import { JournalManager } from '../src/investigation/JournalManager.js';
import { PuzzleManager } from '../src/puzzles/PuzzleManager.js';
import { PuzzleRegistry } from '../src/puzzles/PuzzleRegistry.js';
import { NovaVoice, pickVoice, TONES } from '../src/audio/NovaVoice.js';
import { Punishments, PUNISHMENTS, DURATION, MILD, HARSH, secondsOf, unsteadiness } from '../src/narrative/Punishments.js';
import { PlayerController as Walker, GRIP, ICE } from '../src/player/PlayerController.js';
import { DotsPuzzle } from '../src/puzzles/puzzles/DotsPuzzle.js';
import { GlassShadow, GlassFigures, FigureBehind, APPEARS, STAYS, FADED } from '../src/world/GlassShadow.js';
import { DialogueManager } from '../src/narrative/DialogueManager.js';
import { evaluate, narrativeCounts } from '../src/narrative/Conditions.js';
import { ExitController } from '../src/world/ExitController.js';
import { resolveContent } from '../src/world/InteractionContent.js';
import { buildColliders, corridorBounds } from '../src/world/RoomLogic.js';
import { knownIds } from '../src/core/Game.js';
import { PUZZLES, CH1_FULL, CHAPTER1_EASIER, CH2_PUZZLES } from '../src/data/puzzles.js';
import { CH2_JOURNAL } from '../src/data/chapter2/journal.js';
import { CH2_DIALOGUES } from '../src/data/chapter2/dialogue.js';
import { CH3_DIALOGUES } from '../src/data/chapter3/dialogue.js';
import { CH3_PUZZLES } from '../src/data/chapter3/puzzles.js';
import { ITEMS } from '../src/data/items.js';
import { JOURNAL, journalOfChapter } from '../src/data/journal.js';
import { LEVEL, CHAPTERS, placeOf, sameRoom, chapterOf } from '../src/data/level.js';
import { ROOMS } from '../src/data/rooms.js';
import { INTRO, INTRO_CARDS } from '../src/data/intro.js';
import { readFileSync } from 'node:fs';
import { CharacterModel } from '../src/player/CharacterModel.js';
import { Box3 } from 'three';
import { OBJECTIVE_SETS } from '../src/data/objectives.js';
import { DIALOGUES } from '../src/data/dialogue.js';
import { RoomManager } from '../src/world/RoomManager.js';
import * as THREE from 'three';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

const roomIds = Object.keys(ROOMS);
const allInter = Object.values(ROOMS).flatMap((r) => r.interactables.map((i) => ({ ...i, room: r.id })));

// ---------------------------------------------------------------- 1. data integrity
{
  check('Chapter 1: Reception and Testing, then Chapter 2\'s three rooms and Chapter 3\'s five (nothing else)', roomIds.join() === 'reception,testing,transfer,archive,wing,ward,dorm,theatre,control,tunnels');
  check('Reception leads to Testing; Testing leads out of Chapter 1', ROOMS.reception.next === 'testing' && ROOMS.testing.next === null && !!ROOMS.testing.corridor.exit);
  check('every room has an objective set with an inspection group',
    roomIds.every((id) => OBJECTIVE_SETS[id]?.id === id && OBJECTIVE_SETS[id].groups[0].completeFlag === `room.${id}.inspected`));
  for (const id of roomIds) {
    const r = ROOMS[id];
    const props = r.props.map((p) => p.id);
    check(`${id}: prop ids unique`, new Set(props).size === props.length);
    check(`${id}: interactable ids unique`, new Set(r.interactables.map((i) => i.id)).size === r.interactables.length);
    check(`${id}: spawn and every interactable are inside the room`,
      Math.abs(r.spawn.x) < r.size.w / 2 && Math.abs(r.spawn.z) < r.size.d / 2 &&
      r.interactables.every((i) => Math.abs(i.pos[0]) < r.size.w / 2 && Math.abs(i.pos[1]) < r.size.d / 2));
    check(`${id}: highlight, door panel, flag-colour and status props exist`,
      r.interactables.every((i) => (i.highlight ?? []).every((p) => props.includes(p))) &&
      props.includes(r.door.panelProp) && (r.flagColors ?? []).every((f) => props.includes(f.prop)) && props.includes(r.corridor.status));
    const effectProps = [
      ...r.interactables.flatMap((i) => [...(i.effects ?? []), ...(i.variants ?? []).flatMap((v) => v.effects ?? [])]),
      ...Object.values(PUZZLES).filter((p) => p.room === id).flatMap((p) => p.effects ?? []),
    ].filter((e) => e.id && e.type !== 'giveItem');
    check(`${id}: every world-effect target prop exists`, effectProps.every((e) => props.includes(e.id)), effectProps.filter((e) => !props.includes(e.id)).map((e) => e.id).join());
    const cb = corridorBounds(r);
    const cols = buildColliders(r);
    check(`${id}: corridor, exit door and vestibule colliders exist`, !!cb && ['door', 'exit-door', 'exit-back'].every((c) => cols.some((x) => x.id === c)));
    const solidAt = (x, z) => cols.some((c) => !['floor', 'ceiling'].includes(c.id) && c.enabled && x > c.box.min.x && x < c.box.max.x && z > c.box.min.z && z < c.box.max.z && c.box.min.y < 0.5 && c.box.max.y > 0.5);
    const reachable = (i) => {
      const rad = (i.radius ?? 2) * 0.75;
      for (let k = 0; k < 24; k++) {
        const x = i.pos[0] + Math.cos((k / 24) * Math.PI * 2) * rad;
        const z = i.pos[1] + Math.sin((k / 24) * Math.PI * 2) * rad;
        if (Math.abs(x) < r.size.w / 2 - 0.4 && Math.abs(z) < r.size.d / 2 - 0.4 && !solidAt(x, z)) return true;
      }
      return false;
    };
    check(`${id}: every interactable can be reached from a free spot inside its range`, r.interactables.every(reachable), r.interactables.filter((i) => !reachable(i)).map((i) => i.id).join());
  }
  // Cabinets and drawers that open and close: every moving part is a prop of that room, and a locked one has a lock flag
  const opens = Object.values(ROOMS).flatMap((r) => r.interactables.filter((i) => i.opens).map((i) => ({ r, i })));
  check('cabinets and drawers that open: their parts exist, each is a hinge or a slide', opens.length >= 6 && opens.every(({ r, i }) => i.opens.parts.length && i.opens.parts.every((p) => r.props.some((x) => x.id === p.prop) && ((p.hinge?.length === 2 && Math.abs(p.angle) > 1) || p.slide?.length === 3))), opens.map(({ i }) => i.id).join());
  check('a locked one opens with its puzzle, which belongs to the same object', opens.filter(({ i }) => i.opens.lockedUntil).every(({ i }) => i.opens.lockedUntil === `puzzle.${i.puzzle}.done`) && opens.filter(({ i }) => i.opens.lockedUntil).length >= 3);
  check('no cabinet or drawer slides away for good any more (they open and close)', !Object.values(PUZZLES).some((p) => (p.effects ?? []).some((e) => e.type === 'slideProp' && opens.some(({ i }) => i.opens.parts.some((x) => x.prop === e.id)))) && !opens.some(({ i }) => (i.effects ?? []).some((e) => e.type === 'slideProp')));

  check('every puzzle belongs to a room and its trigger is in that room',
    Object.values(PUZZLES).every((p) => ROOMS[p.room] && (!p.trigger || ROOMS[p.room].interactables.some((i) => i.id === p.trigger && i.puzzle === p.id))));
  check('every interactable puzzle reference points back to a puzzle in the same room',
    allInter.filter((i) => i.puzzle).every((i) => PUZZLES[i.puzzle]?.room === i.room));
  check('every dialogue reference exists', allInter.filter((i) => i.dialogue).every((i) => DIALOGUES[i.dialogue]));
  check('all items referenced exist', allInter.every((i) => !i.uses || ITEMS[i.uses.item]) && Object.values(PUZZLES).every((p) => !p.reward?.item || ITEMS[p.reward.item]));
  check('all journal entries referenced exist', Object.values(DIALOGUES).every((d) => !d.journal || JOURNAL[d.journal]));
  check('there is no exit code and no keypad: no puzzle awards a digit', Object.values(PUZZLES).every((p) => p.reward?.digit == null && p.type !== 'keypad' && !p.exit));
  check('every mandatory puzzle has 3 free hints and 2 extra ones', Object.values(PUZZLES).filter((p) => p.type !== 'discovery').every((p) => p.hints.length === 5));
  // No hint gives the answer away: no codes, no answer options, no lists of symbols, switch states or moves
  const SYM = '(triangle|square|circle|diamond)';
  const giveaway = [new RegExp(`${SYM}\\W+${SYM}\\W+${SYM}`, 'i'), /\b(on|off)\b\W+\b(on|off)\b\W+\b(on|off)\b/i, /\b(up|down|left|right)\b,\s*\b(up|down|left|right)\b,\s*\b(up|down|left|right)\b/i, /\b46813\b/];
  const leaks = [];
  for (const p of Object.values(PUZZLES)) {
    const own = [...giveaway];
    if (p.type === 'combo') own.push(new RegExp(`\\b${p.config.solution}\\b`));
    if (p.type === 'choice') own.push(new RegExp(`\\b${p.config.options[p.config.answer]}\\b`, 'i'));
    const objHints = Object.values(OBJECTIVE_SETS).flatMap((s) => s.objectives).filter((o) => o.flag === `puzzle.${p.id}.done`).flatMap((o) => o.hints ?? []);
    for (const h of [...(p.hints ?? []), ...objHints]) if (own.some((re) => re.test(h))) leaks.push(`${p.id}: ${h}`);
  }
  check('no hint gives the answer away, free or extra', leaks.length === 0, leaks.slice(0, 3).join(' | '));
  check('every required objective has 3 hints',
    Object.values(OBJECTIVE_SETS).flatMap((s) => s.objectives).filter((o) => o.required).every((o) => o.hints?.length === 3));

  // Every objective flag must be settable by something in the game.
  const settable = new Set();
  for (const i of allInter) {
    if (i.setsFlag) settable.add(i.setsFlag);
    if (i.uses) settable.add(i.uses.flag);
    for (const v of i.variants ?? []) if (v.setsFlag) settable.add(v.setsFlag);
    if (i.scan) settable.add(i.scan.flag); // the life-sign scan (Game._runScan)
  }
  for (const id of Object.keys(PUZZLES)) settable.add(`puzzle.${id}.done`);
  for (const d of Object.values(DIALOGUES)) {
    if (d.doneFlag) settable.add(d.doneFlag);
    for (const n of Object.values(d.nodes)) for (const c of n.choices ?? []) if (c.sets) settable.add(c.sets);
  }
  for (const r of roomIds) {
    settable.add(`corridor.${r}.entered`);
    settable.add(`room.${r}.exited`);
    settable.add(`room.${r}.solved`);
    if (ROOMS[r].shadow) settable.add(`shadow.${r}.seen`);
    if (ROOMS[r].props.some((p) => p.appearsWith)) settable.add(`stay.${r}`).add(`s04.${r}.all`); // set by Game: staying, and finding all three
    for (const g of OBJECTIVE_SETS[r].groups) if (g.completeFlag) settable.add(g.completeFlag);
  }
  for (const c of CHAPTERS) {
    settable.add(`chapter.${c.id}.done`);
    for (const r of c.rooms) for (const k of ['entered', 'solved', 'done']) settable.add(`room.${r.id}.${k}`).add(`stay.${r.id}`);
  }
  settable.add('s04.found'); // set by Game when the first of Subject 04's things is picked up
  for (const r of roomIds) settable.add(`room.${r}.exitOpen`); // set by Game when the corridor exit has opened
  const objFlags = Object.values(OBJECTIVE_SETS).flatMap((s) => s.objectives.map((o) => o.flag));
  const missing = objFlags.filter((f) => !settable.has(f));
  check('every objective flag can be set by gameplay', missing.length === 0, missing.join());
  const reqs = [
    ...Object.values(PUZZLES).flatMap((p) => p.requires?.flags ?? []),
    ...allInter.flatMap((i) => [...(i.variants ?? []).flatMap((v) => [...(v.requires ?? []), ...(v.excludes ?? [])])]),
    ...Object.values(OBJECTIVE_SETS).flatMap((s) => s.objectives.flatMap((o) => (o.revealedBy ? [].concat(o.revealedBy) : []))),
  ];
  const missingReq = [...new Set(reqs.filter((f) => !settable.has(f)))];
  check('every flag used as a requirement can be set by gameplay', missingReq.length === 0, missingReq.join());
  const dlgReq = Object.values(DIALOGUES).flatMap((d) => [...d.entry, ...Object.values(d.nodes).flatMap((n) => n.choices ?? [])]).flatMap((x) => x.when?.requires ?? []);
  check('dialogue conditions only use settable flags', dlgReq.every((f) => settable.has(f)));
  check('dialogue nodes all resolve', Object.values(DIALOGUES).every((d) =>
    d.entry.every((e) => d.nodes[e.node]) && Object.values(d.nodes).every((n) => (n.choices ?? []).every((c) => [].concat(c.next).every((x) => d.nodes[x])))));
  const ch1End = CHAPTERS[0].end;
  check('Chapter 1 ends on its own chapter-complete screen, leading to Chapter 2 (the endings move to Chapter 5)', ch1End.tag === 'CHAPTER 1 COMPLETE' && ch1End.lines.some((l) => l.startsWith('NOVA:')) && /CHAPTER 2/.test(ch1End.teaser) && CHAPTERS[1].start === 'transfer');
  const novaText = JSON.stringify(DIALOGUES);
  check('required NOVA lines exist in dialogue data',
    novaText.includes('That file is not relevant to your evaluation. I recommend focusing on the task ahead.') &&
    novaText.includes('You seem to be asking questions that were not part of your original assessment.'));
  check('NOVA never says she keeps the "first answer" any more', !/first answer|answered differently before|stays on record/i.test(novaText) && Object.values(DIALOGUES).every((d) => !d.changed));
  check('no "you are doing poorly" messages anywhere',
    !/doing (badly|poorly)|failing|performance is (low|poor)/i.test(JSON.stringify([DIALOGUES, OBJECTIVE_SETS, PUZZLES, CHAPTERS])));
  const opt = Object.values(JOURNAL).filter((e) => e.optional).length;
  check('optional evidence exists in both chapters (kept for the endings of Chapter 5)', journalOfChapter('ch1').filter((e) => e.optional).length >= 4 && journalOfChapter('ch2').filter((e) => e.optional).length >= 4, `${opt} optional entries`);
  check('known ids (save sanitiser) include rooms and variant effects', knownIds().rooms.size === 10 && knownIds().effects.has('maint-cabinet#v') === false && knownIds().effects.has('hidden-compartment#v'));
}

// ---------------------------------------------------------------- helpers: a world with real managers
function world(storage = new MemoryStorage()) {
  const bus = new EventBus();
  const state = new GameState(bus);
  const lives = new LivesManager({ bus, state });
  const inventory = new InventoryManager({ bus, state, items: ITEMS });
  const journal = new JournalManager({ bus, state, entries: JOURNAL });
  const puzzles = new PuzzleManager({ bus, state, defs: PUZZLES, registry: PuzzleRegistry.withDefaults(), ctx: {} });
  const progress = new RoomProgress({ bus, state, puzzles: PUZZLES, rooms: ROOMS });
  const dialog = new DialogueManager({ bus, state, dialogues: DIALOGUES, journal, stern: !!LEVEL.novaPunishes });
  const objectives = new ObjectiveManager({ bus, state, set: OBJECTIVE_SETS.reception });
  const exit = new ExitController();
  const save = new SaveManager({ bus, state, known: knownIds(), storage, debounceMs: 0 });
  const events = [];
  for (const e of ['room:solved', 'room:inspected', 'dialogue:choice', 'dialogue:ended', 'objective:completed']) bus.on(e, (p) => events.push([e, p]));
  return { bus, state, lives, inventory, journal, puzzles, progress, dialog, objectives, exit, save, storage, events };
}
const n = (w, name) => w.events.filter(([e]) => e === name).length;
const SW = PUZZLES['pz.switch-grid'].config.solution;
// One valid line for each connect-the-dots board (any line that keeps the rules is accepted)
const DOTS = {
  'pz.ch2-grid': ['0:0', '0:1', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '2:2', '1:2', '1:1', '1:0', '2:0', '2:1', '3:1', '3:0', '4:0', '4:1', '4:2', '4:3'],
};
/** The right answer to any puzzle, straight from its data (discovery puzzles are solved by their flag instead). */
const answer = (id) => {
  const p = PUZZLES[id];
  return { sequence: p.config?.sequence, order: p.config?.solution, dial: p.config?.solution, switches: p.config?.solution, cells: p.config?.solution, combo: p.config?.solution, choice: p.config?.answer, dots: DOTS[id] }[p.type];
};
const SOL = Object.fromEntries(Object.keys(PUZZLES).map((id) => [id, answer(id)]));
const solveRoom = (w, room, skip = []) => {
  for (const p of Object.values(PUZZLES).filter((x) => x.room === room && !skip.includes(x.id))) {
    if (p.type === 'discovery') w.state.setFlag(p.completesOnFlag);
    else w.puzzles.submit(p.id, SOL[p.id]);
  }
};

// ---------------------------------------------------------------- 2. switch puzzle
{
  const w = world();
  w.state.setFlag('lamps.seen');
  check('switch panel is locked until the lamp rack has been seen and the panel inspected', w.puzzles.submit('pz.switch-grid', SW).status === 'locked' && w.state.lives === 5);
  w.state.setFlag('switch.inspected');
  check('an incomplete or malformed answer is free', ['x', [1, 0], [1, 0, 1, 1, 2], null].every((a) => w.puzzles.submit('pz.switch-grid', a).status === 'partial') && w.state.lives === 5);
  check('a wrong configuration costs exactly one life', w.puzzles.submit('pz.switch-grid', [0, 0, 0, 0, 0]).status === 'wrong' && w.state.lives === 4);
  check('the right configuration is accepted', w.puzzles.submit('pz.switch-grid', SW).status === 'correct' && w.puzzles.isCompleted('pz.switch-grid'));
}

// ---------------------------------------------------------------- 3. room progress
{
  const w = world();
  // Everything the puzzles need to be seen first
  for (const p of Object.values(PUZZLES)) for (const f of p.requires?.flags ?? []) if (!f.startsWith('puzzle.')) w.state.setFlag(f);
  check('Chapter 1 puzzles: 2 in Reception, 6 in Testing', ['reception', 'testing'].map((r) => w.progress.mandatoryFor(r).length).join() === '2,6');
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  check('reception is not solved with one of two puzzles', !w.state.getFlag('room.reception.solved') && w.progress.progress('reception').done === 1);
  w.state.setFlag('glass.examined');
  check('an optional look is not a puzzle', !w.state.getFlag('room.reception.solved'));
  w.puzzles.submit('pz.arrival-clock', SOL['pz.arrival-clock']);
  check('reception is solved when both its puzzles are done', w.state.getFlag('room.reception.solved') && n(w, 'room:solved') === 1);
  w.puzzles.submit('pz.switch-grid', SOL['pz.switch-grid']);
  w.puzzles.submit('pz.maintenance-dials', SOL['pz.maintenance-dials']);
  check('testing needs more than switches and dials', !w.state.getFlag('room.testing.solved') && w.progress.progress('testing').done === 2);
  check('the dials hand over nothing (the service key went with the old Observation Wing)', !w.state.inventory.includes('item.service-key'));
  solveRoom(w, 'testing', ['pz.number-series']);
  check('five of six is not enough', !w.state.getFlag('room.testing.solved') && w.progress.progress('testing').done === 5);
  w.puzzles.submit('pz.number-series', SOL['pz.number-series']);
  check('testing is solved once all six are done: the way out of Chapter 1 opens', w.state.getFlag('room.testing.solved') && n(w, 'room:solved') === 2);
  check('the Arrival Wing (Chapter 1\'s one logical room) is made of exactly these two areas', CHAPTERS[0].rooms.length === 1 && CHAPTERS[0].rooms[0].areas.join() === 'reception,testing');
  check('no life was lost on the right answers', w.state.lives === 5);
  check('room:solved fires once per room', (w.progress.check('reception'), n(w, 'room:solved') === 2));
}

// ---------------------------------------------------------------- 4. interaction variants, cabinets and drawers
{
  const cab = ROOMS.transfer.interactables.find((i) => i.id === 'maint-cabinet');
  const locked = resolveContent(cab, () => false);
  const open = resolveContent(cab, (f) => f === 'puzzle.pz.ch2-cabinet.done');
  check('the maintenance cabinet is locked until its rings are set', locked.extras.journal === undefined && /LOCKED/.test(locked.title));
  check('the opened cabinet gives its card and a flag', open.extras.journal === 'jr.ch2-cabinet' && open.extras.setsFlag === 'ch2.cabinet.opened');
  // The moving parts, through the real RoomManager (no renderer needed)
  // Canvas textures are drawn with a stand-in 2D context: only the geometry matters here
  globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
  const rm = new RoomManager(new THREE.Scene(), new EventBus());
  rm.load('transfer');
  const door = rm.props.get('maint-cabinet-door');
  const z0 = door.position.clone();
  const step = (sec) => { for (let i = 0; i < sec * 60; i++) rm.update(1 / 60); };
  rm.operate(cab.opens, true, { locked: true });
  step(0.2);
  const shaking = rm.partsState()['maint-cabinet-door'];
  step(1);
  check('a locked cabinet only rattles: it does not open, and settles back', shaking.rattling && shaking.open === 0 && door.position.distanceTo(z0) < 1e-6 && Math.abs(door.rotation.y) < 1e-6);
  rm.operate(cab.opens, true);
  step(0.3);
  const half = rm.partsState()['maint-cabinet-door'].open;
  step(1);
  check('an unlocked cabinet door swings open on its hinge (smoothly, over a moment)', half > 0 && half < 1 && rm.partsState()['maint-cabinet-door'].open === 1 && Math.abs(Math.abs(door.rotation.y) - 1.7) < 1e-6 && door.position.x > z0.x);
  const hinge = cab.opens.parts[0].hinge;
  const r0 = Math.hypot(z0.x - hinge[0], z0.z - hinge[1]);
  check('it turns around its hinge: the door keeps its distance from the hinge', Math.abs(Math.hypot(door.position.x - hinge[0], door.position.z - hinge[1]) - r0) < 1e-6);
  check('the lock and the sticker on the door move with it', rm.partsState()['maint-cabinet-lock'].open === 1 && rm.partsState()['maint-sticker'].open === 1);
  rm.closeAll();
  step(1.2);
  check('closing swings it shut, exactly back in place', rm.partsState()['maint-cabinet-door'].open === 0 && door.position.distanceTo(z0) < 1e-6 && Math.abs(door.rotation.y) < 1e-6);
  rm.operate(cab.opens, true, { closeAfter: 1 });
  step(0.9);
  const stillOpen = rm.partsState()['maint-cabinet-door'].open;
  step(1.2);
  check('once its lock opens it swings open for a moment, then shuts by itself', stillOpen === 1 && rm.partsState()['maint-cabinet-door'].open === 0);
  rm.load('archive');
  const drawer = ROOMS.archive.interactables.find((i) => i.id === 'personnel-drawers');
  const d = rm.props.get('personnel-drawer-04');
  const d0 = d.position.clone();
  rm.operate(drawer.opens, true);
  step(0.8);
  check('a drawer slides out by its distance, without turning', Math.abs(d.position.x - d0.x - 0.42) < 1e-6 && d.rotation.y === 0);
  rm.closeAll();
  step(0.8);
  check('and slides back in', d.position.distanceTo(d0) < 1e-6);
  check('loading another room forgets the moving parts of the last one', (rm.load('wing'), Object.keys(rm.partsState()).length === 0));
  // Signs on the doors and on the cells
  check('the wing has signs: its door, the four cells (Cell 2 names Subject 04) and the booth door', ['WING DOOR \u00B7 EXIT', 'CELL 1', 'CELL 2 \u00B7 SUBJECT 04', 'CELL 3', 'CELL 4', 'OBSERVATION BOOTH \u00B7 RESTRICTED', 'ENTRANCE \u00B7 FROM THE RECORDS ARCHIVE'].every((t) => rm.signs.some((s) => s.text === t)) && rm.signs.length === 7, rm.signs.map((s) => s.text).join(' | '));
  check('every room\'s door is labelled', Object.values(ROOMS).every((r) => r.door?.label?.length === 2 && r.door.label[0]));
  check('every room the player walks into has a sign over the door they came in by', Object.values(ROOMS).filter((r) => r.props.some((x) => x.id === 'entry-frame')).every((r) => r.entry?.label?.length === 2));
  check('the entrance is a real closed door: two leaves, a lit frame and a lock panel', ['entry-leaf-l', 'entry-leaf-r', 'entry-seam', 'entry-post-l', 'entry-post-r', 'entry-lintel', 'entry-lock'].every((id) => ROOMS.transfer.props.some((x) => x.id === id)));
  check('the entrance leaves are only to look at: no new walls', ROOMS.transfer.props.filter((x) => x.id.startsWith('entry-')).every((x) => !x.collide));
  check('a door that leads back is cyan, a one-way door red', ROOMS.testing.props.find((x) => x.id === 'entry-lintel').emissive === 0x22d3ee && ROOMS.transfer.props.find((x) => x.id === 'entry-lintel').emissive === 0xff3b6b);
  const shield = ROOMS.transfer.props.find((x) => x.id === 'intercom-t');
  const lock = ROOMS.transfer.props.find((x) => x.id === 'entry-lock');
  check('the entrance lock panel does not overlap the intercom', Math.abs(lock.pos[0] - shield.pos[0]) > (lock.size[0] + shield.size[0]) / 2);
  rm.load('transfer');
  const winSigns = rm.signs.filter((s) => /^ROOM W/.test(s.text));
  check('the Transfer Corridor numbers its sealed rooms: W1, W3 on the left, W2, W4 on the right', winSigns.map((s) => s.text.slice(5, 7) + (s.pos[0] < 0 ? 'L' : 'R')).join() === 'W1L,W3L,W2R,W4R', winSigns.map((s) => s.text).join(' | '));
  check('each room sign hangs above its own window', ['win-w1', 'win-w3', 'win-w2', 'win-w4'].every((id, i) => { const w = ROOMS.transfer.props.find((x) => x.id === id); const s = winSigns[i]; return Math.abs(s.pos[2] - w.pos[2]) < 0.01 && Math.sign(s.pos[0]) === Math.sign(w.pos[0]) && Math.abs(Math.abs(s.pos[0]) - 3.03) < 0.01 && s.pos[1] > w.pos[1] + w.size[1] / 2; }));
  check('the Transfer Corridor entrance reads FROM THE ARRIVAL WING', rm.signs.some((s) => s.text === 'ENTRANCE \u00B7 FROM THE ARRIVAL WING' && s.pos[2] > 7.8));
  rm.load('wing');
  const cellSigns = rm.signs.filter((s) => /^CELL/.test(s.text));
  check('the cell signs hang on the glass of each cell, numbered from the door end', cellSigns.every((s) => Math.abs(s.pos[0] - 6.43) < 0.01) && cellSigns.map((s) => s.pos[2]).join() === '-4.5,-1.5,1.5,4.5');
  // The booth: its door collider opens with the code, and the log is on a desk inside
  const boothDoor = () => rm.colliders.find((c) => c.id === 'booth-door-panel');
  check('the booth door blocks the way until its code is entered', boothDoor()?.enabled === true);
  const boothFx = CH2_PUZZLES['pz.ch2-booth'].effects;
  check('the booth code opens the door and lets the player walk in', boothFx.some((e) => e.type === 'slideProp' && e.id === 'booth-door-panel') && boothFx.some((e) => e.type === 'setCollider' && e.id === 'booth-door-panel' && e.enabled === false));
  rm.setColliderEnabled('booth-door-panel', false);
  check('a collider can be switched off', boothDoor().enabled === false);
  const log = ROOMS.wing.interactables.find((i) => i.id === 'booth-log');
  const inBooth = (x, z) => x > -9.9 && x < -6.5 && z > 1.8 && z < 5.5;
  check('the booth log is read inside the booth, at its desk (out of reach from outside the glass)', log && inBooth(...log.pos) && log.pos[0] + log.radius < -6.6 && log.journal === 'jr.ch2-booth-log' && log.setsFlag === 'ch2.booth-log.read' && ROOMS.wing.props.some((p) => p.id === 'booth-desk' && inBooth(p.pos[0], p.pos[2])));
  const entry = buildColliders(ROOMS.wing).filter((c) => c.id !== 'booth-door-panel' && c.box.min.y < 1 && c.box.max.y > 0.5);
  const blocked = (x, z) => entry.some((c) => x + 0.38 > c.box.min.x && x - 0.38 < c.box.max.x && z + 0.38 > c.box.min.z && z - 0.38 < c.box.max.z);
  check('with the door open there is room to walk in, and to stand by the desk', !blocked(-6.5, 2.4) && !blocked(-7.4, 2.4) && !blocked(...log.pos));
  // Subject 04's hiding places open and close like the drawers
  rm.load('transfer');
  const stash = ROOMS.transfer.interactables.find((i) => i.id === 's04-note-14');
  const cover = rm.props.get('s04-cover-14');
  const c0 = cover.position.clone();
  rm.operate(stash.opens, true);
  step(0.8);
  const coverOut = cover.position.distanceTo(c0);
  rm.closeAll();
  step(0.8);
  check('a hiding place of Subject 04 slides open, then closes again', coverOut > 0.45 && cover.position.distanceTo(c0) < 1e-6);
}

// ---------------------------------------------------------------- 5. dialogue
{
  const w = world();
  let v = w.dialog.begin('dlg.testing-brief');
  check('a conversation opens with NOVA lines and choices', v.lines.length >= 1 && v.choices.length === 2 && !v.ended);
  check('opening a briefing adds its journal entry', w.state.journal.includes('jr.test-brief'));
  v = w.dialog.choose(1);
  check('a challenging answer is recorded', w.state.narrative.choices['testing.brief'] === 'challenge' && n(w, 'dialogue:choice') === 1);
  check('the conversation ends and raises its flag', v.ended && v.choices.length === 0 && w.state.getFlag('dlg.testing-brief.done'));
  v = w.dialog.begin('dlg.testing-brief');
  check('a finished briefing only repeats the task reminder', v.ended && v.lines.length === 1);
  const w2 = world();
  w2.dialog.begin('dlg.testing-brief');
  w2.dialog.choose(0);
  check('a compliant answer is recorded and is not a challenge', w2.state.narrative.choices['testing.brief'] === 'comply' && narrativeCounts(w2.state.narrative).challenges === 0);
  const w3 = world();
  w3.dialog.begin('dlg.testing-brief');
  w3.dialog.choose(0);
  w3.state.narrative.choices['testing.brief'] = 'comply';
  w3.dialog.close();
  w3.state.flags['dlg.testing-brief.done'] = false;
  w3.dialog.begin('dlg.testing-brief');
  w3.dialog.choose(1);
  check('the first answer to a question stands (cannot be farmed by re-asking)', w3.state.narrative.choices['testing.brief'] === 'comply');
  // After a reply the other answers stay on offer, with NOVA's reaction to each
  const w4 = world();
  w4.dialog.begin('dlg.testing-brief');
  let r = w4.dialog.choose(0);
  check('after a reply the other answers are offered and the used one is marked', r.reaction === 'expected' && r.followUps.length === 2 && r.followUps[0].asked && !r.followUps[1].asked);
  check('a used answer cannot be picked twice', w4.dialog.choose(0) === null);
  r = w4.dialog.choose(1);
  check('an unwanted answer gets its reply, and NOVA no longer says she keeps the first answer', r.reaction === 'unexpected' && !/first answer/.test(r.lines.join(' ')) && r.lines.length >= 2);
  check('trying other answers never changes the recorded one', w4.state.narrative.choices['testing.brief'] === 'comply' && n(w4, 'dialogue:choice') === 1 && n(w4, 'dialogue:ended') === 1);
  check('with every answer heard, nothing more is offered', r.followUps.length === 0);
  const again = w4.dialog.begin('dlg.testing-brief');
  check('used answers stay unavailable when the conversation is opened again', again.followUps.length === 0 && again.choices.length === 0 && w4.dialog.choose(0) === null);
  // One answer used, then the conversation is closed and reopened: it is still listed, ticked, and refused
  const w6 = world();
  w6.dialog.begin('dlg.reception', { intro: ['Hi.'] });
  w6.dialog.choose(1);
  w6.dialog.close();
  let re = w6.dialog.begin('dlg.reception', { intro: ['Hi.'] });
  const offered = re.ended ? re.followUps : re.choices;
  check('a used answer is still listed but marked as asked, the others stay available', offered[1]?.asked === true && offered.filter((c) => !c.asked).length >= 1);
  check('picking a used answer does nothing', w6.dialog.choose(1) === null && w6.state.getFlag('asked.dlg.reception.start.1'));
  // ...and it is remembered through a save and a load (it lives in the flags)
  w6.save.flush();
  const w7 = world(w6.storage);
  w7.state.hydrate(w7.save.load().progress);
  re = w7.dialog.begin('dlg.reception', { intro: ['Hi.'] });
  check('used answers stay unavailable after save and load', (re.ended ? re.followUps : re.choices)[1]?.asked === true && w7.dialog.choose(1) === null);

  // Chapter 1 has no figure in the glass, so NOVA is never asked about one there
  check('Chapter 1 conversations have no question about a figure in the glass', !Object.values(DIALOGUES).filter((d) => !CH2_DIALOGUES[d.id] && !CH3_DIALOGUES[d.id]).some((d) => Object.values(d.nodes).some((n) => (n.choices ?? []).some((c) => /shadow|in the glass|shadow\./.test(c.text + JSON.stringify(c.when ?? {}))))));
  // The first talk in the Testing Room says nothing about files being irrelevant (that comes only on a later visit)
  {
    const wt = world();
    for (const j of ['jr.visitor-log', 'jr.glass-etching', 'jr.tally', 'jr.hatch']) wt.journal.add(j);
    wt.state.setFlag('desk.log.read');
    const first = wt.dialog.begin('dlg.testing-brief');
    check('the first talk with NOVA in the Testing Room does not call any file irrelevant', !/not relevant|questions that were not part/i.test(first.lines.join(' ')), first.lines.join(' | '));
  }
  check('an object can supply the opening lines', world().dialog.begin('dlg.reception', { intro: ['Hi.'] }).lines.join() === 'Hi.');

  // Punishments: exactly one per conversation, for a limited time, always undone
  const log = [];
  const pun = new Punishments({ on: Object.fromEntries(Object.keys(PUNISHMENTS).map((k) => [k, (v) => log.push(`${k}:${v}`)])) });
  const pass = (sec, can = true) => { for (let i = 0; i < sec * 10; i++) pun.update(0.1, can); };
  pass(5);
  check('no punishment without a reason', log.length === 0 && !pun.active);
  pun.strike(); pun.strike('subjects'); pun.strike('subjects'); pun.strike('figure');
  pass(30, false);
  check('nothing happens while the conversation is still open', !pun.active);
  pass(1);
  check('many questions in one conversation bring one punishment, from the harsh list', HARSH.includes(pun.active) && !pun.waiting);
  const first = pun.active;
  pass(secondsOf(first) - 2);
  check('it is still running just before its time is up', pun.active === first);
  pass(3);
  check('it ends on time and no second one follows', !pun.active && (pass(30), !pun.active) && DURATION === 30);
  const want = { vision: 10, stare: 5, tilt: 10, freeze: 10, blackout: 15, steer: 13, slow: 10 };
  check('each punishment lasts as long as asked', Object.entries(want).every(([k, s]) => secondsOf(k) === s), Object.keys(want).map((k) => `${k} ${secondsOf(k)}`).join(', '));
  check('everything it switched on is switched off again', log.filter((l) => l.endsWith('true')).length === log.filter((l) => l.endsWith('false')).length);
  pun.strike(); pass(5);
  check('an ordinary question brings a mild one', MILD.includes(pun.active));
  pun.strike('figure', { line: 'x' }); pass(1);
  check('a new one replaces the one running, they never add up', HARSH.includes(pun.active) && pun.active !== first && pun.left > secondsOf(pun.active) - 1.5);
  pun.reset();
  check('a reset undoes a running punishment', !pun.active && log.at(-1).endsWith('false'));
  pun.waiting = null; pun.given.harsh = HARSH.indexOf('freeze'); pun.strike('figure'); pun.update(0);
  let held = 0;
  for (let i = 0; i < 299; i++) { pun.update(0.1); if (pun.is('freeze')) held++; }
  check('the freeze comes in short seizures, so the player can still move', held > 20 && held < 40, `held ${(held / 10).toFixed(1)}s of 10s`);
  const slide = (grip) => {
    const w = new Walker({ model: { root: { position: { copy() {} }, rotation: {} }, update() {} }, colliders: [], spawn: { x: 0, z: 0 } });
    w.grip = grip;
    for (let i = 0; i < 180; i++) w.update(1 / 60, { forward: 1, strafe: 0, run: false }, 0);
    const z = w.position.z;
    for (let i = 0; i < 240; i++) w.update(1 / 60, { forward: 0, strafe: 0, run: false }, 0);
    return z - w.position.z;
  };
  check('on ice the player slides on for metres after letting go', slide(GRIP) < 0.4 && slide(ICE) > 2.5, `${slide(GRIP).toFixed(2)} m / ${slide(ICE).toFixed(2)} m`);
  pun.reset(); pun.strike('figure'); pun.update(0);
  check('while NOVA watches, the player is held the whole time', pun.active === 'stare' && [...Array(49)].every(() => (pun.update(0.1), pun.holding)));
  check('questions about the subjects and the figure are the forbidden ones', (() => {
    const w5 = world();
    w5.state.setFlag('desk.log.read');
    w5.dialog.begin('dlg.testing-brief');
    const a = w5.dialog.choose(2);
    return a.topic === 'subjects' && w5.dialog.choose(2) === null && w5.dialog.choose(0).topic === null;
  })());

  // Vertigo and seizures: the player can hardly steer, but is not carried away in one direction
  for (const kind of ['tilt', 'freeze']) {
    let off = 0; let push = 0; let sx = 0; let sz = 0; let yaw = 0; let far = 0;
    for (let i = 0; i < 1800; i++) {
      const u = unsteadiness(kind, i / 60);
      if (Math.abs(u.turn) > 0.3) off++;
      if (Math.hypot(u.forward, u.strafe) > 0.2) push++;
      sx += u.strafe / 1800; sz += u.forward / 1800; yaw += u.look / 60; far = Math.max(far, Math.abs(yaw));
    }
    check(`${kind}: walking goes astray for much of the time`, off > 500 && push > 800, `off ${off}, pushed ${push} of 1800`);
    check(`${kind}: no lasting pull to one side, and the view does not spin`, Math.hypot(sx, sz) < 0.25 && far < 2.5, `pull ${Math.hypot(sx, sz).toFixed(2)} yaw ${far.toFixed(2)}`);
  }
  check('other punishments leave the steering alone', Object.values(unsteadiness('slow', 3)).every((v) => v === 0));

  // The figure behind the glass
  const glassProp = ROOMS.reception.props.find((p) => p.id === 'glass-partition'); // the glass is still there; Chapter 1 shows no figure in it
  const sh = new GlassShadow({ glass: glassProp });
  const run = (sec, p) => { for (let i = 0; i < sec * 60; i++) sh.update(1 / 60, p); };
  run(1, { x: 8, z: 7 });
  check('the shadow is hidden while the player is far away', sh.alpha === 0 && !sh.seen);
  let changes = 0;
  let shown = 0;
  for (let i = 0, was = false; i < 60 * 60; i++) {
    sh.update(1 / 60, { x: -2, z: 1 });
    const is = sh.alpha > 0.5;
    if (is !== was) changes++;
    if (is) shown++;
    was = is;
  }
  check('it comes and goes in short glimpses', changes >= 6 && shown / 3600 > 0.06 && shown / 3600 < 0.65, `${changes} changes, visible ${Math.round(shown / 36)}%`);
  check('it shows itself less: visible under 30% of the time even with the player standing by the glass', shown / 3600 < 0.3, `visible ${Math.round(shown / 36)}%`);
  check('it follows the player along the glass and gets noticed', sh.seen && Math.abs(sh.z - (1 - 1.2)) < 0.1);
  run(5, { x: -2, z: 7 });
  check('it never leaves the glass', sh.z <= sh.maxZ + 1e-6);
  run(4, { x: -6.5, z: 0 });
  check('it changes sides so it is always behind the glass', sh.side === -1);
  let peak = 0;
  for (let i = 0; i < 40 * 60; i++) { sh.update(1 / 60, { x: -5.3, z: 0 }); if (i > 60) peak = Math.max(peak, sh.alpha); }
  check('it is never there when the player walks right up to the glass', peak < 0.1, `peak ${peak.toFixed(2)}`);
  // Looking for her for three seconds gets the player caught
  const gz = new GlassShadow({ glass: glassProp });
  const look = (sec, yaw, alpha) => { let c = 0; for (let i = 0; i < sec * 60; i++) { gz.alpha = alpha; if (gz.watch(1 / 60, { x: 0, z: -1 }, yaw)) c++; } return c; };
  const at = Math.PI / 2; // facing the glass from the east
  check('a glance at her is not punished', look(2.5, at, 1) === 0 && look(1, 0, 1) === 0 && look(2.5, at, 1) === 0);
  look(1, 0, 1);
  check('looking for more than three seconds is caught, once', look(3.1, at, 1) === 1);
  look(1, 0, 1);
  check('staring on after she vanished counts too', look(1, at, 1) === 0 && look(2.2, at, 0) === 1);
  look(1, 0, 0);
  check('looking at the empty glass without having seen her is fine', look(10, at, 0) === 0);
  sh.gone = 0;
  run(1, { x: -7.5, z: 0 });
  const before = sh.alpha;
  sh.vanish(3);
  run(1, { x: -7.5, z: 0 });
  check('it can disappear for a while', before > 0.9 && sh.alpha === 0);

  // The glass panes on the walls: every room has some, and the figure is only ever in one of them
  check('every room has glass panes on its walls', Object.values(ROOMS).every((r) => r.props.filter((p) => p.wall).length >= 3));
  check('Chapter 1 shows no figure in the glass; every Chapter 2 room does', !ROOMS.reception.shadow && !ROOMS.testing.shadow && ['transfer', 'archive', 'wing'].every((r) => ROOMS[r].shadow));
  // A fixed random seed: the figure's timing is random in the game, but this check must not depend on luck
  const rng = ((x) => () => (x = (x * 16807) % 2147483647) / 2147483647)(20891);
  const panes = ['pane-t1', 'pane-t2', 'pane-t3', 'pane-t4'].map((id) => new GlassShadow({ glass: ROOMS.testing.props.find((p) => p.id === id), random: rng }));
  const appeared = [];
  const figs = new GlassFigures(panes, { random: rng, onAppear: (p) => appeared.push(panes.indexOf(p)) });
  let both = 0;
  for (let i = 0; i < 180 * 60; i++) {
    figs.update(1 / 60, { x: 0, z: 0 }, { x: 0, z: 3, yaw: 0 });
    if (panes.filter((p) => p.alpha > 0).length > 1) both++;
  }
  check('the figure appears in the panes one at a time, and moves between them', both === 0 && appeared.length >= 5 && new Set(appeared).size >= 3, `${appeared.length} glimpses in panes ${[...new Set(appeared)].join(',')}`);
  const flat = panes.find((p) => p.flip);
  check('a pane along a north or south wall puts the figure between glass and wall', flat && (figs.update(0, { x: 0, z: 0 }), flat.mesh === null) && flat.world.z === flat.x);
  check('the figure in the glass is faint: never more than about a third opaque', FADED <= 0.35);
  // Subject 04 is the one in the glass, and everything left behind is theirs
  const allIts = Object.values(ROOMS).flatMap((r) => r.interactables);
  const leftBehind = [
    ...Object.values(ITEMS).filter((i) => i.s04).flatMap((i) => [i.name, i.type ?? '', i.description]),
    ...allIts.filter((i) => /^s04-note|^vent$|file-s04|file-s06/.test(i.id)).flatMap((i) => [i.content.title, ...i.content.lines]),
    ...['jr.visitor-log', 'jr.s04-file'].map((id) => JOURNAL[id]?.text ?? ''),
    ...Object.values(ROOMS).flatMap((r) => r.whispers ?? []),
  ];
  const sixes = leftBehind.filter((t) => /S-06|from 06|SUBJECT 06 \u2014 (FOR|CYCLE)|Subject 06 (is|was|left|hid|knew|wrote)|\u2014 S\."/i.test(t));
  check('everything left behind (notes, items, whispers) is Subject 04\'s now', sixes.length === 0 && leftBehind.some((t) => /S-04/.test(t)) && leftBehind.some((t) => /SUBJECT 04/.test(t)), sixes.slice(0, 2).join(' | '));
  check('Subject 06 is still on the official records (the visitor log)', /SUBJECT 06/.test(JOURNAL['jr.visitor-log'].text));
  // Chapter 1: NOVA is kind. No punishment, and no cold, angry or evasive face anywhere in her conversations
  check('Chapter 1 has NOVA\'s punishments switched off', CHAPTERS[0].punishes === false && LEVEL.novaPunishes === false);
  const ch1Dialogues = Object.values(DIALOGUES).filter((d) => !CH2_DIALOGUES[d.id] && !CH3_DIALOGUES[d.id]);
  const allNodes = ch1Dialogues.flatMap((d) => Object.values(d.nodes));
  check('no Chapter 1 conversation gives NOVA a cold, angry or lying face', allNodes.every((n) => !['angry', 'cold', 'lie'].includes(n.mood)));
  check('NOVA never threatens (Chapters 1 and 2)', !/do not ask again|stay here with them|what happened next|do not make me|enough\./i.test(JSON.stringify(Object.values(DIALOGUES).filter((d) => !CH3_DIALOGUES[d.id]))));
  check('each answer has a single reply (it can only be used once)', allNodes.every((n) => (n.choices ?? []).every((c) => typeof c.next === 'string')));
  check('reception is the gentle room, the others are not', ROOMS.reception.gentle === true && roomIds.filter((r) => r !== 'reception').every((r) => !ROOMS[r].gentle));
  check('Subject 04 is silent in Chapter 1 and whispers only a little in Chapter 2 (two lines per room)', !ROOMS.reception.whispers && !ROOMS.testing.whispers && ['transfer', 'archive', 'wing'].every((r) => ROOMS[r].whispers.length === 2));
  check('NOVA is kind in the Transfer Corridor (without blocking the whispers there)', ROOMS.transfer.novaKind === true && !ROOMS.transfer.gentle && !ROOMS.archive.novaKind && !ROOMS.wing.novaKind);
  const hidden = (area) => ROOMS[area].interactables.filter((i) => /^stay\./.test(i.appearsWith ?? ''));
  check('Chapter 1 hides nothing of Subject 04\'s, and nothing there mentions the chip or a "04" scratch', hidden('reception').length === 0 && hidden('testing').length === 0 && !/chip under|scratched a small "04"|\u2014 04"/.test(JSON.stringify([ROOMS.reception, ROOMS.testing, JOURNAL['jr.visitor-log']])));
  check('Chapter 2 hides eight: two in the Transfer Corridor (map B2, the keycard half), three in the Archive, three in the Wing', hidden('transfer').length === 2 && hidden('archive').length === 3 && hidden('wing').length === 3);
  const gives = (it) => [...(it.effects ?? []), ...(it.variants ?? []).flatMap((v) => v.effects ?? [])].filter((e) => e.type === 'giveItem').map((e) => e.id);
  const placedIn = (i, ids) => ids.flatMap((id) => ROOMS[id].interactables).filter((it) => gives(it).includes(i.id)).length;
  const s04Items = Object.values(ITEMS).filter((i) => i.s04);
  check('every one of Subject 04\'s twenty things is placed exactly once, in the chapter its data names (8 in Chapter 2, 12 in Chapter 3)', s04Items.length === 20 && s04Items.filter((i) => i.s04 === 'ch2').length === 8 && s04Items.filter((i) => i.s04 === 'ch3').length === 12 && !ITEMS['item.chip-s04'] && ITEMS['item.s04-map-b1'].s04 === 'ch3' &&
    s04Items.every((i) => placedIn(i, roomIds) === 1 && placedIn(i, CHAPTERS.find((c) => c.id === i.s04).rooms.flatMap((r) => r.areas)) === 1), s04Items.filter((i) => placedIn(i, roomIds) !== 1).map((i) => i.id).join());
  check('map piece B3, the pocket recorder and the sealed letter moved to Chapter 2', ['item.s04-map-b3', 'item.s04-recorder', 'item.s04-letter'].every((id) => ITEMS[id].s04 === 'ch2'));
  check('Subject 04\'s withdrawn file moved to the Records Archive', ROOMS.archive.interactables.some((i) => i.id === 'file-s04' && i.journal === 'jr.s04-file') && CH2_JOURNAL['jr.s04-file']?.optional);

  // Connect the dots by the rules
  const dcfg = PUZZLES['pz.ch2-grid'].config;
  const dsol = DOTS['pz.ch2-grid'];
  check('the sensor grid accepts a line that keeps every rule', DotsPuzzle.breaks(dcfg, dsol) === null);
  const swap = (a, i, j) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b; };
  check('and names the rule a wrong line breaks', DotsPuzzle.breaks(dcfg, dsol.slice(0, 10)) === 'all' && DotsPuzzle.breaks(dcfg, [...dsol].reverse()) === 'start'
    && DotsPuzzle.breaks(dcfg, swap(dsol, 1, 2)) === 'step');

  // Out of the glass while the power is off
  const fb = new FigureBehind();
  const visible = (sec) => { let n = 0; for (let i = 0; i < sec * 60; i++) { fb.update(1 / 60, { x: 0, z: 0 }, 0, { x: 0, z: 5 }); if (fb.here) n++; } return n / 60; };
  fb.show(true);
  check('in the dark she is not there at first', visible(APPEARS[0] - 0.1) === 0);
  const there = visible(PUNISHMENTS.blackout.seconds - APPEARS[0]);
  check('then she stands behind the player for 3 seconds, once', STAYS === 3 && Math.abs(there - 3) < 0.05 && !fb.here, `${there.toFixed(2)} s`);
  check('she always has her 3 seconds before the power is back', APPEARS[1] + STAYS < PUNISHMENTS.blackout.seconds);
  fb.show(true);
  for (let i = 0; i < 20 && !fb.here; i++) visible(0.5); // she comes at a random moment
  const wasHere = fb.here;
  fb.show(false);
  check('she is gone when the power comes back', wasHere && visible(12) === 0);

  // NOVA's voice, with a fake synthesizer
  const said = [];
  const synth = { getVoices: () => [{ name: 'X David', lang: 'en-US' }, { name: 'X Zira', lang: 'en-US' }], speak: (u) => { said.push(u); setTimeout(() => u.onend(), 5); }, cancel() {} };
  const voice = new NovaVoice({ synth, Utterance: class { constructor(t) { this.text = t; } } });
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  voice.say('NOVA: Hello, Subject 07.');
  voice.converse(['One.', 'Two.'], { tone: 'cold' });
  await wait(600);
  check('a conversation goes first and the announcement follows', said.map((u) => u.text).join('|') === 'One.|Two.|Hello, Subject zero seven.');
  check('a cold reply is spoken lower, in a female voice', said[0].pitch < said[2].pitch && /Zira/.test(said[0].voice.name));
  voice.converse(['Three.']);
  voice.configure({ volume: 1, muted: true, novaVoice: true });
  await wait(150);
  check('muting silences NOVA', said.length === 3);
  check('a chosen voice is used, a missing one falls back', pickVoice(synth.getVoices(), 'X David').name === 'X David' && pickVoice(synth.getVoices(), 'gone').name === 'X Zira');
  check('NOVA speaks a little faster, at a natural pitch (not lowered like a robot)', TONES.calm.rate >= 1.3 && TONES.calm.pitch >= 1 && TONES.cold.pitch >= 0.9 && said[0].rate >= 1.2);
  const natural = [{ name: 'Microsoft Zira - English (United States)', lang: 'en-US' }, { name: 'Google US English', lang: 'en-US' }, { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' }];
  check('the most natural voice is preferred over the old robotic desktop ones', /Natural/.test(pickVoice(natural).name) && pickVoice(natural.slice(0, 2)).name === 'Google US English');
  const silent = new NovaVoice({ synth: undefined, Utterance: undefined });
  silent.say('x');
  silent.converse(['x']);
  check('a browser without speech support is harmless', !silent.active);
  // NOVA and Subject 06 are never heard at the same time
  const heard = [];
  let speaking = null;
  const synth2 = { getVoices: () => synth.getVoices(), speak: (u) => { if (speaking) heard.push('OVERLAP'); speaking = u; heard.push(u.text); setTimeout(() => speaking === u && ((speaking = null), u.onend()), 60); }, cancel() { speaking = null; } };
  const v2 = new NovaVoice({ synth: synth2, Utterance: class { constructor(t) { this.text = t; } } });
  let cut = 0;
  v2.onWhisperCut = () => cut++;
  v2.say('NOVA: Stay focused.');
  check('a whisper is not heard while NOVA speaks', v2.speaking && v2.whisper('Look low.') === false);
  await wait(250);
  check('once she is done, it can be', !v2.speaking && v2.whisper('Look low.') === true && !v2.speaking);
  await wait(120);
  v2.say('NOVA: Continue.');
  await wait(250);
  check('NOVA speaking cuts the whisper short (and its breath with it)', cut === 1 && !heard.includes('OVERLAP') && heard.join('|') === 'Stay focused.|Look low.|Continue.', heard.join('|'));
  v2.whisper('Again.');
  check('stopWhisper silences Subject 06 when the player walks on', v2.stopWhisper() === true && cut === 2 && !v2.current);
  check('choosing with no conversation open does nothing', world().dialog.choose(0) === null);

  // NOVA's personality evolves with what the player found
  const lines = (w_, id) => w_.dialog.begin(id).lines.join(' | ');
  // (on a later visit to the terminal: the first talk never mentions files, see above)
  const later = (w_) => (w_.state.setFlag('dlg.testing-brief.done'), w_);
  const t0 = lines(later(world()), 'dlg.testing-brief');
  const mid = later(world());
  for (const j of ['jr.glass-etching', 'jr.fragment-1']) mid.journal.add(j);
  const t1 = lines(mid, 'dlg.testing-brief');
  const late = later(world());
  for (const j of ['jr.glass-etching', 'jr.fragment-1', 'jr.s05-notebook']) late.journal.add(j);
  const t2 = lines(late, 'dlg.testing-brief');
  check('NOVA is plain and helpful when the player has found nothing', !/not relevant|questions that were not part/.test(t0));
  check('NOVA deflects once the player has found some evidence', /That file is not relevant to your evaluation\. I recommend focusing on the task ahead\./.test(t1) && !/questions that were not part/.test(t1));
  check('NOVA notices the questions with more evidence, and stays kind', /You seem to be asking questions that were not part of your original assessment\. That is all right\./.test(t2));
  check('dialogue lines differ at each stage', new Set([t0, t1, t2]).size === 3);
  check('evaluate() treats absent conditions as true and applies counts',
    evaluate(undefined, { getFlag: () => false, narrative: { evidence: [], restricted: [], choices: {} } }) &&
    !evaluate({ minEvidence: 1 }, { getFlag: () => false, narrative: { evidence: [], restricted: [], choices: {} } }));
}

// ---------------------------------------------------------------- 6-7. a full Chapter 1 playthrough through the real managers
{
  const w = world();
  const { state: s } = w;
  const touch = (flag, journal) => (s.setFlag(flag), journal && w.journal.add(journal));
  touch('terminal.read', 'jr.nova-welcome');
  touch('pod.inspected', 'jr.pod-label');
  touch('desk.log.read', 'jr.visitor-log');
  s.setFlag('clock.seen');
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  w.puzzles.submit('pz.arrival-clock', SOL['pz.arrival-clock']);
  w.dialog.begin('dlg.testing-brief'); w.dialog.choose(1);
  for (const f of ['lamps.seen', 'switch.inspected', 'maint.inspected', 'tally.seen', 'station.viewed']) s.setFlag(f);
  const lives = s.lives;
  w.puzzles.submit('pz.days-lock', '000');
  solveRoom(w, 'testing');
  check('Chapter 1: every puzzle solved, both rooms solved, the Arrival Wing solved', Object.values(PUZZLES).filter((p) => ['reception', 'testing'].includes(p.room)).every((p) => w.puzzles.isCompleted(p.id)) &&
    s.getFlag('room.reception.solved') && s.getFlag('room.testing.solved'));
  check('a wrong answer on the way costs one life, nothing more', s.lives === lives - 1);
  check('Chapter 1 gives nothing of Subject 04\'s', !s.inventory.some((i) => ITEMS[i]?.s04));
  s.setFlag('chapter.ch1.done');
  w.save.flush();
  const r = world(w.storage);
  r.state.hydrate(r.save.load().progress);
  check('the finished chapter, the choices and the journal persist in the save', r.state.getFlag('chapter.ch1.done') && r.state.narrative.choices['testing.brief'] === 'challenge' && r.state.journal.includes('jr.visitor-log') && r.state.getFlag('room.testing.solved'));
  check('a saved ending from an older build is dropped (the endings come with Chapter 5)', sanitizeProgress({ room: 'testing', ending: 'A' }, knownIds()).ending === null);
  check('a save in a removed room is refused unless it is migrated first', sanitizeProgress({ room: 'observation' }, knownIds()) === null || sanitizeProgress({ room: 'observation' }, knownIds())?.room !== 'observation');
}

// ---------------------------------------------------------------- 8. objectives switch per room
{
  const w = world();
  w.objectives.setSet(OBJECTIVE_SETS.testing);
  check('objective set switches rooms', w.objectives.snapshot().groups[0].total === OBJECTIVE_SETS.testing.objectives.filter((o) => o.group === 'inspection' && o.required).length);
  w.state.setFlag('lamps.seen');
  check('testing tasks complete from their flags', w.objectives.completed.has('obj.lamps') || [...w.objectives.completed].length >= 1);
  const rec = [];
  w.bus.on('room:inspected', (p) => rec.push(p));
  for (const o of OBJECTIVE_SETS.testing.objectives.filter((o) => o.group === 'inspection' && o.required)) w.state.setFlag(o.flag);
  check('finishing the inspection group raises room:inspected for that room', rec.length === 1 && rec[0].room === 'testing' && w.state.getFlag('room.testing.inspected'));
}

// ---------------------------------------------------------------- 9. Stage 0 decisions
{
  const w = world();
  ['pod.inspected'].forEach((f) => w.state.setFlag(f));
  const seq = PUZZLES['pz.pod-sequence'].config.sequence;
  const wrongSym = (seq[0] + 1) % 4;
  const r1 = w.puzzles.submit('pz.pod-sequence', [wrongSym]);
  check('pod puzzle: first wrong symbol is free and flagged forgiven', r1.status === 'wrong' && r1.forgiven === true && w.state.lives === 5);
  check('forgiveness message is calm and says no life was lost', /no life lost/i.test(r1.feedback));
  w.save.flush();
  const reloaded = world(w.storage);
  reloaded.state.hydrate(reloaded.save.load().progress);
  reloaded.state.setFlag('pod.inspected');
  const r2 = reloaded.puzzles.submit('pz.pod-sequence', [wrongSym]);
  check('after a refresh the forgiveness is not given again', !r2.forgiven && reloaded.state.lives === 4);
  // no other puzzle forgives anything
  const others = Object.values(PUZZLES).filter((p) => p.forgiveFirstWrong).map((p) => p.id);
  check('only the opening puzzle forgives a first wrong answer', others.length === 1 && others[0] === 'pz.pod-sequence');
}

// ---------------------------------------------------------------- Subject 04's hiding places, directions, Chapter 1 difficulty
{
  // Subject 04's things are hidden in special places, not lying on the floor
  const covers = Object.values(ROOMS).flatMap((r) => r.props.filter((p) => /^s04-cover-/.test(p.id)));
  const stash = Object.values(ROOMS).flatMap((r) => r.interactables.filter((i) => /^s04-note-/.test(i.id)));
  const inCh = (r, ch) => chapterOf(r).id === ch;
  const coversIn = (ch) => Object.values(ROOMS).filter((r) => inCh(r.id, ch)).flatMap((r) => r.props.filter((p) => /^s04-cover-/.test(p.id)));
  check('Chapter 1 has no hiding places, Chapter 2 eight, Chapter 3 twelve, each its own', coversIn('ch1').length === 0 && coversIn('ch2').length === 8 && coversIn('ch3').length === 12 && stash.length === 20 && new Set(stash.map((i) => i.id)).size === 20 && new Set(covers.map((c) => c.id)).size === 20);
  check('most are hidden in walls or behind furniture (at most one under a floor tile per chapter)', ['ch2', 'ch3'].every((ch) => coversIn(ch).filter((p) => p.pos[1] < 0.1).length <= 1));
  check('a hiding place opens and closes like a drawer (its cover is animated), and gives the item once', stash.every((i) => i.opens?.parts.length === 1 && /^s04-cover-/.test(i.opens.parts[0].prop) && i.opens.parts[0].slide && !i.effects.some((e) => e.type === 'slideProp' || e.type === 'disable') && i.effects.some((e) => e.type === 'giveItem')));
  check('opened again, it is empty', stash.every((i) => i.variants?.[0]?.requires?.[0] === i.setsFlag && /empty/i.test(i.variants[0].content.lines.join(' '))));
  check('the hiding places only open once the player chose to stay', stash.every((i) => /^stay\./.test(i.appearsWith) && i.hidden));
  check('each hiding place says how the item was found', stash.every((i) => /behind|inside|underneath|drops out|wedged|taped|hollow|rolled/i.test(i.content.lines[0])));
  check('prompts describe the special place, not "Pick up"', stash.every((i) => i.prompt !== 'Pick up'));
  // Directions: no compass words left in anything the player reads
  const readable = JSON.stringify([OBJECTIVE_SETS, PUZZLES, JOURNAL, DIALOGUES, ITEMS, Object.values(ROOMS).map((r) => [r.whispers, r.interactables.map((i) => [i.label, i.prompt, i.content, i.variants])])]);
  check('no north / south / east / west in player-facing text', !/\b(north|south|east|west)(ern)?\b|north-|south-/i.test(readable), (readable.match(/.{30}\b(north|south|east|west)\b.{30}/i) ?? [''])[0]);
  // Difficulty rises by chapter: Chapter 1 very easy, Chapter 2 easy rising to a little medium, 3-5 planned
  check('each chapter records its difficulty: very easy, easy to a little medium, medium, medium to hard, hard', CHAPTERS.map((c) => c.difficulty).join() === 'very easy,easy, rising to a little medium,medium,medium to hard,hard');
  const len = (P, id) => P[id].config.sequence?.length ?? P[id].config.options?.length ?? P[id].config.cards?.length;
  check('Chapter 1 sequences are three symbols, shown slowly', ['pz.pod-sequence', 'pz.memory-station'].every((id) => len(PUZZLES, id) === 3 && len(PUZZLES, id) < len(CH1_FULL, id) && PUZZLES[id].config.stepMs.standard > CH1_FULL[id].config.stepMs.standard));
  check('Chapter 1\'s question has three options and its pattern is 3 x 3', len(PUZZLES, 'pz.number-series') === 3 && PUZZLES['pz.station-pattern'].config.solution.length === 3 && PUZZLES['pz.station-pattern'].config.solution.every((r) => r.length === 3));
  const mirrored = ROOMS.testing.interactables.find((i) => i.id === 'station-monitor').content.lines.slice(1).map((l) => l.split(' ').map((c) => (c === '\u25A0' ? 1 : 0)).reverse());
  check('the station monitor shows exactly the table pattern, mirrored (and the journal copy matches)', JSON.stringify(mirrored) === JSON.stringify(PUZZLES['pz.station-pattern'].config.solution) && JOURNAL['jr.station-pattern'].text.includes(ROOMS.testing.interactables.find((i) => i.id === 'station-monitor').content.lines.slice(1).join('\n')));
  check('every easier change names a real puzzle, and the eased answers are still valid', Object.keys(CHAPTER1_EASIER).every((id) => CH1_FULL[id]) && PUZZLES['pz.number-series'].config.answer < PUZZLES['pz.number-series'].config.options.length);
  check('method notes are shown to everyone in Chapter 1', ['pz.pod-sequence', 'pz.memory-station', 'pz.switch-grid', 'pz.station-pattern', 'pz.maintenance-dials', 'pz.days-lock', 'pz.arrival-clock'].every((id) => PUZZLES[id].config.note?.standard));
  const ch2In = (room) => Object.values(CH2_PUZZLES).filter((p) => p.room === room && p.type !== 'discovery');
  const noted = (room) => ch2In(room).filter((p) => p.config?.note?.standard).length / ch2In(room).length;
  check('Chapter 2 gets harder room by room: method notes on every puzzle in Room 1, some in Room 2, none in Room 3', noted('transfer') === 1 && noted('archive') > 0 && noted('archive') < 1 && noted('wing') === 0, ['transfer', 'archive', 'wing'].map((r) => noted(r).toFixed(2)).join('/'));
  const seq = (room) => Object.values(CH2_PUZZLES).find((p) => p.room === room && p.type === 'sequence').config;
  check('Chapter 2 sequences: short and slow in Room 1, longer and quicker in Room 3 (still slower than full speed)', seq('transfer').sequence.length === 4 && seq('wing').sequence.length === 6 && seq('transfer').stepMs.standard > seq('wing').stepMs.standard && seq('wing').stepMs.standard > 650);
}

// ---------------------------------------------------------------- Subject 04: the story audit and the save migration
{
  // Subject 04 was WITHDRAWN (recall of a prior cycle); no record anywhere says they were released or left
  const records = JSON.stringify([JOURNAL, ITEMS, Object.values(ROOMS).map((r) => r.interactables.map((i) => [i.content, i.variants]))]);
  check('no record releases Subject 04', !/SUBJECT 04[^\n"]{0,40}RELEASED/i.test(records) && !/Subject 04[^."]{0,40}(was released|left the (facility|building|programme))/i.test(records));
  check('the visitor log marks Subject 04 withdrawn, with no exit logged', /SUBJECT 04 \u2014 IN 08:35 \u2014 WITHDRAWN \(no exit logged\)/.test(JSON.stringify(JOURNAL)));
  check('the file says why: repeated recall of a prior cycle, and no record of leaving', /WITHDRAWN/.test(JOURNAL['jr.s04-file'].text) && /recall of a prior cycle/.test(JOURNAL['jr.s04-file'].text) && /no rec/i.test(JOURNAL['jr.s04-file'].text));
  check('NOVA never claims Subject 04 left', !/Subject 04 (left|finished|went home|was released)/i.test(JSON.stringify(DIALOGUES)));
  const ids = JSON.stringify([Object.keys(ITEMS), Object.values(ROOMS).map((r) => [r.props.map((p) => p.id), r.interactables.map((i) => [i.id, i.setsFlag, i.appearsWith, i.effects])]), OBJECTIVE_SETS]);
  check('no id of the shadow\'s things still points at Subject 06', !/item\.chip-s06|item\.s6-|"s6\.|s6-note|s6-cover|obj\.s6\./.test(ids));
  // Save version 2 renames the old ids: an old save keeps its items, flags and opened hiding places
  check('saves are now version 5', SAVE_VERSION === 5);
  const v1 = {
    version: 1,
    progress: { room: 'testing', flags: { 's6.note.1': true, 's6.reception.all': true, 's6.found': true, 's06.read': true, 'stay.reception': true }, inventory: ['item.chip-s06', 'item.s6-photo'], usedItems: ['item.chip-s06'], effects: ['s6-note-1', 'bench-chip'] },
    checkpoint: { room: 'testing', flags: { 's6.note.2': true }, inventory: ['item.s6-map-b1'], effects: ['s6-note-2'] },
  };
  const up = migrate(JSON.parse(JSON.stringify(v1)));
  check('version 1 -> 2 renames items, flags and effects (and v5 then drops the chip, gone from Chapter 1)', up.version === 5 && up.progress.inventory.join() === 'item.s04-photo' && up.progress.usedItems.join() === '' &&
    up.progress.flags['s04.note.1'] && up.progress.flags['s04.reception.all'] && up.progress.flags['s04.found'] && up.progress.effects.join() === 's04-note-1,bench-chip');
  check('Subject 06\'s own flag and unrelated flags are left alone', up.progress.flags['s06.read'] && up.progress.flags['stay.reception'] && !Object.keys(up.progress.flags).some((k) => k.startsWith('s6.')));
  check('the checkpoint is migrated too', up.checkpoint.flags['s04.note.2'] && up.checkpoint.inventory.length === 0 && up.checkpoint.effects[0] === 's04-note-2');
  const st = new MemoryStorage();
  st.setItem(SAVE_KEY, JSON.stringify(v1));
  const wm = world(st);
  const res = wm.save.load();
  check('an old save loads through the migration without losing valid progress', res.ok && !res.progress.inventory.includes('item.chip-s04') && res.progress.inventory.includes('item.s04-photo') && res.progress.flags['s04.note.1'] && !res.progress.effects.includes('s04-note-1') /* that hiding place is not in Chapter 1 any more: only its open-state goes, the item stays */);
  check('a save from a newer version is refused, not guessed', migrate({ version: 6, progress: {} }) === null);
  // Version 2 -> 3: Chapter 1 as two logical rooms
  const v2 = { version: 2, progress: { room: 'observation', flags: { 'stay.reception': true, 'room.testing.exited': true, 'room.reception.exited': true, 'room.reception.solved': true }, inventory: ['item.s04-photo'] }, checkpoint: { room: 'observation', flags: {} } };
  const up3 = migrate(JSON.parse(JSON.stringify(v2)));
  check('version 2 -> 3: staying in an area counts for its logical room', up3.version === 5 && up3.progress.flags['stay.ch1.r1'] && up3.progress.flags['stay.reception'] && !up3.progress.flags['stay.ch1.r2']);
  check('version 2 -> 3: rooms already entered or left are marked', up3.progress.flags['room.ch1.r1.entered'] && up3.progress.flags['room.ch1.r2.entered'] && up3.progress.flags['room.ch1.r1.done'] && up3.progress.flags['room.observation.arrived'] && up3.checkpoint.flags['room.ch1.r2.entered']);
  check('version 2 -> 3 keeps a Chapter 2 item already found (no valid progress is lost)', up3.progress.inventory.includes('item.s04-photo') && (() => { const st3 = new MemoryStorage(); st3.setItem(SAVE_KEY, JSON.stringify(v2)); const r3 = world(st3).save.load(); return r3.ok && r3.progress.inventory.includes('item.s04-photo') && r3.progress.flags['stay.ch1.r1']; })());
  // Version 3 -> 4: Chapter 1 is only the Arrival Wing; the Observation Wing, the Exit Chamber, the code and the endings are gone
  const v3 = (room, extra = {}) => ({ version: 3, progress: { room, lives: 3, flags: { 'room.reception.solved': true, 'room.testing.solved': true, 'room.testing.exited': true, 's04.note.7': true, ...extra.flags }, inventory: ['item.s04-map-b3', 'item.service-key'], journal: ['jr.visitor-log', 'jr.s04-file', 'jr.cells'], digits: { 'pz.pod-sequence': 4 }, ending: extra.ending ?? null, position: { x: 1, z: 2 } }, checkpoint: { room, flags: {} } });
  const up4 = migrate(JSON.parse(JSON.stringify(v3('observation'))));
  check('version 3 -> 4: a save in the removed Observation Wing stands at the end of Chapter 1, in the Testing Room', up4.version === 5 && up4.progress.room === 'testing' && up4.progress.position === null && up4.progress.flags['chapter.ch1.done'] && up4.progress.flags['room.testing.exitOpen'] && up4.checkpoint.room === 'testing');
  check('version 3 -> 4: the digits and the ending are dropped', !('digits' in up4.progress) && up4.progress.ending === null);
  const st4 = new MemoryStorage();
  st4.setItem(SAVE_KEY, JSON.stringify(v3('exit', { ending: 'B' })));
  const r4 = world(st4).save.load();
  check('version 3 -> 4: a save in the Exit Chamber loads, keeping what it found (removed items and entries are dropped)', r4.ok && r4.progress.room === 'testing' && r4.progress.flags['chapter.ch1.done'] && r4.progress.inventory.join() === 'item.s04-map-b3' &&
    r4.progress.journal.join() === 'jr.visitor-log,jr.s04-file' && r4.progress.flags['s04.note.7'] && r4.progress.lives === 3);
  const mid4 = migrate(JSON.parse(JSON.stringify({ version: 3, progress: { room: 'testing', flags: { 'room.reception.solved': true } } })));
  check('version 3 -> 4: a save still inside the Arrival Wing is left where it was', mid4.progress.room === 'testing' && !mid4.progress.flags['chapter.ch1.done'] && !mid4.progress.flags['room.testing.solved']);
  const ch2save = migrate(JSON.parse(JSON.stringify({ version: 3, progress: { room: 'archive', flags: { 'chapter.ch1.done': true, 'room.transfer.solved': true } } })));
  check('version 3 -> 4: a Chapter 2 save stays in Chapter 2', ch2save.progress.room === 'archive' && ch2save.progress.flags['room.transfer.solved']);
  // Version 4 -> 5: Subject 04 left nothing in Chapter 1; the chip and map piece B1 go, the keycard half stays
  const v4 = { version: 4, progress: { room: 'transfer', lives: 4, flags: { 'chapter.ch1.done': true, 'chip.found': true }, inventory: ['item.chip-s04', 'item.s04-map-b1', 'item.s04-keycard-half'], usedItems: ['item.chip-s04'], journal: ['jr.visitor-log'] }, checkpoint: { room: 'transfer', inventory: ['item.s04-map-b1'] } };
  const up5 = migrate(JSON.parse(JSON.stringify(v4)));
  check('version 4 -> 5: the chip and map piece B1 leave the inventory, the keycard half stays', up5.version === 5 && up5.progress.inventory.join() === 'item.s04-keycard-half' && up5.progress.usedItems.length === 0 && up5.checkpoint.inventory.length === 0 && up5.progress.room === 'transfer' && up5.progress.flags['chapter.ch1.done']);
  const st5 = new MemoryStorage();
  st5.setItem(SAVE_KEY, JSON.stringify(v4));
  const r5 = world(st5).save.load();
  check('version 4 -> 5: such a save loads in Chapter 2 with its keycard half', r5.ok && r5.progress.room === 'transfer' && r5.progress.inventory.join() === 'item.s04-keycard-half' && r5.progress.lives === 4);
  // The five-chapter structure
  check('the game has exactly five chapters, with the planned number of rooms', CHAPTERS.length === 5 && CHAPTERS.map((c) => c.rooms.length || c.planned).join() === '1,3,5,7,1');
  check('Chapter 1 is one logical room, the Arrival Wing: Reception + Testing', CHAPTERS[0].rooms.map((r) => `${r.name}=${r.areas.join('+')}`).join() === 'ARRIVAL WING=reception+testing' && CHAPTERS[0].start === 'reception');
  check('areas of one room are joined both ways; rooms are joined one way', sameRoom('reception', 'testing') && !sameRoom('testing', 'transfer'));
  const backs = Object.values(ROOMS).flatMap((r) => r.interactables.filter((i) => i.back).map((i) => [r.id, i.back]));
  check('the later area of the Arrival Wing has a way back to the earlier one, and nowhere else', backs.map((b) => b.join('>')).join() === 'testing>reception');
  check('every chapter that is built has a chapter-complete screen', CHAPTERS.filter((c) => c.rooms.length).every((c) => c.end?.tag && c.end.lines.length && c.end.teaser && ROOMS[c.start]));
}

// ---------------------------------------------------------------- 8. Chapter 2: THE FORGOTTEN SUBJECT
{
  const ch2 = CHAPTERS[1];
  const AREAS = ['transfer', 'archive', 'wing'];
  check('Chapter 2 has exactly three logical rooms, one area each, in play order', ch2.rooms.length === 3 && ch2.rooms.map((r) => r.areas.join('+')).join() === AREAS.join() && ch2.start === 'transfer');
  check('its rooms lead one to the next and the last leads out of the chapter', ROOMS.transfer.next === 'archive' && ROOMS.archive.next === 'wing' && ROOMS.wing.next === null && !!ROOMS.wing.corridor.exit);
  check('every door between them is one way (no walking back), each room has its own checkpoint', AREAS.every((a) => placeOf(a).first && placeOf(a).last) && !AREAS.some((a, i) => AREAS.some((b, k) => k !== i && sameRoom(a, b))) &&
    AREAS.every((a) => !ROOMS[a].interactables.some((i) => i.back)));
  check('NOVA in Chapter 2: evasive, and still no punishments', ch2.nova === 'evasive' && ch2.punishes === false && CHAPTERS[0].nova === 'kind' && CHAPTERS[0].punishes === false);
  check('every Chapter 2 puzzle lives in a Chapter 2 room', Object.values(CH2_PUZZLES).every((p) => AREAS.includes(p.room)));
  const mand = (room) => Object.values(CH2_PUZZLES).filter((p) => p.room === room && p.mandatory !== false);
  check('each room has at least four mandatory puzzles', AREAS.every((a) => mand(a).length >= 4), AREAS.map((a) => mand(a).length).join('/'));
  // More complex than Chapter 1: longer sequences, more cards, a board with only two ways, more sources
  const seqLen = (P) => Math.max(...Object.values(P).filter((p) => p.type === 'sequence').map((p) => p.config.sequence.length));
  const ch1Puzzles = Object.fromEntries(Object.entries(PUZZLES).filter(([id]) => !CH2_PUZZLES[id] && !CH3_PUZZLES[id]));
  check('Chapter 2 sequences are longer than Chapter 1\'s', seqLen(CH2_PUZZLES) > seqLen(ch1Puzzles));
  check('Chapter 2 orders have five cards', Object.values(CH2_PUZZLES).filter((p) => p.type === 'order').every((p) => p.config.cards.length === 5));
  const grid = CH2_PUZZLES['pz.ch2-grid'].config;
  const lines2 = (() => { let n = 0; const N = grid.cols * grid.rows; const go = (line) => { if (line.length === N) return void (DotsPuzzle.breaks(grid, line) === null && n++); const [c, r] = line.at(-1).split(':').map(Number); for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${c + dc}:${r + dr}`; if (c + dc < 0 || r + dr < 0 || c + dc >= grid.cols || r + dr >= grid.rows || line.includes(k)) continue; go([...line, k]); } }; go([`${grid.start[0]}:${grid.start[1]}`]); return n; })();
  check('the sensor grid has pink dots AND numbered dots, and only one or two ways to finish', grid.pink.length === 6 && grid.numbers.length === 2 && lines2 >= 1 && lines2 <= 2 && DotsPuzzle.breaks(grid, DOTS['pz.ch2-grid']) === null, `${lines2} ways`);
  // Information from a previous room
  check('the archive search needs the transfer reference filed in the Transfer Corridor', CH2_PUZZLES['pz.ch2-archive-search'].config.solution === '0447' && /TR-0447/.test(CH2_JOURNAL['jr.ch2-transfer-filed'].text) && CH2_PUZZLES['pz.ch2-transfer-log'].room === 'transfer' && CH2_PUZZLES['pz.ch2-transfer-log'].reward.journal === 'jr.ch2-transfer-filed');
  check('the booth code needs the cycle count worked out in the Records Archive', CH2_PUZZLES['pz.ch2-booth'].config.solution === '0403' && CH2_PUZZLES['pz.ch2-cycles'].config.options[CH2_PUZZLES['pz.ch2-cycles'].config.answer] === 'THREE');
  check('the transfer log puts its times from three sources together', ['06:10', '23:41', '23:58'].every((t) => CH2_JOURNAL['jr.ch2-transfer'].text.includes(t)) && /06:45/.test(CH2_JOURNAL['jr.ch2-cabinet'].text) && /07:20/.test(CH2_JOURNAL['jr.ch2-gate'].text));
  check('the cycle audit compares sources that disagree', /Cycles completed: 1/.test(CH2_JOURNAL['jr.ch2-personnel'].text) && /CYCLE 3/.test(CH2_JOURNAL['jr.ch2-photos'].text) && /CYCLE 3/.test(CH2_JOURNAL['jr.ch2-cycle-reports'].text) &&
    CH2_PUZZLES['pz.ch2-cycles'].requires.flags.includes('ch2.photos.seen') && CH2_PUZZLES['pz.ch2-cycles'].requires.flags.includes('ch2.personnel.read'));
  // The optional restricted document
  const restricted = Object.values(CH2_JOURNAL).filter((e) => e.restricted);
  check('one optional restricted document, behind an optional lock', restricted.length === 1 && restricted[0].optional && CH2_PUZZLES['pz.ch2-restricted'].mandatory === false && CH2_PUZZLES['pz.ch2-restricted'].reward.journal === restricted[0].id);
  check('its code comes from Subject 04\'s optional hidden clue in Room 1 (and the day on the record)', /day they wrote me out/.test(CH2_JOURNAL['jr.ch2-grate-note'].text) && CH2_JOURNAL['jr.ch2-grate-note'].optional &&
    ROOMS.transfer.interactables.find((i) => i.id === 'grate-note').hidden && !ROOMS.transfer.interactables.find((i) => i.id === 'grate-note').appearsWith && /day 112/.test(CH2_JOURNAL['jr.ch2-personnel'].text) && CH2_PUZZLES['pz.ch2-restricted'].config.solution === '112');
  // Discoveries required by the plan
  const all2 = JSON.stringify([CH2_JOURNAL, ROOMS.transfer, ROOMS.archive, ROOMS.wing]);
  check('Room 1: a transfer log with status WITHDRAWN and an empty destination, and a note that it was removed on purpose', /STATUS: WITHDRAWN/.test(CH2_JOURNAL['jr.ch2-transfer-filed'].text) && /DESTINATION: \[blank\]/.test(CH2_JOURNAL['jr.ch2-transfer-filed'].text) && /on purpose/.test(CH2_JOURNAL['jr.ch2-cabinet'].text));
  check('Room 2: repeated cycles, a recording of recall, records changed after they were written', /CYCLE 3: subject describes cycle 2/.test(CH2_JOURNAL['jr.ch2-cycle-reports'].text) && /I have been in this room before/.test(CH2_JOURNAL['jr.ch2-tape'].text) && /S04  01 \/ 140/.test(CH2_JOURNAL['jr.ch2-servers'].text));
  check('Room 3: Subject 04 present after the official withdrawal, a voice that knows Subject 07', /Day 126: Subject 04 present/.test(CH2_JOURNAL['jr.ch2-booth-log'].text) && /withdrawn on day 112/.test(CH2_JOURNAL['jr.ch2-booth-log'].text) && /seven\. You always stop at this window/.test(CH2_JOURNAL['jr.ch2-voice'].text));
  const scan = ROOMS.wing.interactables.find((i) => i.scan)?.scan;
  check('the chapter ends with PRESENCE DETECTED, then NO ACTIVE SUBJECTS, then NOVA', !!scan && /SUBJECT 04 \u2014 PRESENCE DETECTED/.test(scan.steps[1].lines[0]) && /NO ACTIVE SUBJECTS DETECTED/.test(scan.steps[2].lines[0]) &&
    scan.steps[3].nova === 'Your evaluation is becoming increasingly irregular, Subject 07. We will continue.' && scan.steps.every((st, i) => i === 0 || st.at > scan.steps[i - 1].at));
  check('the scan is the last mandatory task of the wing (it needs the other four)', CH2_PUZZLES['pz.ch2-presence'].completesOnFlag === scan.flag && mand('wing').filter((p) => p.id !== 'pz.ch2-presence').every((p) => scan.requires.includes(`puzzle.${p.id}.done`)));
  // NOVA
  const ch2Text = JSON.stringify(CH2_DIALOGUES);
  check('NOVA\'s Chapter 2 lines from the plan are there', ch2Text.includes('Subject 04 is no longer part of this evaluation. I recommend focusing on your assigned objectives.') && ch2Text.includes('These records are incomplete. Their contents should not be interpreted without the appropriate research context.'));
  const ch2Nodes = Object.values(CH2_DIALOGUES).flatMap((d) => Object.values(d.nodes));
  check('NOVA is evasive, never angry: cold and evasive faces only', ch2Nodes.some((n) => n.mood === 'cold') && ch2Nodes.some((n) => n.mood === 'lie') && ch2Nodes.every((n) => n.mood !== 'angry'));
  const gated = Object.values(CH2_DIALOGUES).flatMap((d) => d.nodes.start.choices.filter((c) => c.when?.requires?.length));
  check('NOVA reacts to evidence: questions appear once it is found, and found evidence makes her speak', gated.length >= 9 && Object.values(CH2_JOURNAL).filter((e) => e.nova).length >= 5);
  check('NOVA denies any link between Subject 04 and the figure', /no connection between a withdrawn subject and a reflection/.test(ch2Text));
  check('NOVA never names a release or a destination for Subject 04', !/Subject 04 (was|has been) (released|transferred to)|released Subject 04/i.test(ch2Text));
  // Subject 04 and the figure
  check('the figure is in every room, only now and then (Chapter 3 brings more), and clearer in the Observation Wing', AREAS.every((a) => ROOMS[a].shadow?.absence?.[0] >= 14) && ROOMS.wing.shadow.faded > FADED && ROOMS.wing.shadow.faded <= 0.6);
  check('it appears where nobody can stand: sealed rooms, the locked server cage, the locked booth, the empty cells', ['win-w1', 'win-w3'].every((g) => ROOMS.transfer.shadow.glass.includes(g)) && ROOMS.archive.shadow.glass.includes('cage-glass') && ['booth-glass', 'cell-wall'].every((g) => ROOMS.wing.shadow.glass.includes(g)));
  check('Subject 04 whispers in every room of Chapter 2, never naming themself or where they are', AREAS.every((a) => ROOMS[a].whispers.length === 2) && !AREAS.some((a) => ROOMS[a].whispers.some((w) => /my name|I am in|I am at|find me (in|at)/i.test(w))));
  const sh = new GlassShadow({ glass: ROOMS.wing.props.find((p) => p.id === 'booth-glass'), absence: ROOMS.wing.shadow.absence, faded: ROOMS.wing.shadow.faded });
  sh.reveal(3);
  for (let i = 0; i < 60; i++) sh.update(1 / 60, { x: 6, z: -6 }); // far away from the booth
  const shown = sh.alpha;
  for (let i = 0; i < 3 * 60; i++) sh.update(1 / 60, { x: 6, z: -6 });
  check('the scan can show the figure for a moment wherever the player stands, then it goes', shown > 0.9 && sh.alpha === 0 && sh.forced === 0, `${shown.toFixed(2)} -> ${sh.alpha.toFixed(2)}`);
  // A Chapter 2 playthrough through the real managers
  const w = world();
  const st = w.state;
  for (const j of ['jr.clock', 'jr.visitor-log']) w.journal.add(j); // Chapter 1's journal comes along
  w.inventory.add('item.s04-keycard-half');
  const order = ['transfer', 'archive', 'wing'];
  check('the transfer log stays locked until its times have been found', w.puzzles.submit('pz.ch2-transfer-log', SOL['pz.ch2-transfer-log']).status === 'locked');
  st.setFlag('ch2.transfer.read');
  st.setFlag('ch2.protocol.read');
  st.setFlag('ch2.cabinet.inspected');
  const lives0 = st.lives;
  check('a wrong cabinet combination costs a life', w.puzzles.submit('pz.ch2-cabinet', [0, 0, 0, 0]).status === 'wrong' && st.lives === lives0 - 1);
  check('the order the entries sound logical in is wrong: the times decide', (() => { w.puzzles.submit('pz.ch2-cabinet', SOL['pz.ch2-cabinet']); w.puzzles.submit('pz.ch2-gate', SOL['pz.ch2-gate']); return w.puzzles.submit('pz.ch2-transfer-log', ['request', 'escort', 'gate', 'amended', 'cleared']).status === 'wrong'; })());
  for (const room of order) {
    for (const p of Object.values(PUZZLES).filter((x) => x.room === room)) for (const fl of p.requires?.flags ?? []) if (!fl.startsWith('puzzle.')) st.setFlag(fl);
    solveRoom(w, room, ['pz.ch2-restricted']);
  }
  check('every mandatory puzzle of Chapter 2 can be solved, and every room is then solved', Object.values(CH2_PUZZLES).filter((p) => p.mandatory !== false).every((p) => w.puzzles.isCompleted(p.id)) && order.every((r) => st.getFlag(`room.${r}.solved`)), order.map((r) => `${r}:${st.getFlag(`room.${r}.solved`)}`).join(' '));
  check('the optional drawer is not needed to clear the archive', !w.puzzles.isCompleted('pz.ch2-restricted') && st.getFlag('room.archive.solved'));
  check('the optional drawer opens with the day from the hidden note', w.puzzles.submit('pz.ch2-restricted', '112').status === 'correct' && st.journal.includes('jr.ch2-restricted') && st.narrative.restricted.includes('jr.ch2-restricted'));
  check('the Chapter 1 journal and inventory are kept', st.journal.includes('jr.clock') && st.inventory.includes('item.s04-keycard-half'));
  // Objectives: every room's tasks complete with the flags gameplay sets
  const om = new ObjectiveManager({ bus: w.bus, state: st, set: OBJECTIVE_SETS.transfer });
  for (const o of OBJECTIVE_SETS.transfer.objectives.filter((x) => x.group === 'inspection' && x.required)) st.setFlag(o.flag);
  om.refresh();
  check('the Transfer Corridor inspection unlocks Gate B', st.getFlag('room.transfer.inspected') && om.counts().done === om.counts().total);
  for (const r of ['archive', 'wing']) {
    om.setSet(OBJECTIVE_SETS[r]);
    for (const o of OBJECTIVE_SETS[r].objectives.filter((x) => x.group === 'inspection' && x.required)) st.setFlag(o.flag);
    om.refresh();
  }
  check('the archive and wing inspections unlock their doors', st.getFlag('room.archive.inspected') && st.getFlag('room.wing.inspected'));
  // Saves: a Chapter 2 save loads back where it was
  st.room = 'archive';
  w.save.flush();
  const back = world(w.storage).save.load();
  check('a Chapter 2 save loads in its room, with its flags, journal and items', back.ok && back.progress.room === 'archive' && back.progress.flags['room.transfer.solved'] && back.progress.journal.includes('jr.ch2-transfer-filed') && back.progress.inventory.includes('item.s04-keycard-half'));
}

// ------------------------------------------------------------------ the jump
{
  const model = { root: { position: { copy() {} }, rotation: {} }, update() {} };
  const still = { forward: 0, strafe: 0, run: false };
  const w = new Walker({ model, colliders: [], spawn: { x: 0, z: 0 } });
  w.update(1 / 60, { ...still, jump: true }, 0);
  let top = 0;
  let t = 0;
  for (; t < 3 && (t === 0 || w.position.y > 0); t += 1 / 60) {
    w.update(1 / 60, still, 0);
    top = Math.max(top, w.position.y);
  }
  check('SPACE jumps about half a metre and comes back down', top > 0.45 && top < 0.6 && w.position.y === 0 && w.grounded, `top ${top.toFixed(2)} after ${t.toFixed(2)} s`);
  check('the model knows when the player is in the air', model.airborne === false);
  w.update(1 / 60, { ...still, jump: true }, 0);
  w.update(1 / 60, { ...still, jump: true }, 0);
  const vy = w.vy;
  check('no second jump in the air', vy < Math.sqrt(2 * w.gravity * w.jumpHeight) - 0.1 && !w.grounded);
  // A low obstacle (a bed, 0.5 m) still stops the player in the air: a jump never gets over or onto anything
  const bed = { id: 'bed', enabled: true, box: new Box3().set({ x: 1, y: 0, z: -1 }, { x: 3, y: 0.5, z: 1 }) };
  const j = new Walker({ model, colliders: [bed], spawn: { x: 0, z: 0 } });
  let maxX = 0;
  for (let i = 0; i < 120; i++) {
    j.update(1 / 60, { forward: 0, strafe: 1, run: true, jump: i % 30 === 0 }, 0);
    maxX = Math.max(maxX, j.position.x);
  }
  check('a jump does not clear a low obstacle', maxX < 1 - 0.38 + 0.01, `x ${maxX.toFixed(2)}`);
  check('a teleport lands the player', (j.teleport(0, 0), j.grounded && model.airborne === false));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const game = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  check('the controls line shows SPACE jump', html.includes('SPACE jump'));
  check('no jump while a punishment holds the player, and SPACE presses no focused button', /axis\.jump = false/.test(game) && /e\.code !== 'Space' \|\| this\.mode !== 'playing'/.test(game));
}

// ------------------------------------------------------------------ Subject 04's box in the server rack
{
  const props = ROOMS.archive.props;
  const cover = props.find((x) => x.id === 's04-cover-12');
  const rack = props.find((x) => x.id === 'rack-0');
  const inside = (c, r) => [0, 1, 2].every((k) => c.pos[k] - c.size[k] / 2 >= r.pos[k] - r.size[k] / 2 - 0.02 && c.pos[k] + c.size[k] / 2 <= r.pos[k] + r.size[k] / 2 + 0.02);
  check('Subject 04\'s box is in a blade of the first server rack, not on the floor', inside(cover, rack) && cover.pos[1] > 1, JSON.stringify(cover.pos));
  const leds = props.filter((x) => /^rack-0-leds/.test(x.id)).map((x) => x.pos[1]);
  check('the blade sits between the rack\'s two rows of lights', cover.pos[1] < Math.max(...leds) && cover.pos[1] > Math.min(...leds));
  const blades = props.filter((x) => /^rack-\d-blade-\d$/.test(x.id));
  const lit = props.filter((x) => /^rack-\d-blade-\d-led$/.test(x.id));
  check('it looks like the other blades: same size, but the only one without a light', blades.length === 5 && lit.length === 5 && blades.every((b) => b.size[0] === cover.size[0] && b.size[1] === cover.size[1] && b.color === cover.color));
  const stash = ROOMS.archive.interactables.find((x) => x.id === 's04-note-12');
  check('the blade slides out of the rack like a drawer', stash.opens.parts[0].prop === 's04-cover-12' && stash.opens.parts[0].slide.join() === '0,0,0.5' && /server blade/.test(stash.prompt));
  check('the player stands in front of the rack to reach it', stash.pos[1] > rack.pos[2] + rack.size[2] / 2 + 0.38 && Math.abs(stash.pos[0] - cover.pos[0]) < 0.01);
}

// ------------------------------------------------------------------ the player's character
{
  const m = new CharacterModel();
  let meshes = 0;
  m.root.traverse((o) => o.isMesh && meshes++);
  check('the character keeps the pivots the game and the intro pose', ['root', 'body', 'legL', 'legR', 'armL', 'armR'].every((k) => m[k]?.isObject3D));
  check('the character has a face, knees and elbows', meshes > 30 && m.head && m.kneeL && m.kneeR && m.elbowL && m.elbowR);
  const box = new Box3().setFromObject(m.root, true);
  check('the character is about 1.85 m tall, feet on the floor', Math.abs(box.max.y - 1.85) < 0.06 && Math.abs(box.min.y) < 0.03, JSON.stringify([box.min.y, box.max.y]));
  for (let i = 0; i < 30; i++) m.update(1 / 60, 3, false);
  const bent = m.kneeL.rotation.x + m.kneeR.rotation.x;
  for (let i = 0; i < 120; i++) m.update(1 / 60, 0, false);
  check('walking bends the knees; standing still straightens them', bent > 0.2 && m.kneeL.rotation.x + m.kneeR.rotation.x < 0.02);
}

// ------------------------------------------------------------------ the intro: about two minutes when not skipped
{
  const FADE = 0.8;
  const total = INTRO.reduce((a, x) => a + x.dur, 0) + FADE * (INTRO.length - 1);
  check('the intro lasts about two minutes', total >= 115 && total <= 130, String(total));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const stage = readFileSync(new URL('../src/narrative/Intro.js', import.meta.url), 'utf8');
  check('every intro card is in the page, and every shot uses a known card', INTRO_CARDS.every((c) => html.includes(`id="intro-${c}"`)) && INTRO.every((x) => !x.card || INTRO_CARDS.includes(x.card)));
  check('every shot that is not black is staged', INTRO.every((x) => x.black || stage.includes(`_${x.id}(t`)));
  check('unique shot ids', new Set(INTRO.map((x) => x.id)).size === INTRO.length);
  check('the living room comes first, then the facility', INTRO.slice(0, 3).every((x) => x.home) && INTRO.slice(3).every((x) => !x.home));
  check('the story is told in order: home, application, screening, letter, journey, arrival, pod, sleep, wake', INTRO.map((x) => x.id).join() === 'evening,advert,apply,screening,letter,journey,arrival,pod,sleep,gap,wake');
  // Roughly 3.1 words a second at the storyteller's pace, plus a pause at each comma and full stop: every line ends inside its shot
  const speech = (t) => t.split(/\s+/).length / 3.1 + (t.match(/[.?!,]/g) ?? []).length * 0.2;
  const late = INTRO.flatMap((x) => x.lines.map((l, i) => ({ x, l, end: l.at + speech(l.text), next: x.lines[i + 1]?.at ?? x.dur + 1.5 }))).filter((o) => o.end > o.next);
  check('each intro line has time to be said before the next one', !late.length, late.map((o) => o.x.id + ': ' + o.l.text).join(' | '));
  check('the advert has an announcer\'s voice, the countdown is cold, the rest is told at a storyteller\'s pace', INTRO.flatMap((x) => x.lines).filter((l) => l.tone).map((l) => l.tone).join() === 'advert,advert,advert,cold' && TONES.advert && TONES.cold);
  check('the storyteller\'s pace is slower than NOVA in the game, at a natural pitch', TONES.narrate.rate < TONES.calm.rate && TONES.narrate.rate >= 1 && TONES.narrate.pitch === 1);
  check('the intro speaks every line without its own tone as the storyteller', /line\.tone \?\? 'narrate'/.test(stage));
  check('NOVA still says nobody forced him, and that he is early', INTRO.some((x) => x.lines.some((l) => l.text.includes('Nobody forced you'))) && INTRO.at(-1).lines.at(-1).text === 'You are early.');
}

console.log(failures ? `\n${failures} Phase 3 test(s) FAILED.` : '\nAll Phase 3 logic tests passed.');
process.exit(failures ? 1 : 0);
