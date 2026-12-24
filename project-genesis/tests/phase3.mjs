// Headless logic tests for Phase 3 (THE ARRIVAL): four-room data integrity, switch puzzle, room progress,
// dialogue, ending rules, and a full scripted playthrough of both endings through the real managers.
import { EventBus } from '../src/core/EventBus.js';
import { GameState } from '../src/core/GameState.js';
import { SaveManager, MemoryStorage, sanitizeProgress, SAVE_KEY } from '../src/core/SaveManager.js';
import { LivesManager } from '../src/progression/LivesManager.js';
import { CodeCollectionManager } from '../src/progression/CodeCollectionManager.js';
import { ObjectiveManager } from '../src/progression/ObjectiveManager.js';
import { RoomProgress } from '../src/progression/RoomProgress.js';
import { InventoryManager } from '../src/inventory/InventoryManager.js';
import { JournalManager } from '../src/investigation/JournalManager.js';
import { PuzzleManager } from '../src/puzzles/PuzzleManager.js';
import { PuzzleRegistry } from '../src/puzzles/PuzzleRegistry.js';
import { NovaVoice, pickVoice } from '../src/audio/NovaVoice.js';
import { Punishments, PUNISHMENTS, DURATION, MILD, HARSH, secondsOf, unsteadiness } from '../src/narrative/Punishments.js';
import { PlayerController as Walker, GRIP, ICE } from '../src/player/PlayerController.js';
import { DotsPuzzle } from '../src/puzzles/puzzles/DotsPuzzle.js';
import { GlassShadow, GlassFigures, FigureBehind, APPEARS, STAYS, FADED } from '../src/world/GlassShadow.js';
import { DialogueManager } from '../src/narrative/DialogueManager.js';
import { NovaChat, TOPICS, MAX_QUESTION } from '../src/narrative/NovaChat.js';
import { resolveEnding, evidenceScore } from '../src/narrative/EndingResolver.js';
import { evaluate } from '../src/narrative/Conditions.js';
import { ExitController } from '../src/world/ExitController.js';
import { resolveContent } from '../src/world/InteractionContent.js';
import { buildColliders, corridorBounds } from '../src/world/RoomLogic.js';
import { knownIds } from '../src/core/Game.js';
import { PUZZLES } from '../src/data/puzzles.js';
import { ITEMS } from '../src/data/items.js';
import { JOURNAL } from '../src/data/journal.js';
import { LEVEL } from '../src/data/level.js';
import { ROOMS } from '../src/data/rooms.js';
import { OBJECTIVE_SETS } from '../src/data/objectives.js';
import { DIALOGUES } from '../src/data/dialogue.js';
import { ENDINGS, ENDING_RULES } from '../src/data/endings.js';

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

const roomIds = Object.keys(ROOMS);
const allInter = Object.values(ROOMS).flatMap((r) => r.interactables.map((i) => ({ ...i, room: r.id })));

