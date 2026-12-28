/**
 * Chapter 2 — THE FORGOTTEN SUBJECT: puzzle definitions (same format as data/puzzles.js).
 *
 * Difficulty (data/level.js): easy, rising to a little medium in the last room, and more investigative than Chapter 1.
 *  Room 1 (Transfer Corridor): easy. A short sequence shown slowly, and a method note on every puzzle.
 *  Room 2 (Records Archive):   easy to medium. Method notes only where a clue comes from another room.
 *  Room 3 (Observation Wing):  a little medium. No method notes, a longer sequence at a quicker speed, and a dots
 *                              board the rules leave only two ways to finish.
 * Most puzzles need two sources put side by side:
 *  - the transfer log needs times from three places in the corridor (terminal, cabinet, gate camera);
 *  - the archive search needs the transfer reference found in the Transfer Corridor (information from a previous room);
 *  - the cycle audit compares the personnel record with the photographs and the retrieved reports;
 *  - the booth code needs the number of cycles worked out in the Records Archive.
 * Puzzles award no digits: Chapter 2 has no exit code. Rewards are journal entries.
 * Optional: pz.ch2-restricted (the restricted drawer, Room 2). Its code is in Subject 04's hidden note (Room 1).
 */
const EASY = { guided: 1000, standard: 850, expert: 650 }; // ms per symbol, Room 1
const MEDIUM = { guided: 900, standard: 750, expert: 550 }; // ms per symbol, Room 3

