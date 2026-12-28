/**
 * Chapter 2 — THE FORGOTTEN SUBJECT: journal entries (same format as data/journal.js).
 *  nova: what NOVA says once the player closes the panel that added this entry (she reacts to the evidence).
 *        Evasive, never threatening: she redirects, plays it down, or calls it a clerical matter.
 *
 * Story rules kept here: Subject 04 is officially WITHDRAWN (repeated recall of a previous cycle) and there is no
 * record of them leaving. No release record exists anywhere. Their identity and where they are now stay unknown.
 * Nothing here says what GENESIS is really for.
 */

// Shared by the panels and the journal so the clue text can never drift apart.
export const CH2_TEXT = {
  protocol: [
    'TRANSFER PROTOCOL \u2014 CORRIDOR B. Every transfer passes four stages, each with its own mark:',
    'REQUEST \u2014 circle.   ESCORT \u2014 triangle.   GATE \u2014 diamond.   SEAL \u2014 square.',
    'A transfer is complete when its record is sealed.',
  ],
  transfer: [
    'TRANSFER RECORD \u2014 SUBJECT 04. The entries are out of order and two have lost their times:',
    '23:58  STATUS AMENDED: TRANSFERRED \u2192 WITHDRAWN\n--:--  GATE B OPENED  [see gate camera]\n06:10  REQUEST FILED\n23:41  DESTINATION CLEARED\n--:--  ESCORT ASSIGNED  [see escort roster]',
    'The terminal refuses to file the record until the entries are in the order they happened.',
  ],
  cabinet: [
    'Inside the cabinet: an escort roster, a maintenance card and a folded note.',
    'ESCORT ROSTER: SUBJECT 04 \u2014 ESCORT ASSIGNED 06:45 \u2014 escort: automated.',
    'MAINTENANCE CARD, CORRIDOR B: "A circuit stays ON only where its lamp still works. The GATE circuit stays OFF until the transfer is filed."',
    'The note, in hurried handwriting: "The destination was not lost. Somebody took it out, on purpose. \u2014 04"',
  ],
  template: [
    'A framed sample, under glass: "GENESIS INTERNAL MEMO \u2014 standard layout."',
    'Fields, in this order: RE \u2014 TO \u2014 FINDING \u2014 ACTION \u2014 NOTE.',
  ],
  servers: [
    'A printout hangs from the server rack: personnel records, day created / day last changed.',
    'S02  03 / 03\nS03  02 / 96\nS04  01 / 140\nS05  20 / 20\nS06  09 / 09\nS07  141 / 141',
  ],
  sensors: [
    'SENSOR LOG \u2014 OBSERVATION WING, last night:',
    'CELL 1: no movement.\nCELL 2: movement 02:14, 02:16, 03:40.\nCELL 3: no movement.\nCELL 4: movement 03:41 (flagged: sensor fault?)',
  ],
};

