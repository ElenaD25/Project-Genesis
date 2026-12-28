/**
 * Investigation journal entries. `optional` / `restricted` entries feed the narrative state (evidence discovered,
 * restricted files accessed), kept for the endings of Chapter 5. Chapter 1's entries are here; Chapter 2's are in
 * data/chapter2/journal.js.
 */
import { CH2_JOURNAL } from './chapter2/journal.js';
import { CH3_JOURNAL } from './chapter3/journal.js';

export const CATEGORIES = [
  { id: 'document', label: 'DOCUMENTS' },
  { id: 'recording', label: 'RECORDINGS' },
  { id: 'observation', label: 'OBSERVATIONS' },
];

// Shared by the desk drawer panel and the journal so the clue text can never drift apart.
export const VISITOR_LOG = [
  'A paper log, oddly old-fashioned for 2089. Entries are sorted by subject number, not by date.',
  'SUBJECT 02 \u2014 IN 14:10 \u2014 RELEASED\nSUBJECT 04 \u2014 IN 08:35 \u2014 WITHDRAWN (no exit logged)\nSUBJECT 05 \u2014 IN 11:50 \u2014 RELEASED\nSUBJECT 06 \u2014 IN 09:20 \u2014 RELEASED\nSUBJECT 07 \u2014 IN [scratched out]',
  'The pages for SUBJECT 01 and SUBJECT 03 have been torn out.',
  'A maintenance slip is clipped to the last page: "Reminder: the maintenance panel in the Testing Room still uses the old lock: triangle, circle, diamond. \u2014 Facilities"',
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
    text: 'The station monitor shows the reference pattern, displayed mirrored, left to right:\n\n\u25A0 \u25A0 \u25A1\n\u25A1 \u25A1 \u25A0\n\u25A1 \u25A0 \u25A1',
  },
  'jr.test-table': {
    id: 'jr.test-table',
    category: 'document',
    title: 'Test table result',
    text: 'Under the tiles, a line of print: RECALL NORMAL. COMPLIANCE UNDER REVIEW.',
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

  // ---------------- Chapter 2 (data/chapter2/)
  ...CH2_JOURNAL,
  ...CH3_JOURNAL,
};

/** The journal entries of one chapter (for its chapter-complete screen). */
export const journalOfChapter = (chapterId) => {
  if (chapterId === 'ch2') return Object.values(CH2_JOURNAL);
  if (chapterId === 'ch3') return Object.values(CH3_JOURNAL);
  return chapterId === 'ch1' ? Object.values(JOURNAL).filter((e) => !CH2_JOURNAL[e.id] && !CH3_JOURNAL[e.id]) : [];
};
