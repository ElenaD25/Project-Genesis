/**
 * Puzzle definitions (data-driven). Every mandatory puzzle has an id, description, trigger (the interactable
 * that starts it), a validation type, a reward, a completion flag (puzzle.<id>.done) and optional hints.
 *
 *  type:     sequence | order | dial | switches | keypad | discovery   (see puzzles/puzzles/*.js)
 *  requires: { flags: [...], items: [...] }  -> what must be true before the puzzle can start
 *  reward:   { digit, source, item, journal } -> granted exactly once on completion
 *  effects:  one-time world reactions on completion (persisted, replayed after loading a save)
 *  hints:    3 progressive hints (direction -> specific -> strong guidance), free of charge
 */
export const PUZZLES = {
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
    reward: { digit: 4, source: 'POD 07', item: 'item.memory-fragment-1', journal: 'jr.fragment-1' },
    hints: [
      'The counter repeats the same pattern every time. Replays are free, so watch as often as you like.',
      'The pattern is five symbols long. Say them quietly to yourself as they light up.',
      'It begins with the triangle, then the square, and it ends on a square.',
    ],
  },

  'pz.timeline-order': {
    id: 'pz.timeline-order',
    room: 'observation',
    type: 'order',
    mandatory: true,
    title: 'Record verification',
    description: 'The records console asks you to place the subject check-ins in the order they arrived, earliest first.',
    trigger: 'records-console',
    requires: { flags: ['records.read', 'desk.log.read'] },
    lockedMessage: {
      guided: 'Verification needs reference data. The visitor log from the reception desk lists arrival times.',
      standard: 'Verification needs reference data. Look for a record of arrivals.',
      expert: 'Verification unavailable.',
    },
    config: {
      cards: [
        { id: 's02', label: 'SUBJECT 02' },
        { id: 's04', label: 'SUBJECT 04' },
        { id: 's05', label: 'SUBJECT 05' },
        { id: 's06', label: 'SUBJECT 06' },
      ],
      solution: ['s04', 's06', 's05', 's02'],
      note: { guided: 'The arrival times are in your journal, in the visitor log.' },
    },
    reward: { digit: 1, source: 'RECORDS CONSOLE' },
    hints: [
      'The visitor log lists subjects by number, not by time. Compare the arrival times.',
      'Read each subject\u2019s IN time in your journal and sort from earliest to latest.',
      'Subject 04 arrived first. Subject 02 arrived last.',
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
    reward: { digit: 8, source: 'MAINTENANCE PANEL', item: 'item.service-key' },
    effects: [
      { type: 'slideProp', id: 'maint-cover', delta: [0, 0, 0.75] },
      { type: 'setPropColor', id: 'maint-panel', color: 0x34f5a1 },
    ],
    hints: [
      'A note you found earlier mentions the combination for this panel.',
      'The handwritten note in the visitor log names three symbols, in order.',
      'Set the first ring to the triangle. The note gives the other two, left to right.',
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
    reward: { digit: 6, source: 'CALIBRATION PANEL' },
    hints: [
      'The lamp rack on the same wall is not decoration. It shows a state you must reproduce.',
      'A lit lamp means the switch is ON. Count the lamps from the top of the rack.',
      'On, off, on, on, off.',
    ],
  },

  'pz.chip-hunt': {
    id: 'pz.chip-hunt',
    room: 'reception',
    type: 'discovery',
    mandatory: true,
    title: 'Hidden chip',
    description: 'Find the access chip somebody hid in the reception area.',
    completesOnFlag: 'chip.found',
    countsForDifficulty: false,
    reward: { digit: 3, source: 'ACCESS CHIP' },
    hints: [],
  },

  'pz.exit-lock': {
    id: 'pz.exit-lock',
    room: 'exit',
    type: 'keypad',
    mandatory: true,
    exit: true,
    title: 'Exit lock',
    description: 'Enter the five authorization digits in the correct order.',
    trigger: 'exit-lock',
    requires: { flags: ['exit.powered', 'code.complete'] },
    lockedMessage: 'The lock is not ready.',
    config: { length: 5 },
    countsForDifficulty: false,
    reward: {},
    hints: [
      'The code uses the five digits you collected. Their order matters.',
      'A recording in the Observation Room describes the order in which subjects are processed.',
      'Admission, calibration, maintenance, verification, retrieval. Match each stage to where you earned its digit.',
    ],
  },
};
