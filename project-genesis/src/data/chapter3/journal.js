/**
 * Chapter 3 — THE HIDDEN TRUTH: the texts read in its rooms, and the journal entries they leave.
 *
 * Story rules kept here:
 *  - Subject 07's past stays VAGUE in this chapter. Everything hints that he has been here before (a bed that knows
 *    him, clothes in his size, a note in handwriting like his, a cycle counter that is locked), but nothing says it
 *    outright. The full answer belongs to Chapter 4.
 *  - Subject 04 is never found in person, and there is no release record for them: only what they left, and where
 *    they lived. Their sealed letter stays sealed ("Not yet").
 * The numbers the puzzles need are all here, so the rooms, the puzzles and the tests read the same facts.
 */
export const CH3_TEXT = {
  // ---------------- Room 1: the Recovery Ward
  terminal: [
    'RECOVERY WARD \u2014 WAKE REGISTER (last session)',
    'BED 03 \u2014 woke 06:58.',
    'BED 05 \u2014 woke 06:33.',
    'BEDS 01, 02 \u2014 see the charts at the foot of the beds.',
    'BED 07 \u2014 see chart.',
  ],
  charts: [
    'BED 01 \u2014 woke at lights-on + 41 min. Calm. Asked what day it was.',
    'BED 02 \u2014 woke at lights-on + 55 min. Disoriented.',
    'BED 03 \u2014 see the register.',
  ],
  chart07: [
    'CHART \u2014 BED 07',
    'WOKE: 06:12. Marked in red: EARLY (compare: \u2588\u2588\u2588\u2588).',
    'MEDICATION, top to bottom: SALINE \u00B7 SEDATIVE \u00B7 ANALGESIC (crossed out, replaced by: BLUE CAPSULE) \u00B7 SEDATIVE.',
  ],
  dosage: [
    'WARD BOARD \u2014 LIGHTS ON: 06:00.',
    'MEDICATION MARKS: SEDATIVE \u25CF circle \u00B7 ANALGESIC \u25B2 triangle \u00B7 SALINE \u25A0 square \u00B7 BLUE CAPSULE \u25C6 diamond.',
    'The medicine cabinet opens to a bed\u2019s medication, in the order of its chart.',
  ],

  // ---------------- Room 2: the Dormitory
  rules: [
    'DORMITORY RULES \u2014 LIGHTS OUT 22:00.',
    'A bunk counts as OCCUPIED if it was slept in AND its locker is in use.',
    'A bunk whose locker is RESERVED counts as occupied.',
    'At inspection, the reading lamp is on for every occupied bunk, and off for every other.',
    'Report every mark scratched under your bunk.',
  ],
  log: [
    'WARDEN\u2019S LOGBOOK \u2014 NIGHT REPORT: bunks slept in: 02, 04, 07.',
    'LOCKER CODES (reset every cycle): the number of marks under the bunk, two digits, then the bunk number, two digits.',
  ],
  lockers: ['LOCKERS: 01 VACANT \u00B7 02 VACANT \u00B7 03 VACANT \u00B7 04 IN USE \u00B7 05 VACANT \u00B7 06 VACANT \u00B7 07 IN USE \u00B7 08 RESERVED.'],
  bunk07: ['Under the upper bunk of bunk 07, marks are scratched into the frame in groups of five: three full groups, then two more marks.', 'Somebody counted something, lying exactly where you would lie.'],

  // ---------------- Room 3: the Reset Theatre
  protocol: [
    'RESET PROTOCOL \u2014 6 STEPS',
    '1. SEDATION \u00B7 2. \u2588\u2588\u2588\u2588\u2588\u2588 \u00B7 3. HEADSET \u00B7 4. \u2588\u2588\u2588\u2588\u2588\u2588 \u00B7 5. VERIFICATION \u00B7 6. \u2588\u2588\u2588\u2588\u2588\u2588',
    'Headset, full sweep (as worn, top row first):  \u25A0\u25A1\u25A0\u25A0 / \u25A1\u25A0\u25A0\u25A1 / \u25A0\u25A0\u25A1\u25A0 / \u25A0\u25A1\u25A1\u25A0',
  ],
  console: [
    'CONSOLE \u2014 LAST SESSION',
    'After SEDATION: CAPSULE given. After HEADSET: MEMORY SWEEP. Last step: WAKE. Subject reports nothing.',
    'Sweep: PARTIAL. Rows 2 and 4 of the headset were not used.',
    'Session reel, label printed backwards for the archive: SQUARE \u00B7 TRIANGLE \u00B7 CIRCLE. The terminal takes it the right way round.',
  ],
  chair: ['A reclining chair with straps on the arms and a ring of electrodes above the headrest.', 'The padding is worn in the shape of somebody your size.'],
  dispenser: ['A wall dispenser of blue capsules. The tray holds exactly one dose.', 'A label: "Under the tongue. Observe until swallowed."'],

  // ---------------- Room 4: Cycle Control
  monitors: ['SUBJECT FEEDS (all dark): S01 RETAINED \u00B7 S02 RETAINED \u00B7 S03 WITHDRAWN \u00B7 S04 NO RECORD \u00B7 S05 RETAINED \u00B7 S06 WITHDRAWN \u00B7 S07 ACTIVE \u00B7 S08 IN PREPARATION.'],
  board: [
    'CYCLE BOARD \u2014 FEEDS STAY LIVE FOR EVERY SUBJECT ON SITE.',
    'On site: ACTIVE, RETAINED and IN PREPARATION. WITHDRAWN: see retention order R (retained on site, recorded as WITHDRAWN).',
    'A subject with NO RECORD has no feed.',
    'SUBJECT 07 \u2014 CYCLE: \u2588 (counter locked).',
  ],
  s08: ['SUBJECT 08 \u2014 IN PREPARATION.', 'Bed 08 prepared. Admission letter: drafted. Start: AWAITING THE OUTCOME OF SUBJECT 07.'],
  printer: [
    'Printer slips, out of order:',
    'Day 139: ADMISSION LETTER DRAFTED. \u00B7 Day 128: APPLICATION RECEIVED. \u00B7 START: on the outcome of Subject 07 (no day). \u00B7 Day 141: BED 08 PREPARED. \u00B7 Day 133: SCREENING PASSED.',
  ],

  // ---------------- Room 5: the Service Tunnels
  camp: ['Behind the pipes: a blanket, a crate, a tin cup, a candle burnt to the end.', 'Someone has lived down here for a long time. The blanket is still folded.'],
  drawings: [
    'Pencil drawings on the wall: the building cut open, with a lift going down below everything.',
    'Three valves drawn with symbols, counted from the lift: SQUARE, CIRCLE, TRIANGLE.',
    'A calendar: days 112, 126 and 140. Day 140 is circled twice.',
  ],
  valves: ['VALVE PANEL \u2014 V1, V2, V3.', 'V1 is the valve nearest the camp. The lift is on the other side of the panel.'],
  pipes: [
    'Brass tags wired to the pipes. Each one names where the water comes FROM and where it goes TO:',
    'THEATRE \u2192 SUMP',
    'MAIN \u2192 WARD',
    'DORM \u2192 THEATRE',
    'WARD \u2192 DORM',
    'Stamped on the biggest pipe: MAIN \u2014 SUPPLY IN. On the lowest one, under the floor grate: SUMP \u2014 DRAIN.',
  ],
  lift: ['SERVICE LIFT \u2014 LOWER LEVEL.', 'ACCESS: the day the last record on this level was changed. Three digits.'],
};

