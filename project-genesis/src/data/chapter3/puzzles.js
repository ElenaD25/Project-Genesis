/**
 * Chapter 3 — THE HIDDEN TRUTH: puzzle definitions (same format as data/puzzles.js).
 *
 * Difficulty (data/level.js): MEDIUM. Three required puzzles per room, and each one needs two or three sources put
 * side by side, often with a twist the player has to read carefully (a crossed-out line, a label printed backwards,
 * a rule with an exception). Method notes are rare; sequences are longer and quicker. Every puzzle keeps five
 * progressive hints, so none can block the player.
 *  Recovery Ward:   wake order (three sources, two time formats), medicine cabinet (chart + board, a crossed-out
 *                   line), vitals trace (6 symbols, medium speed).
 *  Dormitory:       locker 07 (logbook rule + tally marks), reading lamps (three sources, one exception), vent grid.
 *  Reset Theatre:   reset protocol (poster with gaps + console), headset (pattern minus two rows), session reel
 *                   (a label printed backwards).
 *  Cycle Control:   subject feeds (statuses + the board's rules, WITHDRAWN means still on site), the preparation of
 *                   Subject 08 (dated slips), the override (7 symbols, quick).
 *  Service Tunnels: valves (Subject 04's drawing, counted from the other side), maintenance map (pipe tags),
 *                   the service lift (a day from Chapter 2 and Subject 04's calendar).
 * The facts come from data/chapter3/journal.js (CH3_TEXT). Rewards are journal entries.
 */
const MEDIUM = { guided: 900, standard: 750, expert: 550 }; // ms per symbol
const QUICK = { guided: 800, standard: 650, expert: 500 };
const SYMBOLS = ['diamond', 'triangle', 'circle', 'square'];