// ---------------------------------------------------------------- 1. data integrity
{
  check('four rooms in level order', roomIds.join() === LEVEL.rooms.join() && roomIds.length === 4);
  check('each room leads to the next, the last leads nowhere', LEVEL.rooms.every((id, i) => ROOMS[id].next === (LEVEL.rooms[i + 1] ?? null)));
  check('every room has an objective set with an inspection group where expected',
    roomIds.every((id) => OBJECTIVE_SETS[id]?.id === id) && ['reception', 'testing', 'observation'].every((id) => OBJECTIVE_SETS[id].groups[0].completeFlag === `room.${id}.inspected`));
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
  check('lock pips/status live in the exit chamber', ROOMS.exit.lock.pips.length === 5 && ROOMS.exit.lock.pips.every((p) => ROOMS.exit.props.some((x) => x.id === p)));

  check('every puzzle belongs to a room and its trigger is in that room',
    Object.values(PUZZLES).every((p) => ROOMS[p.room] && (!p.trigger || ROOMS[p.room].interactables.some((i) => i.id === p.trigger && i.puzzle === p.id))));
  check('every interactable puzzle reference points back to a puzzle in the same room',
    allInter.filter((i) => i.puzzle).every((i) => PUZZLES[i.puzzle]?.room === i.room));
  check('every dialogue reference exists', allInter.filter((i) => i.dialogue).every((i) => DIALOGUES[i.dialogue]));
  check('all items referenced exist', allInter.every((i) => !i.uses || ITEMS[i.uses.item]) && Object.values(PUZZLES).every((p) => !p.reward?.item || ITEMS[p.reward.item]));
  check('all journal entries referenced exist', Object.values(DIALOGUES).every((d) => !d.journal || JOURNAL[d.journal]));
  const digits = LEVEL.codeOrder.map((id) => PUZZLES[id].reward.digit);
  check('code is 5 distinct digits: 46813', digits.join('') === '46813' && new Set(digits).size === 5);
  check('exit keypad length matches the code', PUZZLES[LEVEL.exitPuzzle].config.length === 5);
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
    if (ROOMS[r].props.some((p) => p.appearsWith)) settable.add(`stay.${r}`).add(`s6.${r}.all`); // set by Game: staying, and finding all three
    for (const g of OBJECTIVE_SETS[r].groups) if (g.completeFlag) settable.add(g.completeFlag);
  }
  settable.add('exit.unlocked');
  settable.add('chapter1.left'); // walking out through the open exit
  settable.add('s6.found'); // set by Game when the first of Subject 04's things is picked up
  for (const r of ['reception', 'testing', 'observation']) settable.add(`room.${r}.exitOpen`); // set by Game when the corridor exit has opened
  settable.add(LEVEL.solvedFlag);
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
  check('both endings carry the required text and a chapter-2 teaser',
    ENDINGS.A.lines.includes('Congratulations, Subject 07. Your performance exceeded expectations.') &&
    ENDINGS.B.lines.includes('NOVA: Subject 07... you were not supposed to remember.') && ENDINGS.A.teaser.includes('CHAPTER 2') && ENDINGS.B.teaser.includes('CHAPTER 2'));
  const novaText = JSON.stringify(DIALOGUES);
  check('required NOVA lines exist in dialogue data',
    novaText.includes('That file is not relevant to your evaluation. I recommend focusing on the task ahead.') &&
    novaText.includes('You seem to be asking questions that were not part of your original assessment.'));
  check('no "you are doing poorly" messages anywhere',
    !/doing (badly|poorly)|failing|performance is (low|poor)/i.test(JSON.stringify([DIALOGUES, OBJECTIVE_SETS, PUZZLES, ENDINGS])));
  const opt = Object.values(JOURNAL).filter((e) => e.optional).length;
  check('enough optional evidence exists to reach Ending B', opt >= 6, `${opt} optional entries`);
  check('known ids (save sanitiser) include rooms and variant effects', knownIds().rooms.size === 4 && knownIds().effects.has('archive-cabinet#v'));
}

// ---------------------------------------------------------------- helpers: a world with real managers
function world(storage = new MemoryStorage()) {
  const bus = new EventBus();
  const state = new GameState(bus);
  const lives = new LivesManager({ bus, state });
  const codes = new CodeCollectionManager({ bus, state, puzzles: PUZZLES, level: LEVEL });
  const inventory = new InventoryManager({ bus, state, items: ITEMS });
  const journal = new JournalManager({ bus, state, entries: JOURNAL });
  const puzzles = new PuzzleManager({ bus, state, defs: PUZZLES, registry: PuzzleRegistry.withDefaults(), ctx: { codes } });
  const progress = new RoomProgress({ bus, state, puzzles: PUZZLES, rooms: ROOMS });
  const dialog = new DialogueManager({ bus, state, dialogues: DIALOGUES, journal, stern: !!LEVEL.novaPunishes });
  const objectives = new ObjectiveManager({ bus, state, set: OBJECTIVE_SETS.reception });
  const exit = new ExitController({ bus, state, codes, level: LEVEL, lock: ROOMS.exit.lock });
  const save = new SaveManager({ bus, state, known: knownIds(), storage, debounceMs: 0 });
  const events = [];
  for (const e of ['room:solved', 'room:inspected', 'dialogue:choice', 'dialogue:ended', 'objective:completed']) bus.on(e, (p) => events.push([e, p]));
  return { bus, state, lives, codes, inventory, journal, puzzles, progress, dialog, objectives, exit, save, storage, events };
}
const n = (w, name) => w.events.filter(([e]) => e === name).length;
const SW = PUZZLES['pz.switch-grid'].config.solution;
// One valid line for each connect-the-dots board (any line that keeps the rules is accepted)
const DOTS = {
  'pz.dots': ['0:0', '0:1', '1:1', '1:0', '2:0', '2:1', '2:2', '1:2', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '3:1', '3:0'],
  'pz.power-grid': ['0:0', '1:0', '2:0', '2:1', '2:2', '1:2', '1:1', '0:1', '0:2', '0:3', '1:3', '2:3', '3:3', '3:2', '3:1', '3:0', '4:0', '4:1', '4:2', '4:3'],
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
  check('the right configuration is accepted and awards 6', w.puzzles.submit('pz.switch-grid', SW).status === 'correct' && w.state.digits['pz.switch-grid'] === 6);
}

