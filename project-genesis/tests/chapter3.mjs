// Chapter 3 — THE HIDDEN TRUTH: logic tests (node tests/chapter3.mjs). No browser needed.
import { readFileSync } from 'node:fs';
import { EventBus } from '../src/core/EventBus.js';
import { GameState } from '../src/core/GameState.js';
import { SaveManager, MemoryStorage } from '../src/core/SaveManager.js';
import { LivesManager } from '../src/progression/LivesManager.js';
import { ObjectiveManager } from '../src/progression/ObjectiveManager.js';
import { RoomProgress } from '../src/progression/RoomProgress.js';
import { InventoryManager } from '../src/inventory/InventoryManager.js';
import { JournalManager } from '../src/investigation/JournalManager.js';
import { PuzzleManager } from '../src/puzzles/PuzzleManager.js';
import { PuzzleRegistry } from '../src/puzzles/PuzzleRegistry.js';
import { DotsPuzzle } from '../src/puzzles/puzzles/DotsPuzzle.js';
import { DialogueManager } from '../src/narrative/DialogueManager.js';
import { NovaMood, LINGER_AT, LINGER_LINES, ASKED_LINES, STARE_LINES } from '../src/narrative/NovaMood.js';
import { knownIds } from '../src/core/Game.js';
import { ROOMS } from '../src/data/rooms.js';
import { PUZZLES } from '../src/data/puzzles.js';
import { CH3_PUZZLES } from '../src/data/chapter3/puzzles.js';
import { CH3_ROOMS } from '../src/data/chapter3/rooms.js';
import { CH3_OBJECTIVE_SETS } from '../src/data/chapter3/objectives.js';
import { CH3_DIALOGUES } from '../src/data/chapter3/dialogue.js';
import { CH3_JOURNAL, CH3_TEXT, CH3_SCRATCHES } from '../src/data/chapter3/journal.js';
import { OBJECTIVE_SETS } from '../src/data/objectives.js';
import { DIALOGUES } from '../src/data/dialogue.js';
import { JOURNAL, journalOfChapter } from '../src/data/journal.js';
import { ITEMS } from '../src/data/items.js';
import { CHAPTERS, placeOf, chapterOf, sameRoom } from '../src/data/level.js';

let failed = 0;
let passed = 0;
const check = (name, cond, extra = '') => {
  if (cond) passed++;
  else failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
};

const AREAS = ['ward', 'dorm', 'theatre', 'control', 'tunnels'];
const ch3 = CHAPTERS.find((c) => c.id === 'ch3');

// ---------------------------------------------------------------- the chapter
{
  check('Chapter 3 is built: five logical rooms, one area each, in play order', ch3.rooms.length === 5 && ch3.rooms.map((r) => r.areas.join('+')).join() === AREAS.join() && ch3.start === 'ward' && !ch3.planned);
  check('medium difficulty; NOVA irritated; no punishments', ch3.difficulty === 'medium' && ch3.nova === 'irritated' && ch3.punishes === false);
  check('each room leads to the next, the last leads out of the chapter', AREAS.every((a, i) => ROOMS[a].next === (AREAS[i + 1] ?? null)) && ROOMS.tunnels.corridor.next === null);
  check('every door between them is one way, each room its own checkpoint', AREAS.every((a) => placeOf(a).first && placeOf(a).last && chapterOf(a).id === 'ch3') && !AREAS.some((a, i) => AREAS.some((b, k) => k !== i && sameRoom(a, b))) && AREAS.every((a) => !ROOMS[a].interactables.some((i) => i.back)));
  check('Chapter 2 now leads on into Chapter 3 (CONTINUE)', /^NEXT/.test(CHAPTERS[1].end.teaser) && !!ROOMS[ch3.start]);
  check('Chapter 3 has its chapter-complete screen, with Chapter 4 next', ch3.end.tag === 'CHAPTER 3 COMPLETE' && ch3.end.title === 'THE HIDDEN TRUTH' && /CHAPTER 4/.test(ch3.end.teaser) && ch3.end.lines.some((l) => l.startsWith('NOVA:')));
  check('room ids, puzzle ids, dialogue ids and journal ids are unique across the game',
    Object.keys(CH3_ROOMS).every((id) => !['reception', 'testing', 'transfer', 'archive', 'wing'].includes(id)) && Object.keys(PUZZLES).length === 38 && Object.keys(CH3_PUZZLES).length === 15 && Object.keys(CH3_DIALOGUES).length === 5);
  check('the save sanitiser knows the new rooms, puzzles, journal entries and items', AREAS.every((a) => knownIds().rooms.has(a)) && Object.keys(CH3_JOURNAL).every((j) => knownIds().journal.has(j)) && Object.values(ITEMS).filter((i) => i.s04 === 'ch3').every((i) => knownIds().items.has(i.id)));
  check('journalOfChapter separates the chapters', journalOfChapter('ch3').length === Object.keys(CH3_JOURNAL).length && journalOfChapter('ch1').every((e) => !CH3_JOURNAL[e.id]) && journalOfChapter('ch3').filter((e) => e.optional).length >= 4);
}