export const CH2_PUZZLES = {
  // =================================================================== ROOM 1: THE TRANSFER CORRIDOR
  'pz.ch2-cabinet': {
    id: 'pz.ch2-cabinet',
    room: 'transfer',
    type: 'dial',
    mandatory: true,
    title: 'Maintenance cabinet',
    description: 'Four symbol rings lock the maintenance cabinet.',
    trigger: 'maint-cabinet',
    requires: { flags: ['ch2.protocol.read', 'ch2.cabinet.inspected'] },
    lockedMessage: {
      guided: 'The sticker on the lock names four transfer stages. The protocol board in the corridor gives every stage a mark.',
      standard: 'The lock names four stages, not four symbols. Something in this corridor gives each stage a mark.',
      expert: 'Locked.',
    },
    config: {
      symbols: ['diamond', 'triangle', 'circle', 'square'],
      start: [1, 1, 1, 1],
      solution: [0, 2, 3, 1],
      note: { standard: 'Each word on the sticker is a stage on the protocol board. The first word sets the left ring.' },
    },
    reward: {},
    effects: [
      { type: 'setPropColor', id: 'maint-cabinet-lock', color: 0x34f5a1 },
    ],
    hints: [
      'The sticker on the cabinet does not show symbols. It names stages of a transfer.',
      'The protocol board on the left partition gives each transfer stage its own mark.',
      'Translate the sticker word by word: find each stage on the board and note its mark.',
      'Four stages on the sticker, four rings on the lock, in the same order: the first stage sets the first ring.',
      'Your journal (J) keeps the protocol board, so you can compare it with the sticker without walking back.',
    ],
  },

  'pz.ch2-gate': {
    id: 'pz.ch2-gate',
    room: 'transfer',
    type: 'sequence',
    mandatory: true,
    title: 'Gate camera',
    description: 'The gate console replays the last access pattern of Gate B. Repeat it to recover the camera still.',
    trigger: 'gate-console',
    config: { symbols: ['diamond', 'triangle', 'circle', 'square'], sequence: [3, 1, 0, 2], stepMs: EASY, note: { standard: 'Four symbols, all different. Replays are free.' } },
    reward: { journal: 'jr.ch2-gate' },
    effects: [{ type: 'setPropColor', id: 'gate-console-screen', color: 0x34f5a1 }],
    hints: [
      'Replays are free. Watch the whole pattern before you touch anything.',
      'Four symbols, and every one of them is different.',
      'Split it in two: the first two, then the last two.',
      'The pattern begins with the square.',
      'Name the symbols as they light up, and wait until the replay has finished completely.',
    ],
  },

  'pz.ch2-breaker': {
    id: 'pz.ch2-breaker',
    room: 'transfer',
    type: 'switches',
    mandatory: true,
    title: 'Corridor breaker',
    description: 'Restore the circuits of Corridor B. The maintenance card explains which ones stay live.',
    trigger: 'breaker-panel',
    requires: { flags: ['puzzle.pz.ch2-cabinet.done', 'ch2.abandoned.seen', 'ch2.maintained.seen'] },
    lockedMessage: {
      guided: 'The breaker needs the maintenance card from the locked cabinet, and a look through the windows on both sides.',
      standard: 'The breaker needs its maintenance card, and you need to know which lamps still work.',
      expert: 'Unknown circuit state.',
    },
    config: {
      count: 6,
      solution: [0, 1, 0, 1, 1, 0],
      labels: ['W1', 'W2', 'W3', 'W4', 'HALL', 'GATE'],
      note: { standard: 'A window circuit is ON only where the lamp above that window still works. The card in your journal (J) has the rest.' },
    },
    effects: [{ type: 'setPropColor', id: 'breaker-panel-body', color: 0x34f5a1 }],
    reward: {},
    hints: [
      'The card in the maintenance cabinet says when a circuit stays ON. Read it again in your journal (J).',
      'Each window circuit belongs to one window. Its lamp is the small light above that window.',
      'Windows W1 and W3 are on the left, W2 and W4 on the right. Which side still has working lamps?',
      'The corridor\u2019s own lights work. The gate circuit has its own rule on the card.',
      'ON only where a lamp still works, and the gate stays OFF until the transfer is filed.',
    ],
  },

  'pz.ch2-transfer-log': {
    id: 'pz.ch2-transfer-log',
    room: 'transfer',
    type: 'order',
    mandatory: true,
    title: 'Transfer log',
    description: "Subject 04's transfer log has been reordered. Put its five entries back in the order they happened.",
    trigger: 'transfer-terminal',
    requires: { flags: ['ch2.transfer.read', 'puzzle.pz.ch2-cabinet.done', 'puzzle.pz.ch2-gate.done'] },
    lockedMessage: {
      guided: 'Two times are missing from the log. The escort roster is in the maintenance cabinet; the gate time is on the gate camera.',
      standard: 'Two entries have no time. Find them elsewhere in this corridor first.',
      expert: 'Log incomplete.',
    },
    config: {
      cards: [
        { id: 'amended', label: 'STATUS AMENDED' },
        { id: 'gate', label: 'GATE B OPENED' },
        { id: 'request', label: 'REQUEST FILED' },
        { id: 'cleared', label: 'DESTINATION CLEARED' },
        { id: 'escort', label: 'ESCORT ASSIGNED' },
      ],
      solution: ['request', 'escort', 'gate', 'cleared', 'amended'],
      note: { standard: 'Sort by the times, earliest first. Your journal (J) keeps every time you found.' },
    },
    reward: { journal: 'jr.ch2-transfer-filed' },
    effects: [{ type: 'setPropColor', id: 'transfer-terminal-screen', color: 0x34f5a1 }],
    hints: [
      'Sort by the time of each entry, not by what sounds logical.',
      'The terminal gives three times. The escort roster (maintenance cabinet) and the gate camera give the other two.',
      'Write all five times down. Your journal (J) holds every source.',
      'Two entries happened late at night. Compare their minutes carefully: the order may surprise you.',
      'Earliest first. The destination was cleared before the status was amended.',
    ],
  },

  // =================================================================== ROOM 2: THE RECORDS ARCHIVE
  'pz.ch2-archive-search': {
    id: 'pz.ch2-archive-search',
    room: 'archive',
    type: 'combo',
    mandatory: true,
    title: 'Archive search',
    description: 'The index terminal retrieves a file by its transfer reference.',
    trigger: 'index-terminal',
    requires: { flags: ['ch2.index.read'] },
    lockedMessage: 'The index needs a search request first. Read the terminal.',
    config: { solution: '0447', label: 'TRANSFER REF. TR-', note: { standard: 'The transfer reference was in the Transfer Corridor. Your journal (J) kept it.' } },
    reward: { journal: 'jr.ch2-cycle-reports' },
    effects: [
      { type: 'setPropColor', id: 'index-terminal-screen', color: 0x34f5a1 },
      { type: 'slideProp', id: 'report-drawer', delta: [0, 0, 0.45] },
    ],
    hints: [
      'A transfer reference is a number you have already seen, in the room before this one.',
      'The filed transfer log in the Transfer Corridor gave Subject 04\u2019s transfer a reference.',
      'Open your journal (J): the filed transfer log starts with the reference.',
      'The reference has the form TR-, followed by four digits.',
      'Type only the four digits after TR-.',
    ],
  },

  'pz.ch2-memo': {
    id: 'pz.ch2-memo',
    room: 'archive',
    type: 'order',
    mandatory: true,
    title: 'Shredded memo',
    description: 'Five strips of a shredded memo. Put them back in the order the memo was written.',
    trigger: 'memo-table',
    requires: { flags: ['ch2.template.read'] },
    lockedMessage: {
      guided: 'The strips make no sense on their own. A framed sample memo on the wall shows how GENESIS memos are laid out.',
      standard: 'You need to know how these memos are laid out. Look around the archive.',
      expert: 'Insufficient context.',
    },
    config: {
      cards: [
        { id: 'action', label: 'ACTION: amend status to WITHDRAWN. Clear the destination.' },
        { id: 'to', label: 'TO: NOVA, evaluation control' },
        { id: 'note', label: 'NOTE: do not inform subsequent subjects.' },
        { id: 're', label: 'RE: Subject 04, cycle 3' },
        { id: 'finding', label: 'FINDING: subject recalls cycle 2 in detail.' },
      ],
      solution: ['re', 'to', 'finding', 'action', 'note'],
    },
    reward: { journal: 'jr.ch2-memo' },
    effects: [{ type: 'setPropColor', id: 'memo-table-top', color: 0x34f5a1 }],
    hints: [
      'GENESIS memos follow a fixed layout. The framed sample on the wall shows it.',
      'Each strip starts with a field name. Match the field names to the sample.',
      'The sample does not start with TO. Read its first line carefully.',
      'Five fields, five strips: put them in the order the sample lists its fields.',
      'Your journal (J) keeps the sample memo\u2019s layout.',
    ],
  },

  'pz.ch2-modified': {
    id: 'pz.ch2-modified',
    room: 'archive',
    type: 'switches',
    mandatory: true,
    title: 'Integrity check',
    description: 'Flag every personnel record that was changed after it was created.',
    trigger: 'integrity-console',
    requires: { flags: ['ch2.servers.seen'] },
    lockedMessage: 'The check needs the record dates. The server racks print them.',
    config: { count: 6, solution: [0, 1, 1, 0, 0, 0], labels: ['S02', 'S03', 'S04', 'S05', 'S06', 'S07'] },
    effects: [{ type: 'setPropColor', id: 'integrity-screen', color: 0x34f5a1 }],
    reward: {},
    hints: [
      'The server printout gives two days for every record: when it was created and when it was last changed.',
      'A record was changed after creation if the two days differ.',
      'Go through the six records one by one in your journal (J).',
      'Only two records differ. One of them belongs to a subject whose pages were torn out of the visitor log.',
      'Flag exactly the records whose two days are not the same.',
    ],
  },

  'pz.ch2-cycles': {
    id: 'pz.ch2-cycles',
    room: 'archive',
    type: 'choice',
    mandatory: true,
    title: 'Cycle audit',
    description: 'The audit asks one question about Subject 04.',
    trigger: 'cycle-audit',
    requires: { flags: ['ch2.photos.seen', 'ch2.personnel.read', 'puzzle.pz.ch2-archive-search.done'] },
    lockedMessage: {
      guided: 'The audit compares sources: the personnel record, the photographs on the wall and the retrieved cycle reports.',
      standard: 'The audit needs more than one source. Read the record, the photographs and the reports first.',
      expert: 'Sources missing.',
    },
    config: {
      question: 'How many evaluation cycles did Subject 04 actually go through?',
      options: ['ONE', 'TWO', 'THREE'],
      answer: 2,
    },
    effects: [{ type: 'setPropColor', id: 'cycle-audit-panel', color: 0x34f5a1 }],
    reward: {},
    hints: [
      'The personnel record gives one answer. It is not the only source in this room.',
      'Compare the personnel record with the photograph wall and the retrieved cycle reports.',
      'Count the rows of photographs labelled Subject 04.',
      'The cycle reports name the cycle in which Subject 04 remembered the one before.',
      'Trust the sources that agree with each other, not the one that was changed.',
    ],
  },

  'pz.ch2-tape': {
    id: 'pz.ch2-tape',
    room: 'archive',
    type: 'dial',
    mandatory: true,
    title: 'Reel index',
    description: 'The old recording terminal plays a reel once its index is set.',
    trigger: 'tape-terminal',
    requires: { flags: ['puzzle.pz.ch2-archive-search.done'] },
    lockedMessage: 'The terminal wants a reel index. A retrieved file would name it.',
    config: { symbols: ['diamond', 'triangle', 'circle', 'square'], start: [0, 0, 0], solution: [1, 1, 3], note: { standard: 'The retrieved cycle reports name the reel. Read its three symbols left to right.' } },
    reward: { journal: 'jr.ch2-tape' },
    effects: [{ type: 'setPropColor', id: 'tape-terminal-screen', color: 0x34f5a1 }],
    hints: [
      'The retrieved cycle reports mention a reel.',
      'The reel index is written as three symbols.',
      'Open the cycle reports in your journal (J) and find the line about the reel.',
      'Set the rings from left to right in the order the report gives.',
      'Three rings, three symbols, read left to right.',
    ],
  },

  // Optional: the restricted drawer. Its code is in Subject 04's hidden note in the Transfer Corridor.
  'pz.ch2-restricted': {
    id: 'pz.ch2-restricted',
    room: 'archive',
    type: 'combo',
    mandatory: false,
    countsForDifficulty: false,
    title: 'Drawer R',
    description: 'A drawer marked R \u2014 RESTRICTED, with a three-digit lock.',
    trigger: 'restricted-drawer',
    config: { solution: '112', label: 'DAY' },
    reward: { journal: 'jr.ch2-restricted' },
    effects: [
      { type: 'setPropColor', id: 'restricted-drawer-lock', color: 0x34f5a1 },
    ],
    hints: [
      'This drawer is not part of your tasks. Someone wanted you to find a way into it.',
      'The lock asks for a day.',
      'Subject 04 left a note somewhere low, in the Transfer Corridor.',
      'The day Subject 04 was written out is in their personnel record too.',
      'Three digits: the day of the withdrawal.',
    ],
  },

  // =================================================================== ROOM 3: THE OBSERVATION WING
  'pz.ch2-booth': {
    id: 'pz.ch2-booth',
    room: 'wing',
    type: 'combo',
    mandatory: true,
    title: 'Observation booth',
    description: 'The restricted booth asks for an operator code.',
    trigger: 'booth-door',
    requires: { flags: ['ch2.booth.inspected', 'ch2.cells.seen'] },
    lockedMessage: 'The booth wants a code made of things you can see from here. Look into the cells first.',
    config: { solution: '0403', label: 'SUBJECT \u00B7 CYCLE' },
    effects: [
      { type: 'slideProp', id: 'booth-door-panel', delta: [-0.15, 0, 1.3] },
      { type: 'setCollider', id: 'booth-door-panel', enabled: false }, // the player can walk into the booth
      { type: 'setPropColor', id: 'booth-keypad', color: 0x34f5a1 },
    ],
    reward: {},
    hints: [
      'The plate on the booth says how the operator code is built.',
      'Two digits for the subject of Cell 2, two digits for that subject\u2019s last cycle.',
      'The nameplate of Cell 2 gives the subject. The Records Archive told you how many cycles there were.',
      'Write each number with two digits, like 07.',
      'Subject first, then the cycle: four digits.',
    ],
  },

  'pz.ch2-voice': {
    id: 'pz.ch2-voice',
    room: 'wing',
    type: 'sequence',
    mandatory: true,
    title: 'Distorted recording',
    description: 'Repeat the carrier pattern to filter the distortion out of the last recording.',
    trigger: 'voice-console',
    requires: { flags: ['ch2.voice.inspected'] },
    config: { symbols: ['diamond', 'triangle', 'circle', 'square'], sequence: [2, 0, 2, 3, 1, 0], stepMs: MEDIUM },
    reward: { journal: 'jr.ch2-voice' },
    effects: [{ type: 'setPropColor', id: 'voice-console-screen', color: 0x34f5a1 }],
    hints: [
      'Replays are free. The carrier repeats exactly the same way every time.',
      'Six symbols. The first symbol comes back as the third.',
      'Split it into two groups of three.',
      'Name the symbols as they light up. Words are easier to remember than shapes.',
      'Wait for the replay to finish completely before you press the first symbol.',
    ],
  },

  'pz.ch2-grid': {
    id: 'pz.ch2-grid',
    room: 'wing',
    type: 'dots',
    mandatory: true,
    title: 'Sensor grid',
    description: 'The life-sign sensors are disconnected. Route one line through the sensor grid.',
    rules: [
      'Begin at the glowing white ring and end at the solid black dot.',
      'Draw one unbroken line through every dot, each exactly once.',
      'Move only up, down, left or right. No diagonals.',
      'Never join two pink dots directly.',
      'Pass the numbered dots in order: 1, then 2.',
    ],
    trigger: 'sensor-table',
    config: {
      cols: 5,
      rows: 4,
      start: [0, 0],
      end: [4, 3],
      pink: ['2:2', '3:1', '4:1', '2:0', '1:1', '2:3'],
      numbers: ['1:3', '1:2'],
    },
    reward: {},
    effects: [{ type: 'setPropColor', id: 'sensor-table-top', color: 0x34f5a1 }],
    hints: [
      'Corners have only two neighbours. Plan them first.',
      'Dot 1 is on the bottom row and dot 2 is just above it. The line must reach 1 before 2.',
      'From the white ring there is little room: follow the left edge before you turn.',
      'Every pink dot needs a plain dot on both sides of it along the line.',
      'Stuck? Click an earlier dot to go back to it, and try its other neighbour from there.',
    ],
  },

  'pz.ch2-feeds': {
    id: 'pz.ch2-feeds',
    room: 'wing',
    type: 'switches',
    mandatory: true,
    title: 'Monitoring feeds',
    description: 'Switch on the feed of every cell where the sensors logged movement.',
    trigger: 'feed-panel',
    requires: { flags: ['ch2.monitors.read'] },
    lockedMessage: 'The panel needs the sensor log. The monitoring terminals show it.',
    config: { count: 4, solution: [0, 1, 0, 1], labels: ['CELL 1', 'CELL 2', 'CELL 3', 'CELL 4'] },
    effects: [{ type: 'setPropColor', id: 'feed-panel-body', color: 0x34f5a1 }],
    reward: {},
    hints: [
      'The monitoring terminals keep a sensor log for every cell.',
      'A feed stays on only where the log shows movement.',
      'Read the log in your journal (J), cell by cell.',
      'An empty cell can still log movement. Go by the log, not by what you see.',
      'Two cells logged movement.',
    ],
  },

  // The end of the chapter: the life-sign scan (Game._runScan). Completes when the scan has been seen.
  'pz.ch2-presence': {
    id: 'pz.ch2-presence',
    room: 'wing',
    type: 'discovery',
    mandatory: true,
    title: 'Life-sign scan',
    description: 'Run a full life-sign scan of the Observation Wing.',
    completesOnFlag: 'ch2.presence.seen',
    countsForDifficulty: false,
    reward: {},
    hints: [],
  },
};
