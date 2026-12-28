/**
 * Puzzle definitions (data-driven). Every mandatory puzzle has an id, description, trigger (the interactable
 * that starts it), a validation type, a reward, a completion flag (puzzle.<id>.done) and optional hints.
 *
 *  type:     sequence | order | dial | switches | discovery | combo | choice | cells | dots
 *            (see puzzles/puzzles/*.js)
 *  rules:    lines shown above the puzzle (connect the dots)
 *  requires: { flags: [...], items: [...] }  -> what must be true before the puzzle can start
 *  reward:   { item, journal } -> granted exactly once on completion
 *  effects:  one-time world reactions on completion (persisted, replayed after loading a save)
 *  hints:    progressive hints (direction -> specific -> strong guidance)
 *
 * Difficulty rises by chapter (data/level.js):
 *  CH1_FULL     Chapter 1's puzzles as they were first tuned (the reference the easing is measured against).
 *  PUZZLES      Chapter 1 (THE ARRIVAL, very easy): CH1_FULL made easier by CHAPTER1_EASIER below (short sequences
 *               shown slowly, a small pattern, fewer options, and the method notes shown to everyone), plus
 *               Chapter 2 (THE FORGOTTEN SUBJECT, easy rising to a little medium: data/chapter2/puzzles.js).
 */
import { CH2_PUZZLES } from './chapter2/puzzles.js';
import { CH3_PUZZLES } from './chapter3/puzzles.js';