// ---------------------------------------------------------------- 3. room progress
{
  const w = world();
  // Everything the puzzles need to be seen first
  for (const p of Object.values(PUZZLES)) for (const f of p.requires?.flags ?? []) if (!f.startsWith('puzzle.') && !['code.complete', 'exit.powered'].includes(f)) w.state.setFlag(f);
  check('more puzzles in every room: 3, 6, 8 and 3', ['reception', 'testing', 'observation', 'exit'].map((r) => w.progress.mandatoryFor(r).length).join() === '3,6,8,3');
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  check('reception is not solved with one of three puzzles', !w.state.getFlag('room.reception.solved') && w.progress.progress('reception').done === 1);
  w.state.setFlag('chip.found');
  check('nor with two of three', !w.state.getFlag('room.reception.solved'));
  w.puzzles.submit('pz.arrival-clock', SOL['pz.arrival-clock']);
  check('reception is solved when all its puzzles are done', w.state.getFlag('room.reception.solved') && n(w, 'room:solved') === 1);
  w.puzzles.submit('pz.switch-grid', SOL['pz.switch-grid']);
  w.puzzles.submit('pz.maintenance-dials', SOL['pz.maintenance-dials']);
  check('testing needs more than switches and dials', !w.state.getFlag('room.testing.solved') && w.progress.progress('testing').done === 2);
  check('the dials hand over the service key', w.state.inventory.includes('item.service-key'));
  solveRoom(w, 'testing');
  check('testing is solved once all six are done', w.state.getFlag('room.testing.solved'));
  w.puzzles.submit('pz.timeline-order', SOL['pz.timeline-order']);
  check('observation needs more than the timeline', !w.state.getFlag('room.observation.solved'));
  solveRoom(w, 'observation', ['pz.cell-release']);
  check('seven of eight is not enough', !w.state.getFlag('room.observation.solved') && w.progress.progress('observation').done === 7);
  w.puzzles.submit('pz.cell-release', SOL['pz.cell-release']);
  check('observation is solved once all eight are done', w.state.getFlag('room.observation.solved') && n(w, 'room:solved') === 3);
  check('the extra puzzles award no digits', Object.keys(w.state.digits).length === 5);
  check('no life was lost on the right answers', w.state.lives === 5);
  check('all five digits then complete the code, but the exit room is never "solved" by RoomProgress', w.state.getFlag(LEVEL.solvedFlag) && !w.state.getFlag('room.exit.solved'));
  check('room:solved fires once per room', (w.progress.check('reception'), n(w, 'room:solved') === 3));
}