export const CH3_PUZZLES = {
  // =================================================================== ROOM 1: THE RECOVERY WARD
  'pz.ch3-wake': {
    id: 'pz.ch3-wake',
    room: 'ward',
    type: 'order',
    mandatory: true,
    title: 'Wake register',
    description: 'The wake register lost its order. Put the five beds back in the order they woke, earliest first.',
    trigger: 'ward-terminal',
    requires: { flags: ['ch3.ward.terminal', 'ch3.ward.charts', 'ch3.ward.chart07', 'ch3.ward.board'] },
    lockedMessage: {
      guided: 'The register gives only two times. The charts at the foot of the beds, chart 07 and the ward board give the rest.',
      standard: 'Not every bed has a time here. Read the charts and the ward board first.',
      expert: 'Register incomplete.',
    },
    config: {
      cards: [
        { id: 'b03', label: 'BED 03' },
        { id: 'b01', label: 'BED 01' },
        { id: 'b07', label: 'BED 07' },
        { id: 'b02', label: 'BED 02' },
        { id: 'b05', label: 'BED 05' },
      ],
      solution: ['b07', 'b05', 'b01', 'b02', 'b03'],
    },
    reward: { journal: 'jr.ch3-wake-order' },
    effects: [{ type: 'setPropColor', id: 'ward-terminal-screen', color: 0x34f5a1 }],
    hints: [
      'Two beds have a clock time in the register. The others are written another way.',
      'The charts of beds 01 and 02 count minutes from lights-on.',
      'The ward board says when the lights come on. Add the minutes to it.',
      'Chart 07 has its own time, marked in red.',
      'Turn every entry into a clock time, then sort: the earliest is barely after six.',
    ],
  },

  'pz.ch3-cabinet': {
    id: 'pz.ch3-cabinet',
    room: 'ward',
    type: 'dial',
    mandatory: true,
    title: 'Medicine cabinet',
    description: 'Four symbol rings lock the medicine cabinet.',
    trigger: 'med-cabinet',
    requires: { flags: ['ch3.ward.chart07', 'ch3.ward.board', 'ch3.ward.cabinet'] },
    lockedMessage: {
      guided: 'The cabinet opens to a bed\u2019s medication. Chart 07 lists the medication; the ward board gives each one a mark.',
      standard: 'The rings want medicines, not symbols. Find a chart and the marks.',
      expert: 'Locked.',
    },
    config: { symbols: SYMBOLS, start: [1, 1, 1, 1], solution: [3, 2, 0, 2] },
    reward: { journal: 'jr.ch3-cabinet' },
    effects: [{ type: 'setPropColor', id: 'med-cabinet-lock', color: 0x34f5a1 }],
    hints: [
      'The ward board says the cabinet opens to a bed\u2019s medication, in the order of its chart.',
      'Only one chart in this ward lists medication: the chart of bed 07.',
      'Translate the chart line by line with the marks on the ward board.',
      'One medicine on the chart was crossed out. Use what replaced it.',
      'Four medicines, four rings, top to bottom: the first ring is the first medicine.',
    ],
  },

  'pz.ch3-vitals': {
    id: 'pz.ch3-vitals',
    room: 'ward',
    type: 'sequence',
    mandatory: true,
    title: 'Vitals trace',
    description: 'The vitals monitor replays the last trace of bed 07. Repeat its pattern to recover it.',
    trigger: 'vitals-monitor',
    requires: { flags: ['ch3.ward.vitals'] },
    config: { symbols: SYMBOLS, sequence: [1, 3, 1, 0, 2, 3], stepMs: MEDIUM },
    reward: { journal: 'jr.ch3-vitals' },
    effects: [{ type: 'setPropColor', id: 'vitals-screen', color: 0x34f5a1 }],
    hints: [
      'Replays are free. Watch the whole trace before you touch anything.',
      'Six symbols. The first one comes back as the third.',
      'Split it into two groups of three.',
      'It begins with the triangle and ends with the square.',
      'Name the symbols as they light up, and wait until the replay has finished.',
    ],
  },

  // =================================================================== ROOM 2: THE DORMITORY
  'pz.ch3-locker': {
    id: 'pz.ch3-locker',
    room: 'dorm',
    type: 'combo',
    mandatory: true,
    title: 'Locker 07',
    description: 'Locker 07 has a four-digit lock.',
    trigger: 'locker-07',
    requires: { flags: ['ch3.dorm.log', 'ch3.dorm.bunk07', 'ch3.dorm.lockers'] },
    lockedMessage: {
      guided: 'The warden\u2019s logbook says how locker codes are made. The marks it counts are under bunk 07.',
      standard: 'Locker codes follow a rule. Somebody wrote it down; the rest is under a bunk.',
      expert: 'Code unknown.',
    },
    config: { solution: '1707', label: 'LOCKER 07' },
    reward: { journal: 'jr.ch3-locker07' },
    effects: [{ type: 'setPropColor', id: 'locker-07-lock', color: 0x34f5a1 }],
    hints: [
      'The warden\u2019s logbook explains how a locker code is built.',
      'Two digits for the marks under the bunk, then two digits for the bunk.',
      'Count the marks under bunk 07: groups of five, and a short group.',
      'Three full groups and two more marks.',
      'Marks first, then the bunk number, each with two digits.',
    ],
  },

  'pz.ch3-lamps': {
    id: 'pz.ch3-lamps',
    room: 'dorm',
    type: 'switches',
    mandatory: true,
    title: 'Reading lamps',
    description: 'Set the reading lamps for inspection: on for every occupied bunk, off for every other.',
    trigger: 'lamp-panel',
    requires: { flags: ['ch3.dorm.rules', 'ch3.dorm.log', 'ch3.dorm.lockers'] },
    lockedMessage: {
      guided: 'The rules say what counts as occupied. The logbook says who slept here; the lockers say which are in use.',
      standard: 'You need the rules, the night report and the lockers.',
      expert: 'Occupancy unknown.',
    },
    config: { count: 8, solution: [0, 0, 0, 1, 0, 0, 1, 1], labels: ['01', '02', '03', '04', '05', '06', '07', '08'] },
    reward: { journal: 'jr.ch3-lamps' },
    effects: [{ type: 'setPropColor', id: 'lamp-panel-body', color: 0x34f5a1 }],
    hints: [
      'A bunk is occupied if it was slept in AND its locker is in use.',
      'The logbook\u2019s night report lists the bunks slept in.',
      'One bunk was slept in, but its locker is vacant. It does not count.',
      'The rules have one exception: a RESERVED locker counts its bunk as occupied.',
      'Three lamps on.',
    ],
  },

  'pz.ch3-vent': {
    id: 'pz.ch3-vent',
    room: 'dorm',
    type: 'dots',
    mandatory: true,
    title: 'Vent grid',
    description: 'The dormitory vents are blocked. Route one line of airflow through the grid.',
    rules: [
      'Begin at the glowing white ring and end at the solid black dot.',
      'Draw one unbroken line through every dot, each exactly once.',
      'Move only up, down, left or right. No diagonals.',
      'Never join two pink dots directly.',
      'Pass the numbered dots in order: 1, then 2.',
    ],
    trigger: 'vent-grille',
    requires: { flags: ['ch3.dorm.vent'] },
    config: { cols: 5, rows: 5, start: [0, 0], end: [4, 4], pink: ['2:0', '0:3', '1:0', '3:2', '0:2', '4:3', '3:3'], numbers: ['1:3', '4:1'] },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'vent-grille', color: 0x34f5a1 }],
    hints: [
      'Corners have only two neighbours. Plan them first.',
      'Dot 1 is low on the left. Reach it early, before you cross to the right.',
      'From the white ring, step right first, then zig-zag down the two left columns.',
      'After dot 1, run along the bottom row before you climb back up.',
      'The last steps come down the right edge to the black dot. Dot 2 is on that edge.',
    ],
  },

  // =================================================================== ROOM 3: THE RESET THEATRE
  'pz.ch3-protocol': {
    id: 'pz.ch3-protocol',
    room: 'theatre',
    type: 'order',
    mandatory: true,
    title: 'Reset protocol',
    description: 'Put the six steps of the reset protocol in order.',
    trigger: 'reset-console',
    requires: { flags: ['ch3.theatre.protocol', 'ch3.theatre.console'] },
    lockedMessage: {
      guided: 'The poster on the left wall has three steps blacked out. The console\u2019s session log mentions them.',
      standard: 'The poster is incomplete. Something in this room recorded the missing steps.',
      expert: 'Protocol incomplete.',
    },
    config: {
      cards: [
        { id: 'verify', label: 'VERIFICATION' },
        { id: 'capsule', label: 'CAPSULE' },
        { id: 'wake', label: 'WAKE' },
        { id: 'sedation', label: 'SEDATION' },
        { id: 'sweep', label: 'MEMORY SWEEP' },
        { id: 'headset', label: 'HEADSET' },
      ],
      solution: ['sedation', 'capsule', 'headset', 'sweep', 'verify', 'wake'],
    },
    reward: { journal: 'jr.ch3-protocol-full' },
    effects: [{ type: 'setPropColor', id: 'reset-console-screen', color: 0x34f5a1 }],
    hints: [
      'The poster keeps steps 1, 3 and 5. The console\u2019s session log fills the gaps.',
      'The log says what came after sedation, and what came after the headset.',
      'The log also names the very last step.',
      'Write the poster\u2019s steps in their places first, then put each missing step after the one the log names.',
      'Sedation, then the capsule. The headset, then the sweep.',
    ],
  },

  'pz.ch3-headset': {
    id: 'pz.ch3-headset',
    room: 'theatre',
    type: 'cells',
    mandatory: true,
    title: 'Headset electrodes',
    description: 'Set the electrodes of the headset the way they were used in the last session.',
    trigger: 'headset-trolley',
    requires: { flags: ['ch3.theatre.protocol', 'ch3.theatre.console'] },
    lockedMessage: {
      guided: 'The poster shows the full sweep. The console says how the last session was different.',
      standard: 'You need the full pattern and what the last session left out.',
      expert: 'No pattern loaded.',
    },
    config: {
      solution: [
        [1, 0, 1, 1],
        [0, 0, 0, 0],
        [1, 1, 0, 1],
        [0, 0, 0, 0],
      ],
    },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'headset-trolley-top', color: 0x34f5a1 }],
    hints: [
      'The poster shows the electrodes of a full sweep, top row first.',
      'The console says the last sweep was partial.',
      'Two rows of the headset were not used. Leave them dark.',
      'Rows 1 and 3 are copied from the poster exactly; rows 2 and 4 stay off.',
      'Your journal (J) keeps the poster pattern and the console log side by side.',
    ],
  },

  'pz.ch3-reel': {
    id: 'pz.ch3-reel',
    room: 'theatre',
    type: 'dial',
    mandatory: true,
    title: 'Session reel',
    description: 'The session terminal plays a reel once its index is set.',
    trigger: 'session-terminal',
    requires: { flags: ['ch3.theatre.console'] },
    lockedMessage: 'The terminal wants a reel index. The console names the reel.',
    config: { symbols: SYMBOLS, start: [0, 0, 0], solution: [2, 1, 3] },
    reward: { journal: 'jr.ch3-session' },
    effects: [{ type: 'setPropColor', id: 'session-terminal-screen', color: 0x34f5a1 }],
    hints: [
      'The console names the session reel.',
      'The reel\u2019s label is printed backwards.',
      'The terminal takes the index the right way round: reverse the label.',
      'The label ends with the circle. That is where the index begins.',
      'Three rings, left to right: the label read from its end.',
    ],
  },

  // =================================================================== ROOM 4: CYCLE CONTROL
  'pz.ch3-feeds': {
    id: 'pz.ch3-feeds',
    room: 'control',
    type: 'switches',
    mandatory: true,
    title: 'Subject feeds',
    description: 'Switch on the feed of every subject still on site.',
    trigger: 'feed-desk',
    requires: { flags: ['ch3.control.monitors', 'ch3.control.board'] },
    lockedMessage: {
      guided: 'The monitor wall gives every subject\u2019s status. The cycle board says which statuses are on site.',
      standard: 'You need the statuses and the rules for the feeds.',
      expert: 'Feeds offline.',
    },
    config: { count: 8, solution: [1, 1, 1, 0, 1, 1, 1, 1], labels: ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08'] },
    reward: { journal: 'jr.ch3-feeds' },
    effects: [{ type: 'setPropColor', id: 'feed-desk-top', color: 0x34f5a1 }, ...[1, 2, 3, 5, 6, 7, 8].map((n) => ({ type: 'setPropColor', id: `monitor-${n}`, color: 0x22d3ee }))],
    hints: [
      'The cycle board says a feed stays live for every subject on site.',
      'ACTIVE, RETAINED and IN PREPARATION are on site.',
      'Read the line about WITHDRAWN carefully: where are withdrawn subjects kept?',
      'Only one status has no feed at all.',
      'Seven feeds on.',
    ],
  },

  'pz.ch3-s08': {
    id: 'pz.ch3-s08',
    room: 'control',
    type: 'order',
    mandatory: true,
    title: 'Preparation of Subject 08',
    description: 'Put the preparation of Subject 08 back in the order it happened.',
    trigger: 's08-screen',
    requires: { flags: ['ch3.control.s08', 'ch3.control.printer'] },
    lockedMessage: {
      guided: 'The screen lists the steps without their days. The printer by the entrance kept a slip for each.',
      standard: 'The steps have no days here. Something printed them.',
      expert: 'Dates missing.',
    },
    config: {
      cards: [
        { id: 'bed', label: 'BED 08 PREPARED' },
        { id: 'start', label: 'START' },
        { id: 'application', label: 'APPLICATION RECEIVED' },
        { id: 'letter', label: 'ADMISSION LETTER DRAFTED' },
        { id: 'screening', label: 'SCREENING PASSED' },
      ],
      solution: ['application', 'screening', 'letter', 'bed', 'start'],
    },
    reward: { journal: 'jr.ch3-s08-order' },
    effects: [{ type: 'setPropColor', id: 's08-screen', color: 0x34f5a1 }],
    hints: [
      'The printer slips give a day for every step but one.',
      'Sort by the day, earliest first.',
      'The step without a day waits for something else to happen.',
      'It waits for the outcome of Subject 07: it comes last.',
      'Days 128, 133, 139, 141, then the start.',
    ],
  },

  'pz.ch3-override': {
    id: 'pz.ch3-override',
    room: 'control',
    type: 'sequence',
    mandatory: true,
    title: 'Counter override',
    description: 'Repeat the override pattern to unlock the cycle counters.',
    trigger: 'override-console',
    requires: { flags: ['ch3.control.override'] },
    config: { symbols: SYMBOLS, sequence: [0, 2, 3, 0, 1, 2, 1], stepMs: QUICK },
    reward: { journal: 'jr.ch3-override' },
    effects: [{ type: 'setPropColor', id: 'override-console-screen', color: 0x34f5a1 }],
    hints: [
      'Replays are free. Seven symbols, a little quicker than before.',
      'The first symbol comes back as the fourth.',
      'Split it: three, then four.',
      'It begins with the diamond and ends with the triangle.',
      'Name the symbols aloud as they light up. Words are easier to keep than shapes.',
    ],
  },

  // =================================================================== ROOM 5: THE SERVICE TUNNELS
  'pz.ch3-valves': {
    id: 'pz.ch3-valves',
    room: 'tunnels',
    type: 'dial',
    mandatory: true,
    title: 'Valves',
    description: 'Three valves feed the lift. Set them as Subject 04 left them in their drawing.',
    trigger: 'valve-panel',
    requires: { flags: ['ch3.tunnels.drawings', 'ch3.tunnels.valves'] },
    lockedMessage: {
      guided: 'Somebody drew the valve settings on the wall by the camp. The panel says which valve is V1.',
      standard: 'The settings are drawn somewhere in this room.',
      expert: 'Settings unknown.',
    },
    config: { symbols: SYMBOLS, start: [0, 0, 0], solution: [1, 2, 3] },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'valve-panel-body', color: 0x34f5a1 }],
    hints: [
      'Subject 04 drew the three valves on the wall by the camp.',
      'The drawing counts the valves from the lift.',
      'The panel counts them from the camp: the other way round.',
      'The valve drawn last is V1.',
      'Read the drawing backwards: V1, V2, V3 on the rings from left to right.',
    ],
  },

  'pz.ch3-map': {
    id: 'pz.ch3-map',
    room: 'tunnels',
    type: 'order',
    mandatory: true,
    title: 'Maintenance map',
    description: 'The maintenance map was torn into five sections, one for each stretch of pipe. Pin them back up in the order the water flows: from where it comes in to where it drains away.',
    trigger: 'map-wall',
    requires: { flags: ['ch3.tunnels.pipes', 'ch3.tunnels.map'] },
    lockedMessage: {
      guided: 'The map follows the pipes. The pipe tags along the wall say where each pipe runs.',
      standard: 'The sections follow the pipes. Read their tags.',
      expert: 'Insufficient context.',
    },
    config: {
      cards: [
        { id: 'dorm', label: 'DORM' },
        { id: 'sump', label: 'SUMP (drain)' },
        { id: 'main', label: 'MAIN (water in)' },
        { id: 'theatre', label: 'THEATRE' },
        { id: 'ward', label: 'WARD' },
      ],
      solution: ['main', 'ward', 'dorm', 'theatre', 'sump'],
      firstLabel: 'WATER IN',
      lastLabel: 'DRAIN',
      instruction: 'Place the sections in the order the water flows, from where it comes in to where it drains. Click a placed section to take it back.',
      note: {
        guided: 'The pipe tags on the wall beside the map are copied into your journal (J). Each tag reads FROM \u2192 TO. Begin with MAIN.',
        standard: 'The pipe tags on the wall beside the map are copied into your journal (J). Each tag reads FROM \u2192 TO.',
        expert: 'The pipe tags are in your journal (J).',
      },
      feedback: { correct: 'The pipes line up. The map is whole.', wrong: 'The pipes do not line up.' },
      progress: true,
    },
    reward: { journal: 'jr.ch3-map' },
    effects: [{ type: 'setPropColor', id: 'map-wall', color: 0x34f5a1 }],
    hints: [
      'Each pipe tag reads FROM \u2192 TO. MAIN is where the water comes in, so it goes first.',
      'MAIN \u2192 WARD: the second section is the ward, the first room of this chapter.',
      'WARD \u2192 DORM, then DORM \u2192 THEATRE. The pipe follows the rooms in the order you walked through them.',
      'The sump is the drain. Nothing leaves it, so it goes last.',
      'MAIN, WARD, DORM, THEATRE, SUMP.',
    ],
  },

  'pz.ch3-lift': {
    id: 'pz.ch3-lift',
    room: 'tunnels',
    type: 'combo',
    mandatory: true,
    title: 'Service lift',
    description: 'The service lift to the lower level asks for a three-digit access code.',
    trigger: 'lift-panel',
    requires: { flags: ['ch3.tunnels.lift', 'ch3.tunnels.drawings'] },
    lockedMessage: {
      guided: 'The lift wants the day a record was last changed. Subject 04\u2019s calendar circles one day; the personnel record from the archive agrees.',
      standard: 'The lift wants a day. You have read it before, and someone here circled it.',
      expert: 'Access denied.',
    },
    config: { solution: '140', label: 'DAY' },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'lift-panel', color: 0x34f5a1 }],
    hints: [
      'The lift asks for the day the last record was changed.',
      'Subject 04\u2019s calendar on the wall circles one day twice.',
      'The personnel record in the Records Archive gave a day it was last changed.',
      'Both sources agree. Your journal (J) kept the personnel record.',
      'Three digits: the day circled twice.',
    ],
  },
};