// ---------------------------------------------------------------- the rooms: data integrity and reachability
const solids = (r) => r.props.filter((p) => p.collide);
const inside = (p, x, z, pad = 0.3) => Math.abs(x - p.pos[0]) < p.size[0] / 2 + pad && Math.abs(z - p.pos[2]) < p.size[2] / 2 + pad;
for (const a of AREAS) {
  const r = ROOMS[a];
  const propIds = r.props.map((p) => p.id);
  const its = r.interactables;
  const itIds = its.map((i) => i.id);
  check(`${a}: prop ids and interactable ids are unique`, new Set(propIds).size === propIds.length && new Set(itIds).size === itIds.length, propIds.filter((p, i) => propIds.indexOf(p) !== i).join());
  check(`${a}: everything an object highlights exists`, its.every((i) => (i.highlight ?? []).every((h) => propIds.includes(h))), its.flatMap((i) => (i.highlight ?? []).filter((h) => !propIds.includes(h))).join());
  check(`${a}: every object can be reached (inside the room, not inside furniture)`, its.every((i) => Math.abs(i.pos[0]) < 9.7 && Math.abs(i.pos[1]) < 7.7 && !solids(r).some((p) => inside(p, i.pos[0], i.pos[1]))),
    its.filter((i) => solids(r).some((p) => inside(p, i.pos[0], i.pos[1])) || Math.abs(i.pos[0]) >= 9.7 || Math.abs(i.pos[1]) >= 7.7).map((i) => i.id).join());
  const close = [];
  for (const [k, i] of its.entries()) for (const j of its.slice(k + 1)) if (Math.hypot(i.pos[0] - j.pos[0], i.pos[1] - j.pos[1]) < 0.9 && !(i.hidden || j.hidden)) close.push(`${i.id}~${j.id}`);
  check(`${a}: objects are far enough apart to pick the right one`, close.length === 0, close.join());
  check(`${a}: the spawn point is free`, !solids(r).some((p) => inside(p, r.spawn.x, r.spawn.z)));
  check(`${a}: journal entries exist`, its.every((i) => [i.journal, ...(i.variants ?? []).map((v) => v.journal)].filter(Boolean).every((j) => JOURNAL[j])));
  check(`${a}: conversations exist`, its.filter((i) => i.dialogue).every((i) => DIALOGUES[i.dialogue]) && its.filter((i) => i.dialogue).length === 1);
  const pz = Object.values(CH3_PUZZLES).filter((p) => p.room === a);
  check(`${a}: three required puzzles, each behind an object of this room`, pz.length === 3 && pz.every((p) => p.mandatory !== false && its.some((i) => i.puzzle === p.id)));
  check(`${a}: what each puzzle needs can be found in this room`, pz.every((p) => (p.requires?.flags ?? []).every((f) => f.startsWith('puzzle.') || its.some((i) => i.setsFlag === f))), pz.flatMap((p) => (p.requires?.flags ?? []).filter((f) => !its.some((i) => i.setsFlag === f))).join());
  check(`${a}: puzzle effects touch props of this room`, pz.every((p) => (p.effects ?? []).every((e) => !e.id || propIds.includes(e.id))), pz.flatMap((p) => (p.effects ?? []).filter((e) => e.id && !propIds.includes(e.id)).map((e) => e.id)).join());
  check(`${a}: every puzzle has five hints and a journal reward that exists`, pz.every((p) => p.hints.length === 5 && (!p.reward?.journal || JOURNAL[p.reward.journal])));
  check(`${a}: every glass pane of the figure exists`, r.shadow.glass.length === 3 && r.shadow.glass.every((g) => propIds.includes(g)));
  check(`${a}: door, corridor and entrance are labelled`, r.door.label?.length === 2 && r.entry.label?.length === 2 && r.corridor.label.length === 2 && r.door.openFlag === `room.${a}.inspected`);
  // Objectives: every task's flag can actually be set by playing
  const settable = new Set([...its.map((i) => i.setsFlag), ...its.map((i) => i.uses?.flag), ...pz.map((p) => `puzzle.${p.id}.done`), `dlg.ch3-${a}.done`, `s04.${a}.all`, `s04.scratch.${a}`, `corridor.${a}.entered`, `room.${a}.exited`].filter(Boolean));
  const set = OBJECTIVE_SETS[a];
  check(`${a}: every task can be completed by playing`, set.objectives.every((o) => settable.has(o.flag)), set.objectives.filter((o) => !settable.has(o.flag)).map((o) => o.id).join());
  check(`${a}: every required task has hints`, set.objectives.filter((o) => o.required).every((o) => o.hints?.length >= 3));
  check(`${a}: the required puzzle tasks are exactly the room's puzzles`, set.objectives.filter((o) => o.required && o.group === 'authorization').map((o) => o.flag).sort().join() === pz.map((p) => `puzzle.${p.id}.done`).sort().join());
}
{
  const allObj = AREAS.flatMap((a) => OBJECTIVE_SETS[a].objectives.map((o) => o.id));
  const others = Object.entries(OBJECTIVE_SETS).filter(([k]) => !AREAS.includes(k)).flatMap(([, s]) => s.objectives.map((o) => o.id));
  check('objective ids are unique, also across chapters', new Set(allObj).size === allObj.length && !allObj.some((id) => others.includes(id)));
  check('no compass words in what the player reads', !/\b(north|south|east|west)\b/i.test(JSON.stringify([CH3_OBJECTIVE_SETS, AREAS.map((a) => ROOMS[a].interactables.map((i) => [i.prompt, i.content])), CH3_JOURNAL])));
}