// ---------------------------------------------------------------- 4. interaction variants carry journal/effects
{
  const cab = ROOMS.observation.interactables.find((i) => i.id === 'archive-cabinet');
  const locked = resolveContent(cab, () => false);
  const open = resolveContent(cab, (f) => f === 'archive.unlocked');
  check('the archive cabinet is locked until the Service Key is used', locked.extras.journal === undefined && /RESTRICTED/.test(locked.tag));
  check('the unlocked cabinet gives the restricted memo, a flag and a world effect',
    open.extras.journal === 'jr.restricted-memo' && open.extras.setsFlag === 'archive.opened' && open.extras.effects.length === 1);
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
  check('a compliant answer is recorded and is not a challenge', w2.state.narrative.choices['testing.brief'] === 'comply' && evidenceScore(w2.state.narrative).challenges === 0);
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
  check('an unwanted answer gets a cold reaction and NOVA notes the contradiction', r.reaction === 'unexpected' && /first answer/.test(r.lines[0]) && r.lines.length > 1);
  check('trying other answers never changes the recorded one', w4.state.narrative.choices['testing.brief'] === 'comply' && n(w4, 'dialogue:choice') === 1 && n(w4, 'dialogue:ended') === 1);
  check('with every answer heard, nothing more is offered', r.followUps.length === 0);
  const again = w4.dialog.begin('dlg.testing-brief');
  check('used answers stay unavailable when the conversation is opened again', again.followUps.length === 0 && again.choices.length === 0 && w4.dialog.choose(0) === null);
  // One answer used, then the conversation is closed and reopened: it is still listed, ticked, and refused
  const w6 = world();
  w6.dialog.begin('dlg.observation-intercom');
  w6.dialog.choose(1);
  w6.dialog.close();
  let re = w6.dialog.begin('dlg.observation-intercom');
  const offered = re.ended ? re.followUps : re.choices;
  check('a used answer is still listed but marked as asked, the others stay available', offered[1]?.asked === true && offered.filter((c) => !c.asked).length >= 1);
  check('picking a used answer does nothing', w6.dialog.choose(1) === null && w6.state.getFlag('asked.dlg.observation-intercom.start.1'));
  // ...and it is remembered through a save and a load (it lives in the flags)
  w6.save.flush();
  const w7 = world(w6.storage);
  w7.state.hydrate(w7.save.load().progress);
  re = w7.dialog.begin('dlg.observation-intercom');
  check('used answers stay unavailable after save and load', (re.ended ? re.followUps : re.choices)[1]?.asked === true && w7.dialog.choose(1) === null);

  // The shadow question: only after seeing it, asked once, answered kindly ("your imagination")
  for (const [dlg, room] of [['dlg.reception', 'reception'], ['dlg.observation-intercom', 'observation']]) {
    const ws = world();
    const isShadow = (c) => /shadow|beds/.test(c.text);
    check(`${room}: the shadow cannot be asked about before it is seen`, !ws.dialog.begin(dlg, { intro: ['Hi.'] }).choices.some(isShadow));
    ws.state.setFlag(`shadow.${room}.seen`);
    let q = ws.dialog.begin(dlg, { intro: ['Hi.'] });
    const at = (q.ended ? q.followUps : q.choices).find(isShadow).index;
    q = ws.dialog.choose(at);
    check(`${room}: NOVA answers the shadow question kindly, as "imagination"`, /imagination/i.test(q.lines.join(' ')) && !['angry', 'cold', 'lie'].includes(q.mood));
    check(`${room}: the shadow question can only be asked once`, q.followUps.find(isShadow).asked && ws.dialog.choose(at) === null);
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
    w5.dialog.begin('dlg.observation-intercom');
    const a = w5.dialog.choose(1);
    return a.topic === 'subjects' && w5.dialog.choose(1) === null && w5.dialog.choose(0).topic === null;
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
  const glassProp = ROOMS.reception.props.find((p) => p.id === ROOMS.reception.shadow.glass[0]);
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
  check('every room has glass panes on its walls', Object.values(ROOMS).every((r) => r.shadow && r.props.filter((p) => p.wall).length >= 3));
  const panes = ROOMS.testing.shadow.glass.map((id) => new GlassShadow({ glass: ROOMS.testing.props.find((p) => p.id === id) }));
  const appeared = [];
  const figs = new GlassFigures(panes, { onAppear: (p) => appeared.push(panes.indexOf(p)) });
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
    ...Object.values(ITEMS).filter((i) => i.chapter2 || i.id === 'item.chip-s06').flatMap((i) => [i.name, i.type ?? '', i.description]),
    ...allIts.filter((i) => /^s6-note|bench-chip|^vent$|file-s04|file-s06/.test(i.id)).flatMap((i) => [i.content.title, ...i.content.lines]),
    ...['jr.chip', 'jr.vent-note', 'jr.visitor-log', 'jr.s04-file'].map((id) => JOURNAL[id]?.text ?? ''),
    ...Object.values(ROOMS).flatMap((r) => r.whispers ?? []),
    ...Object.values(DIALOGUES['dlg.exit-final'].nodes).flatMap((n) => [...(n.lines ?? []).map((l) => (typeof l === 'string' ? l : l.text)), ...(n.choices ?? []).map((c) => c.text)]),
  ];
  const sixes = leftBehind.filter((t) => /S-06|from 06|SUBJECT 06 \u2014 (FOR|CYCLE)|Subject 06 (is|was|left|hid|knew|wrote)|\u2014 S\."/i.test(t));
  check('everything left behind (chip, notes, items, whispers) is Subject 04\'s now', sixes.length === 0 && leftBehind.some((t) => /S-04/.test(t)) && leftBehind.some((t) => /SUBJECT 04/.test(t)), sixes.slice(0, 2).join(' | '));
  check('Subject 06 is still on the official records (visitor log, cells, wall of names)', /SUBJECT 06/.test(JOURNAL['jr.cells'].text) && /SUBJECT 06/.test(JOURNAL['jr.visitor-log']?.text ?? JOURNAL['jr.visitor-log']));
  // NOVA's calming words at the end of Chapter 1
  const calm = DIALOGUES['dlg.glass-calm'];
  const calmNodes = Object.values(calm.nodes);
  // Chapter 1: NOVA is kind. No punishment, and no cold, angry or evasive face anywhere in her conversations
  check('Chapter 1 has NOVA\'s punishments switched off', LEVEL.chapter === 1 && LEVEL.novaPunishes === false);
  const allNodes = Object.values(DIALOGUES).flatMap((d) => Object.values(d.nodes));
  check('no conversation gives NOVA a cold, angry or lying face', allNodes.every((n) => !['angry', 'cold', 'lie'].includes(n.mood)));
  check('NOVA never threatens in Chapter 1', !/do not ask again|stay here with them|what happened next|do not make me|enough\./i.test(JSON.stringify(DIALOGUES)));
  check('each answer has a single reply (it can only be used once)', allNodes.every((n) => (n.choices ?? []).every((c) => typeof c.next === 'string')));
  check('the calming conversation exists, never punishes and never counts towards the ending', !!calm && calmNodes.every((n) => (n.choices ?? []).every((c) => !c.topic && !c.choice)) && calmNodes.every((n) => !['angry', 'cold', 'lie'].includes(n.mood)));
  check('it is only reachable once the exit is open (it is no terminal\'s conversation)', !allIts.some((i) => i.dialogue === 'dlg.glass-calm'));
  check('reception is the gentle room, the others are not', ROOMS.reception.gentle === true && ['testing', 'observation', 'exit'].every((r) => !ROOMS[r].gentle));
  check('Subject 06 whispers from the second room on', !ROOMS.reception.whispers && ['testing', 'observation', 'exit'].every((r) => ROOMS[r].whispers.length >= 3));
  check('three things of Subject 06 to find in each room with a one-way door', ['reception', 'testing', 'observation'].every((r) => ROOMS[r].interactables.filter((i) => i.appearsWith === `stay.${r}`).length === 3)
    && Object.values(ITEMS).filter((i) => i.chapter2).length === 9);

  // Connect the dots by the rules
  const dcfg = PUZZLES['pz.dots'].config;
  const dsol = DOTS['pz.dots'];
  check('the circuit accepts a line that keeps every rule', DotsPuzzle.breaks(dcfg, dsol) === null && DotsPuzzle.breaks(PUZZLES['pz.power-grid'].config, DOTS['pz.power-grid']) === null);
  const swap = (a, i, j) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b; };
  check('and names the rule a wrong line breaks', DotsPuzzle.breaks(dcfg, dsol.slice(0, 10)) === 'all' && DotsPuzzle.breaks(dcfg, [...dsol].reverse()) === 'start'
    && DotsPuzzle.breaks(dcfg, swap(dsol, 1, 2)) === 'step' && DotsPuzzle.breaks({ ...dcfg, pink: [...dcfg.pink, '0:1'] }, dsol) === 'pink'
    && DotsPuzzle.breaks(PUZZLES['pz.power-grid'].config, swap(DOTS['pz.power-grid'], 0, 0).map((k, i, a) => a[a.length - 1 - i]).reverse()) === null);
  const allLines = (cfg) => { // every line that keeps the rules, by search
    let n = 0;
    const N = cfg.cols * cfg.rows;
    const go = (line) => {
      if (line.length === N) return void (DotsPuzzle.breaks(cfg, line) === null && n++);
      const [c, r] = line.at(-1).split(':').map(Number);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${c + dc}:${r + dr}`;
        if (c + dc < 0 || r + dr < 0 || c + dc >= cfg.cols || r + dr >= cfg.rows || line.includes(k)) continue;
        go([...line, k]);
      }
    };
    go([`${cfg.start[0]}:${cfg.start[1]}`]);
    return n;
  };
  check('the rules leave only one or two ways to solve each board', [dcfg, PUZZLES['pz.power-grid'].config].every((c) => { const k = allLines(c); return k >= 1 && k <= 2; }));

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
  const early = world();
  const lines = (w_, id) => {
    const view = w_.dialog.begin(id);
    return view.lines.join(' | ');
  };
  const t0 = lines(early, 'dlg.observation-intercom');
  const mid = world();
  for (const j of ['jr.glass-etching', 'jr.fragment-1']) mid.journal.add(j);
  const t1 = lines(mid, 'dlg.observation-intercom');
  const late = world();
  for (const j of ['jr.glass-etching', 'jr.fragment-1', 'jr.s05-notebook', 'jr.tally', 'jr.s04-file']) late.journal.add(j);
  const t2 = lines(late, 'dlg.observation-intercom');
  const deep = world();
  for (const j of ['jr.glass-etching', 'jr.fragment-1', 'jr.s05-notebook', 'jr.tally', 'jr.restricted-memo']) deep.journal.add(j);
  const t3 = lines(deep, 'dlg.observation-intercom');
  check('NOVA is plain and helpful when the player has found nothing', !/not relevant|questions that were not part/.test(t0));
  check('NOVA deflects once the player has found some evidence', /That file is not relevant to your evaluation\. I recommend focusing on the task ahead\./.test(t1));
  check('NOVA notices the questions with more evidence', /You seem to be asking questions that were not part of your original assessment\./.test(t2));
  check('NOVA reacts to restricted files', /beyond your clearance/.test(t3));
  check('dialogue lines differ at each stage', new Set([t0, t1, t2, t3]).size === 4);
  check('evaluate() treats absent conditions as true and applies counts',
    evaluate(undefined, { getFlag: () => false, narrative: { evidence: [], restricted: [], choices: {} } }) &&
    !evaluate({ minEvidence: 1 }, { getFlag: () => false, narrative: { evidence: [], restricted: [], choices: {} } }));
}

// ---------------------------------------------------------------- 6. ending rule
{
  const N = (evidence, restricted, challenge) => ({
    evidence: Array.from({ length: evidence }, (_, i) => `e${i}`),
    restricted: Array.from({ length: restricted }, (_, i) => `r${i}`),
    choices: challenge ? { a: 'challenge' } : { a: 'comply' },
  });
  check('nothing found, compliant: Ending A', resolveEnding(N(0, 0, false)) === 'A');
  check('a little evidence and a challenge is still Ending A', resolveEnding(N(2, 0, true)) === 'A');
  check('lots of evidence but never challenging NOVA is Ending A', resolveEnding(N(8, 1, false)) === 'A');
  check('enough evidence and one challenge is Ending B', resolveEnding(N(5, 0, true)) === 'B');
  check('restricted files count double (3 evidence incl. 1 restricted + challenge = 4)', evidenceScore(N(3, 1, true)).score === 4 && resolveEnding(N(3, 1, true)) === 'A');
  check('restricted file tips the balance (4 evidence incl. 1 restricted = 5)', resolveEnding(N(4, 1, true)) === 'B');
  check('the ending is deterministic (same state, same ending, 50 times)', Array.from({ length: 50 }, () => resolveEnding(N(5, 0, true))).every((e) => e === 'B'));
  check('rule thresholds are the documented ones', ENDING_RULES.minEvidenceScore === 5 && ENDING_RULES.minChallenges === 1 && ENDING_RULES.restrictedWeight === 2);
}

// ---------------------------------------------------------------- 7. full scripted playthrough through real managers
function playthrough({ truthSeeker }) {
  const w = world();
  const { state: s } = w;
  const touch = (id, flag, journal) => (flag && s.setFlag(flag), journal && w.journal.add(journal));
  // the room's other puzzles: look at what each one needs, then solve it
  const rest = (room, skip = []) => {
    for (const p of Object.values(PUZZLES).filter((x) => x.room === room)) for (const fl of p.requires?.flags ?? []) if (!fl.startsWith('puzzle.') && !fl.startsWith('code.')) s.setFlag(fl);
    solveRoom(w, room, skip);
  };
  // Reception
  touch('terminal', 'terminal.read', 'jr.nova-welcome');
  touch('pod', 'pod.inspected', 'jr.pod-label');
  touch('desk', 'desk.log.read', 'jr.visitor-log');
  s.setFlag('chip.found'); w.journal.add('jr.chip');
  w.puzzles.submit('pz.pod-sequence', SOL['pz.pod-sequence']);
  rest('reception');
  if (truthSeeker) { s.setFlag('glass.examined'); w.journal.add('jr.glass-etching'); }
  // Testing
  w.dialog.begin('dlg.testing-brief'); w.dialog.choose(truthSeeker ? 1 : 0);
  touch('lamps', 'lamps.seen', 'jr.lamp-rack');
  touch('switch', 'switch.inspected', 'jr.switch-panel');
  touch('maint', 'maint.inspected', 'jr.maintenance-panel');
  w.puzzles.submit('pz.switch-grid', SW);
  w.puzzles.submit('pz.maintenance-dials', SOL['pz.maintenance-dials']);
  rest('testing');
  if (truthSeeker) { w.journal.add('jr.s05-notebook'); w.journal.add('jr.tally'); }
  // Observation
  touch('records', 'records.read', 'jr.records-console');
  w.puzzles.submit('pz.timeline-order', SOL['pz.timeline-order']);
  touch('cells', 'cells.seen', 'jr.cells');
  touch('order clue', 'rec.processing.heard', 'jr.rec-processing');
  rest('observation');
  if (truthSeeker) {
    w.journal.add('jr.s04-file'); w.journal.add('jr.s06-file');
    // archive cabinet: needs the service key, which only the dials give
    s.setFlag('archive.unlocked'); s.setFlag('archive.opened'); w.journal.add('jr.restricted-memo');
    w.journal.add('jr.rec-s03');
  }
  // Exit
  s.setFlag('exit.powered');
  w.dialog.begin('dlg.exit-final'); w.dialog.choose(truthSeeker ? 1 : 0);
  rest('exit', ['pz.exit-lock']);
  const wrong = w.puzzles.submit('pz.exit-lock', '13864');
  const livesAfterWrong = s.lives;
  const right = w.puzzles.submit('pz.exit-lock', '46813');
  return { w, wrong, right, livesAfterWrong, ending: resolveEnding(s.narrative) };
}
{
  const a = playthrough({ truthSeeker: false });
  check('compliant playthrough: every mandatory puzzle solved', Object.values(PUZZLES).filter((p) => p.mandatory !== false).every((p) => a.w.puzzles.isCompleted(p.id)));
  check('compliant playthrough: all four room flags and the final code work', a.w.state.getFlag('room.reception.solved') && a.w.state.getFlag('room.testing.solved') && a.w.state.getFlag('room.observation.solved') && a.right.status === 'correct' && a.w.state.getFlag('exit.unlocked'));
  check('a wrong final code costs one life and the right one is then accepted', a.wrong.status === 'wrong' && a.livesAfterWrong === 4);
  check('the code the game expects is derived from the collected digits in the clue order', a.w.codes.expectedCode() === '46813');
  check('compliant playthrough ends with Ending A', a.ending === 'A', JSON.stringify(evidenceScore(a.w.state.narrative)));
  const b = playthrough({ truthSeeker: true });
  check('truth-seeking playthrough ends with Ending B', b.ending === 'B', JSON.stringify(evidenceScore(b.w.state.narrative)));
  check('truth-seeking playthrough solves the same mandatory puzzles', b.right.status === 'correct');
  check('Ending B used real evidence, a restricted file and a challenge',
    b.w.state.narrative.restricted.length === 1 && b.w.state.narrative.evidence.length >= 6 && Object.values(b.w.state.narrative.choices).includes('challenge'));

  // The ending and the choices survive a save/load
  b.w.state.ending = b.ending;
  b.w.save.flush();
  const r = world(b.w.storage);
  const res = r.save.load();
  r.state.hydrate(res.progress);
  check('ending, choices, evidence and room flags persist in the save', r.state.ending === 'B' && r.state.narrative.choices['final'] === 'challenge' && r.state.narrative.restricted.length === 1 && r.state.getFlag('room.testing.solved'));
  check('a reloaded narrative still resolves to the same ending', resolveEnding(r.state.narrative) === 'B');
  check('an invalid ending in a modified save is dropped', sanitizeProgress({ room: 'exit', ending: 'Z' }, knownIds()).ending === null && sanitizeProgress({ room: 'exit', ending: 'A' }, knownIds()).ending === 'A');
  check('a save in a later room loads in that room', sanitizeProgress({ room: 'observation' }, knownIds()).room === 'observation');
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
  // exit chamber reminder: present, but never reveals the order
  const lock = ROOMS.exit.interactables.find((i) => i.id === 'exit-lock');
  const text = JSON.stringify([lock.content, ...lock.variants.map((v) => v.content)]);
  check('exit lock shows a processing-order reminder', /processing order|order of processing/i.test(text));
  check('the reminder does not reveal the code or the order', !/46813/.test(text) && !/admission.*calibration/i.test(text));
}

// ---------------------------------------------------------------- free questions to NOVA, Subject 04's hiding places
{
  const chat = new NovaChat();
  const ctx = { room: 'testing', roomName: 'TESTING ROOM', task: 'Open the supply locker by the entrance', coins: 2, freeLeft: 1 };
  const ask = (q, c = ctx) => chat.reply(q, c);
  check('a free question gets an answer', ask('Hello NOVA?').lines.length > 0);
  check('asking for help names the next task, nothing more', ask('I am stuck, what should I do?').lines.join(' ').includes('Open the supply locker by the entrance'));
  check('with every task done she says so', ask('help', { ...ctx, task: null }).lines.join(' ').includes('everything this room asks'));
  check('asking for the answer is refused kindly', ask('tell me the code').topic === 'answer' && /cannot give you answers/.test(ask('what is the answer', ctx).lines.join(' ') + chat.reply('solution', ctx).lines.join(' ')));
  check('she knows the coin balance and the free hints left', /2 Genesis coins/.test(ask('how many coins do I have').lines.join(' ')) && /1 free hint/.test(chat.reply('coins', ctx).lines.join(' ')));
  check('questions about the glass and Subject 04 are met with reassurance', ask('who is the woman in the glass').topic === 'figure' && ask('where is subject 04').topic === 'subject04');
  check('a question she does not understand still gets a kind answer', ask('purple elephants dancing').topic === 'fallback' && ask('qwerty').lines.length > 0);
  check('asking the same thing twice does not repeat word for word', (() => { const c = new NovaChat(); return c.reply('who are you').lines.join() !== c.reply('who are you').lines.join(); })());
  check('an empty question is ignored', ask('   ') === null && ask('?!') === null);
  check('a very long question is cut, not rejected', !!ask('help '.repeat(100)) && MAX_QUESTION === 140);
  // She never gives a solution away: no reply contains any puzzle answer
  const solutions = Object.values(PUZZLES).map((p) => p.config?.solution).filter((x) => typeof x === 'string' && x.length >= 3);
  const probe = ['what is the code', 'help', 'answer please', 'who are you', 'where am i', 'subject 04', 'others', 'I am scared', 'thanks', 'you idiot', 'hi', 'leave', 'memory', 'trust you?', 'coins', 'xyz'];
  const said = [];
  for (let i = 0; i < 3; i++) for (const q of probe) said.push(...ask(q).lines);
  check('no free answer contains a puzzle solution', solutions.every((sol) => !said.some((l) => l.includes(sol))), solutions.join());
  check('no free answer is cold or threatening', !said.some((l) => /not your concern|do not ask|punish|stop looking/i.test(l)));
  check('every topic has at least one answer', TOPICS.every((t) => (typeof t.lines === 'function' ? t.lines(ctx) : t.lines).every((x) => x.length > 0)));

  // Subject 04's things are hidden in special places, not lying on the floor
  const covers = Object.values(ROOMS).flatMap((r) => r.props.filter((p) => /^s6-cover-/.test(p.id)));
  const stash = Object.values(ROOMS).flatMap((r) => r.interactables.filter((i) => /^s6-note-/.test(i.id)));
  check('each of the nine things has its own hiding place', covers.length === 9 && stash.length === 9);
  check('most are hidden in walls or behind furniture (at most one under a floor tile)', covers.filter((p) => p.pos[1] < 0.1).length <= 1);
  check('opening a hiding place moves its cover, then gives the item', stash.every((i) => i.effects[0].type === 'slideProp' && /^s6-cover-/.test(i.effects[0].id) && i.effects.some((e) => e.type === 'giveItem')));
  check('the hiding places only open once the player chose to stay', stash.every((i) => /^stay\./.test(i.appearsWith) && i.hidden));
  check('each hiding place says how the item was found', stash.every((i) => /behind|inside|underneath|drops out|wedged|taped|hollow|rolled/i.test(i.content.lines[0])));
  check('prompts describe the special place, not "Pick up"', stash.every((i) => i.prompt !== 'Pick up'));
  // Directions: no compass words left in anything the player reads
  const readable = JSON.stringify([OBJECTIVE_SETS, PUZZLES, JOURNAL, DIALOGUES, ITEMS, Object.values(ROOMS).map((r) => [r.whispers, r.interactables.map((i) => [i.label, i.prompt, i.content, i.variants])])]);
  check('no north / south / east / west in player-facing text', !/\b(north|south|east|west)(ern)?\b|north-|south-/i.test(readable), (readable.match(/.{30}\b(north|south|east|west)\b.{30}/i) ?? [''])[0]);
}

console.log(failures ? `\n${failures} Phase 3 test(s) FAILED.` : '\nAll Phase 3 logic tests passed.');
process.exit(failures ? 1 : 0);