export { CH2_PUZZLES, CH3_PUZZLES };
export const CH1_FULL = {
  'pz.pod-sequence': {
    id: 'pz.pod-sequence',
    room: 'reception',
    type: 'sequence',
    mandatory: true,
    forgiveFirstWrong: true, // the opening puzzle only: the first wrong symbol is free (see PuzzleManager.submit)
    title: 'Cycle counter',
    description: "Pod 07's cycle counter flashes a pattern. Repeat it on the keypad.",
    trigger: 'pod-07',
    requires: { flags: ['pod.inspected'] },
    lockedMessage: 'The cycle counter is dark. Inspect the pod first.',
    config: {
      symbols: ['diamond', 'triangle', 'circle', 'square'],
      sequence: [1, 3, 0, 2, 3],
      stepMs: { guided: 900, standard: 650, expert: 450 },
    },
    reward: { item: 'item.memory-fragment-1', journal: 'jr.fragment-1' },
    hints: [
      'The counter repeats the same pattern every time. Replays are free, so watch as often as you like.',
      'The pattern is five symbols long. Say them quietly to yourself as they light up.',
      'Split it in two: remember the first three symbols, then the last two.',
      'One symbol lights up twice. Notice where it comes back, and the rest falls into place around it.',
      'Wait until the replay has finished completely, then enter the symbols slowly, one at a time.',
    ],
  },

  'pz.maintenance-dials': {
    id: 'pz.maintenance-dials',
    room: 'testing',
    type: 'dial',
    mandatory: true,
    title: 'Maintenance lock',
    description: 'Rotate the three rings to the correct symbols and engage the lock.',
    trigger: 'maintenance-panel',
    requires: { flags: ['desk.log.read', 'maint.inspected'] },
    lockedMessage: {
      guided: 'The lock needs a combination. Someone wrote it down in the reception area: check the desk log.',
      standard: 'The lock needs a combination. Someone may have written it down.',
      expert: 'Locked.',
    },
    config: {
      symbols: ['diamond', 'triangle', 'circle', 'square'],
      start: [0, 0, 0],
      solution: [1, 2, 0],
    },
    reward: {},
    effects: [
      { type: 'slideProp', id: 'maint-cover', delta: [0, 0, 0.75] },
      { type: 'setPropColor', id: 'maint-panel', color: 0x34f5a1 },
    ],
    hints: [
      'A note you found earlier mentions the combination for this panel.',
      'The handwritten note clipped to the visitor log names three symbols, in order.',
      'Open your journal (J), read that note again, and set the rings to it from left to right.',
      'Each ring turns both ways. Use the arrows under a ring until its symbol matches the note.',
      'The first symbol in the note is for the left ring, the last one for the right ring.',
    ],
  },

  'pz.switch-grid': {
    id: 'pz.switch-grid',
    room: 'testing',
    type: 'switches',
    mandatory: true,
    title: 'Calibration panel',
    description: 'Set the five switches so that they match the lamps on the rack, then confirm.',
    trigger: 'switch-panel',
    requires: { flags: ['lamps.seen', 'switch.inspected'] },
    lockedMessage: {
      guided: 'The panel has five switches. Something on the wall rack shows how they should be set. Look at it first.',
      standard: 'The panel has five switches. Find the reference first.',
      expert: 'Uncalibrated.',
    },
    config: {
      count: 5,
      solution: [1, 0, 1, 1, 0],
      note: { guided: 'A lit lamp means ON. Read the rack from top to bottom.' },
    },
    effects: [{ type: 'setPropColor', id: 'switch-panel-body', color: 0x34f5a1 }],
    reward: {},
    hints: [
      'The lamp rack on the same wall is not decoration. It shows a state you must reproduce.',
      'A lit lamp means the switch is ON. Count the lamps from the top of the rack.',
      'Five lamps, five switches: the top lamp belongs to the first switch on the left, and so on down the rack.',
      'Look only at which lamps are lit, not at their colour. A dark lamp means that switch stays OFF.',
      'Your journal (J) has a copy of the rack, so you can compare it without walking back.',
    ],
  },

  // Reception: the stopped clock
  'pz.arrival-clock': {
    id: 'pz.arrival-clock',
    room: 'reception',
    type: 'combo',
    mandatory: true,
    title: 'Arrival record',
    description: 'The entry panel asks for the time Subject 07 arrived, in hours and minutes.',
    trigger: 'entry-panel',
    requires: { flags: ['clock.seen'] },
    lockedMessage: {
      guided: 'The panel wants a time. A clock on the wall right of the desk stopped at some point. Look at it first.',
      standard: 'The panel wants a time. Something in this room stopped at one.',
      expert: 'Arrival time required.',
    },
    config: { solution: '0417', label: 'HH MM' },
    reward: { journal: 'jr.arrival-record' },
    effects: [{ type: 'setPropColor', id: 'entry-keypad', color: 0x34f5a1 }],
    hints: [
      'Something in this room stopped at the moment you arrived.',
      'A clock hangs on the wall right of the desk. Read where its hands stopped.',
      'The panel wants hours, then minutes: four digits, with a zero in front of a single-digit hour.',
      'The short hand shows the hour. For the long hand, each number on the face is five minutes past the hour.',
      'It was very early in the morning. Your journal (J) kept a note about the clock.',
    ],
  },

  // Testing Room
  'pz.days-lock': {
    id: 'pz.days-lock',
    room: 'testing',
    type: 'combo',
    mandatory: true,
    title: 'Supply locker',
    description: 'A three-digit lock labelled DAYS.',
    trigger: 'supply-locker',
    requires: { flags: ['tally.seen'] },
    lockedMessage: {
      guided: 'The lock counts days. Somebody counted theirs on the entrance wall, near the corner.',
      standard: 'The lock counts days. Someone in this room was counting.',
      expert: 'DAYS: ___',
    },
    config: { solution: '238', label: 'DAYS' },
    reward: { journal: 'jr.locker' },
    effects: [{ type: 'setPropColor', id: 'locker-light', color: 0x34f5a1 }],
    hints: [
      'Someone kept count of their days on a wall of this room.',
      'Read the tally marks on the entrance wall again: full groups of five, and one short group.',
      'Count the full groups, multiply by five, then add the marks of the short group.',
      'Your journal (J) noted how many groups there are when you read the wall.',
      'The lock takes three digits. If your total has a different number of digits, count the groups again.',
    ],
  },

  'pz.station-pattern': {
    id: 'pz.station-pattern',
    room: 'testing',
    type: 'cells',
    mandatory: true,
    title: 'Test table',
    description: 'Light the tiles of the table so that they form the reference pattern.',
    trigger: 'test-grid',
    requires: { flags: ['station.viewed'] },
    lockedMessage: {
      guided: 'The table needs a reference pattern. The monitor on the station in the far right corner shows one.',
      standard: 'The table needs a reference pattern. Find it first.',
      expert: 'No reference loaded.',
    },
    config: {
      solution: [
        [0, 0, 1, 1],
        [1, 0, 1, 0],
        [0, 0, 0, 1],
        [1, 1, 0, 0],
      ],
      note: { guided: 'The monitor said the pattern is shown mirrored, left to right.' },
    },
    reward: { journal: 'jr.test-table' },
    effects: [{ type: 'setPropColor', id: 'test-table-top', color: 0x34f5a1 }],
    hints: [
      'The reference is on the monitor of a station. Read its note too.',
      'The monitor shows the pattern mirrored, left to right.',
      'Work one row at a time: the leftmost tile on the monitor becomes the rightmost tile on the table.',
      'Mirroring keeps each row where it is. The top row stays on top; only left and right swap.',
      'Your journal (J) kept a copy of the monitor pattern, so you can mirror it without walking back.',
    ],
  },

  'pz.memory-station': {
    id: 'pz.memory-station',
    room: 'testing',
    type: 'sequence',
    mandatory: true,
    title: 'Memory station',
    description: 'A standard recall test. Watch the symbols, then repeat them.',
    trigger: 'memory-station',
    config: {
      symbols: ['diamond', 'triangle', 'circle', 'square'],
      sequence: [2, 0, 3, 3, 1, 0],
      stepMs: { guided: 900, standard: 650, expert: 450 },
    },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'station-0-ring', color: 0x34f5a1 }],
    hints: [
      'Replays are free. Watch as often as you need to.',
      'The pattern is six symbols long, and one symbol appears twice in a row.',
      'Split it into two groups of three and repeat each group in your head.',
      'Name the symbols as they light up. Words are easier to remember than shapes.',
      'Wait for the replay to finish completely before you press the first symbol.',
    ],
  },

  'pz.number-series': {
    id: 'pz.number-series',
    room: 'testing',
    type: 'choice',
    mandatory: true,
    title: 'Aptitude screen',
    description: 'A question from the cognitive battery.',
    trigger: 'aptitude-screen',
    config: {
      question: 'Which number comes next?   2,  3,  5,  9,  17,  ?',
      options: ['25', '31', '33', '34'],
      answer: 2,
    },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'aptitude-screen-display', color: 0x34f5a1 }],
    hints: [
      'Look at how much each number grows.',
      'Write down the difference between each pair of neighbouring numbers.',
      'The differences follow a pattern of their own. Find it, and continue it by one step.',
      'Compare each difference with the one before it: what happens to it every time?',
      'Work out the next difference, then add it to the last number on the screen.',
    ],
  },

};