// ---------------------------------------------------------------- the puzzles: every answer is valid and comes from the clues
const dotsLines = (cfg) => {
  const out = [];
  const N = cfg.cols * cfg.rows;
  const go = (line) => {
    if (line.length === N) return void (DotsPuzzle.breaks(cfg, line) === null && out.push(line));
    const [c, r] = line.at(-1).split(':').map(Number);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${c + dc}:${r + dr}`;
      if (c + dc < 0 || r + dr < 0 || c + dc >= cfg.cols || r + dr >= cfg.rows || line.includes(k)) continue;
      go([...line, k]);
    }
  };
  go([`${cfg.start[0]}:${cfg.start[1]}`]);
  return out;
};
const vent = dotsLines(CH3_PUZZLES['pz.ch3-vent'].config);
check('the vent grid has one or two ways to finish (medium, never ambiguous)', vent.length >= 1 && vent.length <= 2, `${vent.length} ways`);
const answer = (p) => ({ sequence: p.config.sequence, order: p.config.solution, dial: p.config.solution, switches: p.config.solution, cells: p.config.solution, combo: p.config.solution, dots: vent[0] })[p.type];
{
  const P = Object.values(CH3_PUZZLES);
  check('orders: the solution uses every card once', P.filter((p) => p.type === 'order').every((p) => p.config.solution.length === p.config.cards.length && p.config.cards.every((c) => p.config.solution.includes(c.id ?? c))));
  check('dials: one answer per ring, each a real symbol', P.filter((p) => p.type === 'dial').every((p) => p.config.solution.every((s) => s >= 0 && s < 4)));
  check('switches: one answer per switch', P.filter((p) => p.type === 'switches').every((p) => p.config.solution.length === p.config.count));
  check('sequences are longer than Chapter 2\'s (six and seven symbols)', P.filter((p) => p.type === 'sequence').map((p) => p.config.sequence.length).sort().join() === '6,7');
  check('locker 07: the marks under bunk 07 (3 x 5 + 2 = 17), then the bunk', CH3_PUZZLES['pz.ch3-locker'].config.solution === '1707' && /three full groups, then two more/.test(CH3_TEXT.bunk07[0]));
  {
    const map = CH3_PUZZLES['pz.ch3-map'];
    const pz = PuzzleRegistry.withDefaults().create(map, {});
    const ok = pz.validate(map.config.solution);
    const two = pz.validate(['main', 'ward', 'theatre', 'dorm', 'sump']);
    const none = pz.validate(['sump', 'main', 'ward', 'dorm', 'theatre']);
    check('maintenance map: every pipe tag is a step of the solution, one tag per line', map.config.solution.slice(0, -1).every((id, i) => CH3_TEXT.pipes.includes(`${id.toUpperCase()} \u2192 ${map.config.solution[i + 1].toUpperCase()}`)));
    check('maintenance map: start and end are named on the cards, the slots and the pipes (water in / drain)', /water in/.test(map.config.cards.find((c) => c.id === 'main').label) && /drain/.test(map.config.cards.find((c) => c.id === 'sump').label) && map.config.firstLabel === 'WATER IN' && map.config.lastLabel === 'DRAIN' && /SUPPLY IN/.test(CH3_TEXT.pipes.join()) && /DRAIN/.test(CH3_TEXT.pipes.join()));
    check('maintenance map: its own instruction and a note pointing to the journal, for every difficulty', /water flows/.test(map.config.instruction) && ['guided', 'standard', 'expert'].every((d) => /journal/.test(map.config.note[d])));
    check('maintenance map: a wrong order says how many sections from the start are right', ok.status === 'correct' && two.status === 'wrong' && /first 2 are right/.test(two.feedback) && /very first one is already wrong/.test(none.feedback), `${two.feedback} | ${none.feedback}`);
    check('other order puzzles keep their old wording (the easier feedback is opt-in)', Object.values(PUZZLES).filter((p) => p.type === 'order' && p.id !== 'pz.ch3-map').every((p) => !p.config.progress && PuzzleRegistry.withDefaults().create(p, {}).validate([...p.config.solution].reverse()).feedback === 'The records do not reconcile.'));
  }
  check('subject feeds: seven on, only S04 (no record) off', CH3_PUZZLES['pz.ch3-feeds'].config.solution.join('') === '11101111' && /S04 NO RECORD/.test(CH3_TEXT.monitors[0]));
  check('the reset protocol starts with sedation and ends with waking', CH3_PUZZLES['pz.ch3-protocol'].config.solution[0] === 'sedation' && CH3_PUZZLES['pz.ch3-protocol'].config.solution.at(-1) === 'wake');
  check('Subject 08\'s start comes last: it waits for the outcome of Subject 07', CH3_PUZZLES['pz.ch3-s08'].config.solution.at(-1) === 'start' && /OUTCOME OF SUBJECT 07/.test(CH3_TEXT.s08[1]));
}

// ---------------------------------------------------------------- a full play-through with the real managers
function world(storage = new MemoryStorage()) {
  const bus = new EventBus();
  const state = new GameState(bus);
  const lives = new LivesManager({ bus, state });
  const inventory = new InventoryManager({ bus, state, items: ITEMS });
  const journal = new JournalManager({ bus, state, entries: JOURNAL });
  const puzzles = new PuzzleManager({ bus, state, defs: PUZZLES, registry: PuzzleRegistry.withDefaults(), ctx: {} });
  const progress = new RoomProgress({ bus, state, puzzles: PUZZLES, rooms: ROOMS });
  const dialog = new DialogueManager({ bus, state, dialogues: DIALOGUES, journal, stern: true });
  const save = new SaveManager({ bus, state, known: knownIds(), storage, debounceMs: 0 });
  return { bus, state, lives, inventory, journal, puzzles, progress, dialog, save, storage };
}
{
  const w = world();
  const st = w.state;
  const om = new ObjectiveManager({ bus: w.bus, state: st, set: OBJECTIVE_SETS.ward });
  let lockedFirst = true;
  let allCorrect = true;
  for (const a of AREAS) {
    om.setSet(OBJECTIVE_SETS[a]);
    const pz = Object.values(CH3_PUZZLES).filter((p) => p.room === a);
    lockedFirst &&= pz.every((p) => !(p.requires?.flags ?? []).length || w.puzzles.submit(p.id, answer(p)).status === 'locked');
    for (const o of OBJECTIVE_SETS[a].objectives.filter((x) => x.group === 'inspection' && x.required)) st.setFlag(o.flag);
    om.refresh();
    if (!st.getFlag(`room.${a}.inspected`)) console.log(`   ${a} not inspected`);
    for (const p of pz) {
      const res = w.puzzles.submit(p.id, answer(p));
      if (res.status !== 'correct') { allCorrect = false; console.log(`   ${p.id}: ${res.status}`); }
    }
  }
  check('every puzzle stays locked until what it needs has been found', lockedFirst);
  check('the inspection of every room unlocks its door', AREAS.every((a) => st.getFlag(`room.${a}.inspected`)));
  check('every puzzle accepts its answer, and every room is then solved', allCorrect && AREAS.every((a) => st.getFlag(`room.${a}.solved`)));
  check('no life was lost by playing it right', st.lives === 5);
  check('the puzzles\' journal rewards were written', Object.values(CH3_PUZZLES).filter((p) => p.reward?.journal).every((p) => st.journal.includes(p.reward.journal)));
  // The tin box opens with the key from the dormitory (Game handles `uses`); here: the data fits together
  const box = ROOMS.tunnels.interactables.find((i) => i.id === 'tin-box');
  const key = ROOMS.dorm.interactables.find((i) => i.effects?.some((e) => e.id === 'item.s04-key'));
  check('the small key hidden in the dormitory opens the tin box in the tunnels', box.uses.item === 'item.s04-key' && !!key && box.variants[0].requires[0] === box.uses.flag && JOURNAL[box.variants[0].journal]?.optional);
  // Saving in Chapter 3
  st.room = 'control';
  st.narrative.choices['nova.irritation'] = 4;
  w.save.flush();
  const back = world(w.storage).save.load();
  check('a Chapter 3 save loads in its room, with its flags and NOVA\'s irritation count', back.ok && back.progress.room === 'control' && back.progress.flags['room.ward.solved'] && back.progress.narrative.choices['nova.irritation'] === 4);
}

// ---------------------------------------------------------------- Subject 04: more than in Chapter 2
{
  const stash = (a) => ROOMS[a].interactables.filter((i) => /^s04-note-/.test(i.id));
  const ch3Items = Object.values(ITEMS).filter((i) => i.s04 === 'ch3');
  check('twelve hidden things in Chapter 3 (Chapter 2 has eight), two or three per room', ch3Items.length === 12 && AREAS.reduce((n, a) => n + stash(a).length, 0) === 12 && AREAS.every((a) => stash(a).length >= 2 && stash(a).length <= 3));
  check('each appears only once the player stayed in that room (stay.ch3.rN), and is numbered on from Chapter 2', AREAS.every((a, i) => stash(a).every((s) => s.appearsWith === `stay.ch3.r${i + 1}` && s.hidden)) && AREAS.flatMap(stash).map((s) => +s.id.split('-').pop()).sort((x, y) => x - y).join() === '15,16,17,18,19,20,21,22,23,24,25,26');
  check('every Chapter 3 item is hidden exactly once', ch3Items.every((it) => AREAS.flatMap(stash).filter((s) => s.effects.some((e) => e.id === it.id)).length === 1));
  check('three whispers per room (two in Chapter 2)', AREAS.every((a) => ROOMS[a].whispers.length === 3) && ['transfer', 'archive', 'wing'].every((a) => ROOMS[a].whispers.length === 2));
  check('the figure shows itself every 15 to 30 seconds', AREAS.every((a) => ROOMS[a].shadow.absence.join() === '15,30'));
  const scratches = AREAS.map((a) => ROOMS[a].interactables.find((i) => i.id === `scratch-${a}`));
  check('a message scratched into every room, readable without staying', scratches.every((s, i) => s && !s.appearsWith && !s.hidden && s.setsFlag === `s04.scratch.${AREAS[i]}` && JOURNAL[s.journal]?.optional && s.content.lines[0].includes(CH3_SCRATCHES[AREAS[i]])));
  check('the "find what Subject 04 left" task appears after staying', AREAS.every((a, i) => OBJECTIVE_SETS[a].objectives.some((o) => o.flag === `s04.${a}.all` && o.revealedBy === `stay.ch3.r${i + 1}` && !o.required)));
  check('nothing claims Subject 04 was released or left (no invented release record)', !/(Subject 04|S-04|04) (was )?(released|discharged|went home|left the (facility|programme|building))/i.test(JSON.stringify([CH3_ROOMS, CH3_JOURNAL, CH3_DIALOGUES, ITEMS])));
  check('Subject 07\'s past stays vague: the sealed letter is still sealed', !/letter (opens|is open)|you open the letter/i.test(JSON.stringify([CH3_ROOMS, CH3_JOURNAL])));
}

// ---------------------------------------------------------------- NOVA irritated (words and face only)
{
  const dl = Object.values(CH3_DIALOGUES);
  check('every Chapter 3 room has a NOVA conversation with a question about Subject 04', dl.length === 5 && dl.every((d) => Object.values(d.nodes).some((n) => (n.choices ?? []).some((c) => c.topic === 'subjects'))));
  check('her face turns cold, angry or lying for the unwanted questions', dl.every((d) => Object.values(d.nodes).some((n) => ['cold', 'angry'].includes(n.mood))) && dl.every((d) => Object.values(d.nodes).filter((n) => n.mood).every((n) => ['pleased', 'cold', 'angry', 'lie', 'calm'].includes(n.mood))));
  check('every answer leads somewhere, once', dl.every((d) => Object.values(d.nodes).every((n) => (n.choices ?? []).every((c) => typeof c.next === 'string' && d.nodes[c.next]))));

  const st = new GameState(new EventBus());
  const m = new NovaMood(st);
  check('the first question about Subject 04 gets her answer only', m.asked04() === null && m.irritation === 0);
  check('the second and later ones irritate her', m.asked04() === ASKED_LINES[0] && m.asked04() === ASKED_LINES[1] && m.asked04() === ASKED_LINES[2] && m.asked04() === ASKED_LINES[2] && m.irritation === 4);
  check('staring at the glass: irritated lines, in turn', m.stared() === STARE_LINES[0] && m.stared() === STARE_LINES[1] && m.stared() === STARE_LINES[2] && m.stared() === STARE_LINES[0] && m.irritation === 8);

  const st2 = new GameState(new EventBus());
  const lives0 = st2.lives;
  const coins0 = st2.coins;
  const n = new NovaMood(st2);
  const run = (sec, ctx) => { const said = []; for (let t = 0; t < sec; t += 0.5) { const l = n.step(0.5, { roomId: 'ward', active: true, canSpeak: true, ...ctx }); if (l) said.push(l); } return said; };
  check('no remark while the corridor exit is still closed, however long', run(200, { exitOpen: false }).length === 0);
  check('after the exit opens: remarks at 30, 60 and 90 s, then silence', LINGER_AT.join() === '30,60,90' && (() => { const a = run(29, { exitOpen: true }); const b = run(2, { exitOpen: true }); const c = run(30, { exitOpen: true }); const d = run(30, { exitOpen: true }); const e = run(300, { exitOpen: true }); return a.length === 0 && b[0] === LINGER_LINES[0] && c[0] === LINGER_LINES[1] && d[0] === LINGER_LINES[2] && e.length === 0; })());
  check('the time does not count while paused', (() => { const k = new NovaMood(new GameState(new EventBus())); let said = 0; for (let t = 0; t < 100; t += 1) if (k.step(1, { roomId: 'dorm', exitOpen: true, active: false, canSpeak: true })) said++; return said === 0 && k.t === 0; })());
  check('a due remark waits while NOVA cannot speak, then comes', (() => { const k = new NovaMood(new GameState(new EventBus())); for (let t = 0; t < 40; t++) if (k.step(1, { roomId: 'dorm', exitOpen: true, active: true, canSpeak: false })) return false; return k.step(0.1, { roomId: 'dorm', exitOpen: true, active: true, canSpeak: true }) === LINGER_LINES[0]; })());
  check('remarks already made are not repeated after a reload, and each room has its own', (() => { const k = new NovaMood(st2); let w = 0; for (let t = 0; t < 120; t++) if (k.step(1, { roomId: 'ward', exitOpen: true, active: true, canSpeak: true })) w++; let d = 0; for (let t = 0; t < 31; t++) if (k.step(1, { roomId: 'dorm', exitOpen: true, active: true, canSpeak: true })) d++; return w === 0 && d === 1; })());
  check('irritation is counted (hidden) and costs nothing: no lives, no coins', n.irritation === 4 && st2.narrative.choices['nova.irritation'] === 4 && st2.lives === lives0 && st2.coins === coins0);
  check('only Chapter 3 is irritated: Chapters 1 and 2 keep their NOVA', CHAPTERS[0].nova === 'kind' && CHAPTERS[1].nova === 'evasive');

  const src = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  check('Game wires it in: the linger step, the Subject 04 questions, the glass, a new timer per room', /_stepMood\(dt\);/.test(src) && /this\.mood\.asked04\(\)/.test(src) && /this\.mood\.stared\(\)/.test(src) && /this\.mood\.enter\(this\.room\.data\.id\)/.test(src) && /_chapter\.nova === 'irritated'/.test(src));
  check('the "found here" message no longer says Chapter 2', !/Kept for Chapter 2/.test(src) && /Kept for later/.test(src));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log(`${failed} Chapter 3 test(s) FAILED.`);
  process.exit(1);
}
console.log('All Chapter 3 logic tests passed.');