export const CH2_JOURNAL = {
  // ---------------- Room 1: the Transfer Corridor ----------------
  'jr.ch2-protocol': {
    id: 'jr.ch2-protocol',
    category: 'document',
    title: 'Transfer protocol',
    text: CH2_TEXT.protocol.join('\n\n'),
  },
  'jr.ch2-transfer': {
    id: 'jr.ch2-transfer',
    category: 'document',
    title: 'Transfer record \u2014 Subject 04 (unsorted)',
    text: CH2_TEXT.transfer.join('\n\n'),
  },
  'jr.ch2-windows': {
    id: 'jr.ch2-windows',
    category: 'observation',
    title: 'Corridor B windows',
    text: 'Left (W1, W3): a room left as it was. Dust on the bed, a chair on its side, the lamps above both windows dead.\n\nRight (W2, W4): a room kept clean and ready. The lamps above both windows still glow.',
  },
  'jr.ch2-prepared': {
    id: 'jr.ch2-prepared',
    category: 'observation',
    title: 'The prepared room',
    optional: true,
    text: 'Behind the right-hand windows, the bed is made with fresh sheets. The nameplate on its door reads: SUBJECT 08 \u2014 IN PREPARATION.',
  },
  'jr.ch2-cabinet': {
    id: 'jr.ch2-cabinet',
    category: 'document',
    title: 'Maintenance cabinet',
    text: CH2_TEXT.cabinet.join('\n\n'),
  },
  'jr.ch2-gate': {
    id: 'jr.ch2-gate',
    category: 'observation',
    title: 'Gate camera still',
    text: 'GATE B \u2014 OPENED 07:20.\n\nThe camera still shows the gate standing open and the corridor beyond it empty. Nobody passed through.\n\nIn the window glass behind the gate, something like a reflection. There was nobody there to reflect.',
  },
  'jr.ch2-transfer-filed': {
    id: 'jr.ch2-transfer-filed',
    category: 'document',
    title: 'Transfer log TR-0447',
    nova: 'That was careful work, Subject 07. I know old records can raise questions. You are safe, and we will take things one step at a time.',
    text: 'TRANSFER TR-0447 \u2014 SUBJECT 04 \u2014 STATUS: WITHDRAWN\n06:10 REQUEST FILED\n06:45 ESCORT ASSIGNED\n07:20 GATE B OPENED\n23:41 DESTINATION CLEARED\n23:58 STATUS AMENDED: TRANSFERRED \u2192 WITHDRAWN\n\nDESTINATION: [blank]\n\nThe gate opened and nobody went through it. Sixteen hours later the destination was cleared, and only then was Subject 04 called withdrawn.',
  },
  'jr.ch2-grate-note': {
    id: 'jr.ch2-grate-note',
    category: 'document',
    title: 'Note under the grate',
    optional: true,
    text: 'Taped under a floor grate in the Transfer Corridor, below the dead windows:\n\n"Drawer R, in the archive. The lock wants the day they wrote me out. \u2014 04"',
  },

  // ---------------- Room 2: the Records Archive ----------------
  'jr.ch2-index': {
    id: 'jr.ch2-index',
    category: 'observation',
    title: 'Archive index',
    text: 'The index terminal of the Records Archive retrieves files by their transfer reference (TR- and four digits). Personnel files without a reference are kept in the drawers.',
  },
  'jr.ch2-photos': {
    id: 'jr.ch2-photos',
    category: 'observation',
    title: 'Observation photographs',
    text: 'Photographs pinned in rows, one row per cycle. Three rows are labelled SUBJECT 04: CYCLE 1, CYCLE 2, CYCLE 3.\n\nIn every one of them the face has been scratched out. The labels were left alone.',
  },
  'jr.ch2-personnel': {
    id: 'jr.ch2-personnel',
    category: 'document',
    title: 'Personnel record \u2014 Subject 04',
    text: 'SUBJECT 04\nAdmitted: once. Cycles completed: 1.\nStatus: WITHDRAWN on day 112. Reason: repeated recall of a prior cycle.\nRecord created: day 1. Last changed: day 140.\n\nNo release. No exit. No destination.',
  },
  'jr.s04-file': {
    id: 'jr.s04-file',
    category: 'document',
    title: 'File \u2014 Subject 04',
    optional: true,
    text: 'SUBJECT 04 \u2014 STATUS: WITHDRAWN\nReason: repeated recall of a prior cycle. Access chip S-04 issued on arrival, never returned.\nNOVA note: "Resolved by standard procedure."\n\nThere is no record of Subject 04 leaving the building.\n\nMargin note, handwritten: "Withdrawn? I never left. I hid my chip under the bench so someone could follow me. \u2014 04"',
  },
  'jr.ch2-servers': {
    id: 'jr.ch2-servers',
    category: 'document',
    title: 'Server printout',
    text: CH2_TEXT.servers.join('\n\n'),
  },
  'jr.ch2-template': {
    id: 'jr.ch2-template',
    category: 'document',
    title: 'Sample memo layout',
    text: CH2_TEXT.template.join('\n\n'),
  },
  'jr.ch2-cycle-reports': {
    id: 'jr.ch2-cycle-reports',
    category: 'document',
    title: 'Retrieved file TR-0447',
    text: 'CYCLE REPORTS \u2014 SUBJECT 04\nCYCLE 1: evaluation complete. Memory reset: successful.\nCYCLE 2: evaluation complete. Memory reset: successful.\nCYCLE 3: subject describes cycle 2 in detail. Recall persists after reset.\n\nSession recording: reel index triangle, triangle, square.',
  },
  'jr.ch2-memo': {
    id: 'jr.ch2-memo',
    category: 'document',
    title: 'Reconstructed memo',
    nova: 'These records are incomplete. Their contents should not be interpreted without the appropriate research context.',
    text: 'RE: Subject 04, cycle 3\nTO: NOVA, evaluation control\nFINDING: subject recalls cycle 2 in detail.\nACTION: amend status to WITHDRAWN. Clear the destination.\nNOTE: do not inform subsequent subjects.',
  },
  'jr.ch2-tape': {
    id: 'jr.ch2-tape',
    category: 'recording',
    title: 'Recording \u2014 Subject 04, cycle 3',
    nova: 'Subjects under evaluation often report familiarity. It is a known effect, Subject 07, and it fades.',
    text: 'A tired voice, recorded in a small room:\n\n"I have been in this room before. The chair was on the other side. You moved it."\n\nNOVA: "You have not been here before."\n\n"I remember the number on the door. It was a four then, too. I remember you saying that exact sentence."\n\nThe reel ends. A label on the case: REVIEWED \u2014 AMEND RECORD.',
  },
  'jr.ch2-restricted': {
    id: 'jr.ch2-restricted',
    category: 'document',
    title: 'RESTRICTED \u2014 retention order',
    optional: true,
    restricted: true,
    nova: 'That drawer was sealed for a reason, Subject 07. I would prefer you did not open it again.',
    text: 'GENESIS CORPORATION // RESTRICTED // RETENTION ORDER\n\nSubjects who recall a previous cycle are not to be released.\nThey are to be retained, and removed from every transfer record.\nRecorded status: WITHDRAWN. Location: not to be recorded.\n\nOne line has been added by hand at the bottom: "04 \u2014 retained."',
  },

  // ---------------- Room 3: the Observation Wing ----------------
  'jr.ch2-cells': {
    id: 'jr.ch2-cells',
    category: 'observation',
    title: 'The empty cells',
    text: 'Four glass cells. Only Cell 2 has a nameplate: SUBJECT 04.\n\nThe cells are empty. In Cell 2, the blanket is pushed back, as if someone got up a moment ago.',
  },
  'jr.ch2-sensors': {
    id: 'jr.ch2-sensors',
    category: 'document',
    title: 'Sensor log',
    text: CH2_TEXT.sensors.join('\n\n'),
  },
  'jr.ch2-booth-plate': {
    id: 'jr.ch2-booth-plate',
    category: 'observation',
    title: 'Observation booth',
    text: 'A restricted booth with mirrored glass. The plate beside its keypad: "OPERATOR CODE: the subject of Cell 2, then that subject\u2019s last cycle. Two digits each."',
  },
  'jr.ch2-booth-log': {
    id: 'jr.ch2-booth-log',
    category: 'document',
    title: 'Booth log \u2014 Cell 2',
    nova: 'The log contains a clerical error. Subject 04 was not present.',
    text: 'OBSERVATION BOOTH \u2014 CELL 2\nDay 126: Subject 04 present. Responsive. Asked for the lights to be left on.\nDay 133: Subject 04 present. Asked for Subject 07 by number.\nDay 140: Subject 04 present. Record amended today.\n\nSubject 04 was withdrawn on day 112.',
  },
  'jr.ch2-voice': {
    id: 'jr.ch2-voice',
    category: 'recording',
    title: 'Recording \u2014 distorted voice',
    nova: 'That recording is damaged. Damaged audio produces words that were never spoken.',
    text: 'Under the distortion, a voice. It could be anyone\u2019s.\n\n"...seven. You always stop at this window. Every time.\n\nDo not stop this time.\n\nShe will ask you if you saw me. You did not see me. Not yet."',
  },
  'jr.ch2-compartment': {
    id: 'jr.ch2-compartment',
    category: 'document',
    title: 'Hidden compartment',
    optional: true,
    text: 'Behind the hatch under the booth window, a strip of paper written very small:\n\n"Day 112: written out. Day 126: still here. Day 140: they changed it again. Day 141: they started 07."\n\nBelow it, a pencil line, then nothing more.',
  },
  'jr.ch2-scan': {
    id: 'jr.ch2-scan',
    category: 'observation',
    title: 'Life-sign scan',
    text: 'The full scan of the Observation Wing showed one line for a moment:\n\nSUBJECT 04 \u2014 PRESENCE DETECTED\n\nThen the screen corrected itself: NO ACTIVE SUBJECTS DETECTED.\n\nNOVA: "Your evaluation is becoming increasingly irregular, Subject 07. We will continue."',
  },
};