/**
 * How Chapter 1 differs from CH1_FULL. Only what is listed changes; `config` is merged key by key.
 * Clues in the rooms stay valid: every easier answer is still the one the room points to.
 */
const SLOW = { guided: 1100, standard: 950, expert: 750 }; // ms per symbol (was 900 / 650 / 450)
export const CHAPTER1_EASIER = {
  'pz.pod-sequence': {
    config: { sequence: [1, 3, 0], stepMs: SLOW, note: { standard: 'Three symbols. Replays are free: watch as often as you like.' } },
    hints: [
      'The counter repeats the same pattern every time. Replays are free, so watch as often as you like.',
      'The pattern is only three symbols long. Say them quietly to yourself as they light up.',
      'Remember the first symbol, then the two that follow it.',
      'Name each symbol as it lights up. Words are easier to remember than shapes.',
      'Wait until the replay has finished completely, then enter the symbols slowly, one at a time.',
    ],
  },
  'pz.memory-station': {
    config: { sequence: [2, 0, 3], stepMs: SLOW, note: { standard: 'Three symbols, all different. Replays are free.' } },
    hints: [
      'Replays are free. Watch as often as you need to.',
      'The pattern is three symbols long, and every symbol is different.',
      'Remember the first symbol, then the two that follow it.',
      'Name the symbols as they light up. Words are easier to remember than shapes.',
      'Wait for the replay to finish completely before you press the first symbol.',
    ],
  },
  'pz.number-series': {
    config: { question: 'Which number comes next?   2,  4,  8,  16,  ?', options: ['24', '32', '36'], answer: 1 },
    hints: [
      'Look at how each number relates to the one before it.',
      'Compare the first two numbers, then the next two. Is it the same step each time?',
      'Adding the same amount does not keep working. Try multiplying instead.',
      'Find the one operation that turns each number into the next one.',
      'Check your idea on every pair on the screen, then apply it to the last number.',
    ],
  },
  // Method notes for everyone (they say how to read the clue, never what the answer is)
  'pz.maintenance-dials': { config: { note: { standard: 'The combination is in a handwritten note you found. Your journal (J) keeps it.' } } },
  'pz.days-lock': { config: { note: { standard: 'Count the full groups of five first, then add the short group.' } } },
  'pz.arrival-clock': { config: { note: { standard: 'Four digits: the hour first, then the minutes.' } } },
  // A small 3 x 3 pattern instead of 4 x 4 (the station monitor shows it mirrored, data/rooms.js STATION_PATTERN)
  'pz.station-pattern': {
    config: {
      solution: [
        [0, 1, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      note: { standard: 'The monitor shows the pattern mirrored: the left column there is the right column here.' },
    },
    hints: [
      'The reference is on the monitor of a station. Read its note too.',
      'The monitor shows the pattern mirrored, left to right.',
      'Work one row at a time: the leftmost tile on the monitor becomes the rightmost tile on the table.',
      'Mirroring keeps each row where it is. The top row stays on top; only left and right swap.',
      'Your journal (J) kept a copy of the monitor pattern, so you can mirror it without walking back.',
    ],
  },
};

/** Chapter 1 puzzles: CH1_FULL with CHAPTER1_EASIER applied. Every guided-only note is shown to everyone too. */
function easier(base, changes) {
  const out = {};
  for (const [id, def] of Object.entries(base)) {
    const ch = changes[id] ?? {};
    const config = def.config ? { ...def.config, ...(ch.config ?? {}) } : def.config;
    if (config?.note || def.config?.note) {
      const note = { ...(def.config?.note ?? {}), ...(ch.config?.note ?? {}) };
      if (note.guided && !note.standard) note.standard = note.guided;
      if (note.standard && !note.guided) note.guided = note.standard;
      config.note = note;
    }
    out[id] = { ...def, ...ch, ...(config ? { config } : {}) };
  }
  return out;
}
export const PUZZLES = { ...easier(CH1_FULL, CHAPTER1_EASIER), ...CH2_PUZZLES, ...CH3_PUZZLES };
