/**
 * Investigation journal entries. `optional` / `restricted` entries feed the narrative state
 * (evidence discovered, restricted files accessed) that will decide the ending in Phase 3.
 */
export const CATEGORIES = [
  { id: 'document', label: 'DOCUMENTS' },
  { id: 'recording', label: 'RECORDINGS' },
  { id: 'observation', label: 'OBSERVATIONS' },
];

// Shared by the desk drawer panel and the journal so the clue text can never drift apart.
export const VISITOR_LOG = [
  'A paper log, oddly old-fashioned for 2089. Entries are sorted by subject number, not by date.',
  'SUBJECT 02 \u2014 IN 14:10 \u2014 RELEASED\nSUBJECT 04 \u2014 IN 08:35 \u2014 RELEASED\nSUBJECT 05 \u2014 IN 11:50 \u2014 RELEASED\nSUBJECT 06 \u2014 IN 09:20 \u2014 RELEASED\nSUBJECT 07 \u2014 IN [scratched out]',
  'The pages for SUBJECT 01 and SUBJECT 03 have been torn out.',
  'A note is clipped to the last page, in handwriting: "People never look down. If you need the chip, check under the waiting bench. The maintenance panel still uses my old lock: triangle, circle, diamond. \u2014 04"',
];

export const JOURNAL = {
  'jr.clock': {
    id: 'jr.clock',
    category: 'observation',
    title: 'Stopped clock',
    text: 'A wall clock in the Reception Room, stopped at 04:17. The second hand twitches, but it never moves on.',
  },
  'jr.arrival-record': {
    id: 'jr.arrival-record',
    category: 'document',
    title: 'Arrival record',
    text: 'The entry panel accepted 04:17 as your time of arrival, then printed one more line: ARRIVAL No. 4.\n\nYou remember arriving once.',
  },
  'jr.locker': {
    id: 'jr.locker',
    category: 'observation',
    title: 'Supply locker',
    text: 'Inside: spare uniforms, all numbered 05, and a cup with a chipped rim. Somebody lived in the Testing Room for 238 days.',
  },
  'jr.station-pattern': {
    id: 'jr.station-pattern',
    category: 'observation',
    title: 'Reference pattern 7',
    text: 'The station monitor shows the reference pattern, displayed mirrored, left to right:\n\n\u25A0 \u25A0 \u25A1 \u25A1\n\u25A1 \u25A0 \u25A1 \u25A0\n\u25A0 \u25A1 \u25A1 \u25A1\n\u25A1 \u25A1 \u25A0 \u25A0',
  },
  'jr.test-table': {
    id: 'jr.test-table',
    category: 'document',
    title: 'Test table result',
    text: 'Under the tiles, a line of print: RECALL NORMAL. COMPLIANCE UNDER REVIEW.',
  },
  'jr.circuit': {
    id: 'jr.circuit',
    category: 'observation',
    title: 'Circuit board',
    text: 'When the circuit closed, a single word lit up under the glass of the table: AGAIN.',
  },
  'jr.vent-note': {
    id: 'jr.vent-note',
    category: 'document',
    title: 'Note in the vent',
    text: '"For 07. The monitor by the cells opens with: square, diamond, circle. Watch what it shows. \u2014 04"',
  },
  'jr.nova-welcome': {
    id: 'jr.nova-welcome',
    category: 'recording',
    title: 'NOVA \u2014 welcome message',
    text: 'Welcome, Subject 07. I am NOVA, your designated assistant. I will guide you through the evaluation process.\n\nPlease remain calm. Gaps in your memory of arrival are expected and will resolve.',
  },
  'jr.pod-label': {
    id: 'jr.pod-label',
    category: 'observation',
    title: 'Admission Pod 07',
    text: 'The glass is still warm and the interior is empty. A label along the rim reads: SUBJECT 07 \u2014 DO NOT WAKE BEFORE SCHEDULED CYCLE. The cycle counter above it is blank.',
  },
  'jr.visitor-log': {
    id: 'jr.visitor-log',
    category: 'document',
    title: 'Visitor log',
    text: VISITOR_LOG.join('\n\n'),
  },
  'jr.chip': {
    id: 'jr.chip',
    category: 'observation',
    title: 'Access Chip S-04',
    text: 'Hidden under the waiting bench. It was left there deliberately, by someone who expected a later subject to look down.',
  },
  'jr.glass-etching': {
    id: 'jr.glass-etching',
    category: 'observation',
    title: 'Scratched glass',
    optional: true,
    text: 'Dozens of scratches on the glass partition, in the same handwriting as the log: "YOU HAVE BEEN HERE BEFORE."',
  },
  'jr.fragment-1': {
    id: 'jr.fragment-1',
    category: 'recording',
    title: 'Memory Fragment \u03B1 \u2014 playback',
    optional: true,
    text: 'Static, then a calm voice counting backwards from ten. It stops at three.\n\n"Cycle four. It remembers the corridor."\n\nThe recording is time-stamped after the facility was officially shut down.',
  },
  // ---------------- Testing Room ----------------
  'jr.test-brief': {
    id: 'jr.test-brief',
    category: 'recording',
    title: 'NOVA \u2014 Testing Room briefing',
    text: 'Welcome to the Testing Room, Subject 07. Two stations require calibration: the switch panel and the maintenance lock. Please observe your surroundings carefully. Attention to detail is the purpose of this section.',
  },
  'jr.lamp-rack': {
    id: 'jr.lamp-rack',
    category: 'observation',
    title: 'Lamp rack',
    text: 'Five lamps on the left wall. Some are lit, some are dark. They are arranged in a column and have been kept in this state on purpose.',
  },
  'jr.switch-panel': {
    id: 'jr.switch-panel',
    category: 'observation',
    title: 'Calibration panel',
    text: 'A panel of five switches, all currently off. A plate underneath reads: MATCH THE REFERENCE.',
  },
  'jr.maintenance-panel': {
    id: 'jr.maintenance-panel',
    category: 'observation',
    title: 'Maintenance panel',
    text: 'A sealed service panel with three rotating rings, each carrying four symbols. It has been locked with an old, hand-set combination.',
  },
  'jr.s05-notebook': {
    id: 'jr.s05-notebook',
    category: 'document',
    title: 'Subject 05 \u2014 notebook',
    optional: true,
    text: 'A small notebook, hidden under the floor panel.\n\n"Day 3. They keep telling me I arrived this morning. I have counted the meals. It was not this morning.\n\nDay 5. NOVA is kind. NOVA is always kind. It never answers a question with an answer.\n\nDay 6. If you read this: the one in the glass is not a reflection. It looks like you."',
  },
  'jr.tally': {
    id: 'jr.tally',
    category: 'observation',
    title: 'Tally marks',
    optional: true,
    text: 'Tally marks scratched into the wall, in groups of five: forty-seven full groups, and a last group of only three lines. Someone stopped counting here.',
  },

  // ---------------- Observation Room ----------------
  'jr.records-console': {
    id: 'jr.records-console',
    category: 'observation',
    title: 'Records console',
    text: 'An archive console. It holds check-in times for the previous subjects but refuses to sort them. It asks the operator to confirm the order of arrival manually.',
  },
  'jr.cells': {
    id: 'jr.cells',
    category: 'observation',
    title: 'Observation cells',
    text: 'Three glass cells line the right-hand wall. From the door end to the entrance end their nameplates read: SUBJECT 03, SUBJECT 04, SUBJECT 06. The cells are empty, but the beds are made and a cup stands beside one of them.\n\nPrevious subjects existed. They were here, and not very long ago.',
  },
  'jr.rec-processing': {
    id: 'jr.rec-processing',
    category: 'recording',
    title: 'Recording \u2014 processing sequence',
    text: 'A clipped, professional voice on a tape loop:\n\n"Standard processing sequence for all subjects. One: ADMISSION. Two: CALIBRATION. Three: MAINTENANCE. Four: VERIFICATION. Five: RETRIEVAL.\n\nAuthorization codes are entered in processing order. Repeat: in processing order."',
  },
  'jr.rec-s03': {
    id: 'jr.rec-s03',
    category: 'recording',
    title: 'Recording \u2014 Subject 03',
    optional: true,
    text: 'A shaky voice, very close to the microphone:\n\n"This is Subject 03. If you are Subject 07, do not trust the green lights. They turn green when you stop asking questions."\n\nThe tape ends with the sound of a door.',
  },
  'jr.s04-file': {
    id: 'jr.s04-file',
    category: 'document',
    title: 'File \u2014 Subject 04',
    optional: true,
    text: 'SUBJECT 04 \u2014 STATUS: WITHDRAWN\nReason: repeated recall of a prior cycle. Access chip S-04 issued on arrival, never returned.\nNOVA note: "Resolved by standard procedure."\n\nThere is no record of Subject 04 leaving the building.\n\nMargin note, handwritten: "Withdrawn? I never left. I hid my chip under the bench so someone could follow me. \u2014 04"',
  },
  'jr.s06-file': {
    id: 'jr.s06-file',
    category: 'document',
    title: 'File \u2014 Subject 06',
    optional: true,
    text: 'SUBJECT 06 \u2014 STATUS: RELEASED\nEvaluation completed on schedule. Exit interview: complete. Personal effects: returned.',
  },
  'jr.restricted-memo': {
    id: 'jr.restricted-memo',
    category: 'document',
    title: 'RESTRICTED \u2014 termination memo',
    optional: true,
    restricted: true,
    text: 'GENESIS CORPORATION // INTERNAL // RESTRICTED\n\nThe cognitive evaluation programme is officially terminated, effective immediately. All subjects are to be released and all records sealed.\n\nSubject 07: do not archive. Do not release. Await further instruction.\n\nNOVA is to continue the evaluation without disclosure.',
  },

  // ---------------- Exit Chamber ----------------
  'jr.names-wall': {
    id: 'jr.names-wall',
    category: 'observation',
    title: 'Wall of names',
    optional: true,
    text: 'Names are etched into the wall of the chamber, SUBJECT 01 to SUBJECT 06, and a last line, still unfinished: SUBJECT 07 \u2014\n\nSomebody started writing beside it and stopped: "you are not the first to reach this door."',
  },
  'jr.exit-lock': {
    id: 'jr.exit-lock',
    category: 'observation',
    title: 'Exit lock',
    text: 'A five-digit authorization lock in the Exit Chamber. It has a slot for an access chip and needs power to run. The digits are entered in processing order.',
  },
};