// The scratched messages of Subject 04: visible without staying (one per room).
export const CH3_SCRATCHES = {
  ward: 'COUNT THE BEDS. THEN COUNT THEM AGAIN.',
  dorm: 'SHE WILL SAY YOU ARE EARLY. YOU ARE NOT.',
  theatre: 'DO NOT SWALLOW THE BLUE ONE.',
  control: '08 IS ONLY A NUMBER. SO ARE YOU. SO AM I.',
  tunnels: 'KEEP GOING DOWN.',
};

const scratch = (room, title) => ({
  id: `jr.ch3-scratch-${room}`,
  category: 'observation',
  title,
  optional: true,
  text: `Scratched into the wall, low down, in letters you are starting to recognise:\n\n"${CH3_SCRATCHES[room]}"`,
});

export const CH3_JOURNAL = {
  // ---------------- Room 1: the Recovery Ward ----------------
  'jr.ch3-register': { id: 'jr.ch3-register', category: 'document', title: 'Wake register', text: CH3_TEXT.terminal.join('\n') },
  'jr.ch3-charts': { id: 'jr.ch3-charts', category: 'document', title: 'Bed charts 01\u201303', text: CH3_TEXT.charts.join('\n') },
  'jr.ch3-chart07': {
    id: 'jr.ch3-chart07',
    category: 'document',
    title: 'Chart \u2014 bed 07',
    nova: 'Waking early is a good sign, Subject 07. There is nothing to compare it with.',
    text: CH3_TEXT.chart07.join('\n'),
  },
  'jr.ch3-board': { id: 'jr.ch3-board', category: 'document', title: 'Ward board', text: CH3_TEXT.dosage.join('\n') },
  'jr.ch3-wake-order': {
    id: 'jr.ch3-wake-order',
    category: 'document',
    title: 'Wake order',
    text: 'BED 07 06:12 \u00B7 BED 05 06:33 \u00B7 BED 01 06:41 \u00B7 BED 02 06:55 \u00B7 BED 03 06:58\n\nBed 07 woke first. Someone has added in pencil, beside it: "Earlier than last time."',
  },
  'jr.ch3-cabinet': {
    id: 'jr.ch3-cabinet',
    category: 'document',
    title: 'Medicine cabinet',
    text: 'Inside: blister strips of blue capsules, each strip labelled with a bed number. The strip for bed 07 has a second label under the first. The first label has been peeled off.\n\nA card: "BLUE \u2014 REPEAT DOSE. Do not record."',
  },
  'jr.ch3-vitals': {
    id: 'jr.ch3-vitals',
    category: 'recording',
    title: 'Vitals monitor',
    text: 'The monitor kept the last trace of bed 07: the heartbeat of someone asleep, then a jump, as if they had woken up frightened.\n\nThe trace is dated today. The same jump appears at the same minute on an older trace, filed underneath it.',
  },
  'jr.ch3-scratch-ward': scratch('ward', 'Scratches where bed 04 stood'),

  // ---------------- Room 2: the Dormitory ----------------
  'jr.ch3-rules': { id: 'jr.ch3-rules', category: 'document', title: 'Dormitory rules', text: CH3_TEXT.rules.join('\n') },
  'jr.ch3-log': { id: 'jr.ch3-log', category: 'document', title: 'Warden\u2019s logbook', text: CH3_TEXT.log.join('\n') },
  'jr.ch3-lockers': { id: 'jr.ch3-lockers', category: 'observation', title: 'Lockers 01\u201308', text: CH3_TEXT.lockers.join('\n') },
  'jr.ch3-bunk07': { id: 'jr.ch3-bunk07', category: 'observation', title: 'Bunk 07', text: CH3_TEXT.bunk07.join('\n') },
  'jr.ch3-locker07': {
    id: 'jr.ch3-locker07',
    category: 'document',
    title: 'Locker 07',
    nova: 'Standard clothing is issued in every size, Subject 07. It fits you because it was chosen to.',
    text: 'Inside: clothes in exactly your size. A jacket you would have chosen yourself.\n\nIn its pocket, a folded note, in handwriting that looks like yours. It is not signed:\n\n"Do not trust the first answer. Count again."',
  },
  'jr.ch3-lamps': { id: 'jr.ch3-lamps', category: 'observation', title: 'Reading lamps', text: 'Lamps on for bunks 04, 07 and 08.\n\nBunk 04 was slept in last night. Its locker is still in use.' },
  'jr.ch3-scratch-dorm': scratch('dorm', 'Scratches beside bunk 04'),

  // ---------------- Room 3: the Reset Theatre ----------------
  'jr.ch3-protocol': { id: 'jr.ch3-protocol', category: 'document', title: 'Reset protocol', text: CH3_TEXT.protocol.join('\n') },
  'jr.ch3-console': { id: 'jr.ch3-console', category: 'document', title: 'Theatre console', text: CH3_TEXT.console.join('\n') },
  'jr.ch3-chair': { id: 'jr.ch3-chair', category: 'observation', title: 'The reset chair', text: CH3_TEXT.chair.join('\n') },
  'jr.ch3-protocol-full': {
    id: 'jr.ch3-protocol-full',
    category: 'document',
    title: 'Reset protocol, complete',
    nova: 'That is a maintenance procedure, Subject 07. It has nothing to do with you.',
    text: '1. SEDATION \u00B7 2. CAPSULE \u00B7 3. HEADSET \u00B7 4. MEMORY SWEEP \u00B7 5. VERIFICATION \u00B7 6. WAKE\n\nVerification asks one question: "Do you remember being here?" The only accepted answer is no.',
  },
  'jr.ch3-session': {
    id: 'jr.ch3-session',
    category: 'recording',
    title: 'Session reel',
    nova: 'The reel is degraded. Degraded recordings are not evidence.',
    text: 'A voice, too blurred to place:\n\n"I know this ceiling. There is a crack in it shaped like a seven."\nNOVA: "You have never seen this ceiling."\n"Then why do I know where the crack is?"\n\nYou look up. There is a crack in the ceiling.',
  },
  'jr.ch3-scratch-theatre': scratch('theatre', 'Scratches on the chair'),

  // ---------------- Room 4: Cycle Control ----------------
  'jr.ch3-monitors': { id: 'jr.ch3-monitors', category: 'observation', title: 'Subject feeds', text: CH3_TEXT.monitors.join('\n') },
  'jr.ch3-board-cycle': { id: 'jr.ch3-board-cycle', category: 'document', title: 'Cycle board', text: CH3_TEXT.board.join('\n') },
  'jr.ch3-s08': { id: 'jr.ch3-s08', category: 'document', title: 'Subject 08', text: CH3_TEXT.s08.join('\n') },
  'jr.ch3-printer': { id: 'jr.ch3-printer', category: 'document', title: 'Printer slips', text: CH3_TEXT.printer.join('\n') },
  'jr.ch3-feeds': {
    id: 'jr.ch3-feeds',
    category: 'observation',
    title: 'Live feeds',
    nova: 'Retention is a medical decision. You would not understand it, and you do not need to.',
    text: 'Seven screens light up: empty rooms, made beds, a dormitory, a ward. Six subjects are still on site, and one is being prepared.\n\nThe screen for Subject 04 stays dark. For a moment, before it settles, it shows a corridor you have not seen yet.',
  },
  'jr.ch3-s08-order': {
    id: 'jr.ch3-s08-order',
    category: 'document',
    title: 'Preparation of Subject 08',
    text: 'Day 128 APPLICATION RECEIVED \u00B7 Day 133 SCREENING PASSED \u00B7 Day 139 ADMISSION LETTER DRAFTED \u00B7 Day 141 BED 08 PREPARED \u00B7 START: on the outcome of Subject 07.\n\nSubject 08 has been ready since the day you started.',
  },
  'jr.ch3-override': {
    id: 'jr.ch3-override',
    category: 'document',
    title: 'Cycle counter',
    text: 'The override unlocks every counter but one. SUBJECT 07 \u2014 CYCLE: the digit flickers and will not settle.\n\nUnder it, a line of small print: "Counter resets with the subject."',
  },
  'jr.ch3-scratch-control': scratch('control', 'Scratches under the cycle board'),

  // ---------------- Room 5: the Service Tunnels ----------------
  'jr.ch3-camp': { id: 'jr.ch3-camp', category: 'observation', title: 'The camp behind the pipes', text: CH3_TEXT.camp.join('\n') },
  'jr.ch3-drawings': { id: 'jr.ch3-drawings', category: 'observation', title: 'Drawings on the wall', text: CH3_TEXT.drawings.join('\n') },
  'jr.ch3-valves': { id: 'jr.ch3-valves', category: 'document', title: 'Valve panel', text: CH3_TEXT.valves.join('\n') },
  'jr.ch3-pipes': { id: 'jr.ch3-pipes', category: 'document', title: 'Pipe tags', text: CH3_TEXT.pipes.join('\n') },
  'jr.ch3-lift': { id: 'jr.ch3-lift', category: 'document', title: 'Service lift', text: CH3_TEXT.lift.join('\n') },
  'jr.ch3-map': {
    id: 'jr.ch3-map',
    category: 'document',
    title: 'Maintenance map',
    nova: 'That level is not part of your evaluation. It is not part of anything.',
    text: 'MAIN \u2192 WARD \u2192 DORM \u2192 THEATRE \u2192 SUMP\n\nThe map is whole again. Under the sump it shows one more level, which is on no other plan in the building. Beside it, in pencil: "ME".',
  },
  'jr.ch3-box': {
    id: 'jr.ch3-box',
    category: 'document',
    title: 'Subject 04\u2019s box',
    optional: true,
    text: 'The small key opens the tin box under the blanket. Inside, a list in pencil: the numbers 01 to 08, one under the other.\n\nBeside 04: "still here". Beside 07: "again". Beside 08: "not yet".',
  },
  'jr.ch3-scratch-tunnels': scratch('tunnels', 'Scratches on a pipe'),
};
