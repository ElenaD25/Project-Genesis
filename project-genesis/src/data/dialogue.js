/**
 * Data-driven dialogue (see narrative/DialogueManager.js). Add conversations here; no game logic changes needed.
 *
 *  entry:   list of { when?, node } checked in order; the first match starts the conversation.
 *  hub:     node whose answers are offered again after each reply, so the player can try the others.
 *  node:    { lines: [string | { text, when? }], choices?: [{ text, when?, next?, choice?, sets? }], end?: true }
 *           `mood` sets NOVA's face (calm, pleased, cold, angry, lie); by default it follows the player's answer.
 *           `intro: true` opens with the lines of the object that was used (data/rooms.js) instead of its own.
 *           A node with no choices (or `end`) is a reply: the conversation counts as held from there.
 *  choice:  { key, value } is recorded once in the narrative state. 'comply' is the answer NOVA expects;
 *           'challenge' is not: she reacts coldly, and it counts towards the ending.
 *  next:    the reply node. Every answer can be used once per game: afterwards it stays listed but is unavailable
 *           (flag asked.<dialogue>.<node>.<n>, see narrative/DialogueManager.js). A list of nodes is still accepted:
 *           only its first reply is ever heard.
 *  topic:   'subjects' or 'figure': a forbidden subject. NOVA only punishes it where LEVEL.novaPunishes is on
 *           (not in Chapter 1, where she must come across as kind; see data/level.js).
 *  sets:    flag to raise when this option is taken.
 *  when:    { requires: [flags], unless: [flags], minEvidence, minRestricted, minChallenges }
 *
 * Every line is shown AND spoken: keep lines short, and write only what NOVA would say aloud.
 * Chapter 1: NOVA is kind throughout. She deflects gently and reassures, she never threatens. The player should
 * believe she is on their side. Her faces stay calm or pleased (Game._showDialogue).
 */
import { CH2_DIALOGUES } from './chapter2/dialogue.js';
import { CH3_DIALOGUES } from './chapter3/dialogue.js';

// NOVA notices what the player has been reading (optional evidence), and stays kind about it (Chapter 1)
const NOTICED_FILES = [
  { text: 'That file is not relevant to your evaluation. I recommend focusing on the task ahead. It is kinder to yourself.', when: { minEvidence: 2 } },
  { text: 'You seem to be asking questions that were not part of your original assessment. That is all right. I will answer what I can.', when: { minEvidence: 3 } },
];

export const DIALOGUES = {
  'dlg.reception': {
    id: 'dlg.reception',
    speaker: 'NOVA',
    tag: 'TERMINAL // RECEPTION',
    title: 'NOVA',
    doneFlag: 'dlg.reception.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        intro: true,
        lines: [],
        choices: [
          { text: 'Understood.', next: 'ok', choice: { key: 'reception.brief', value: 'comply' } },
          { text: 'What is this place?', next: 'place', choice: { key: 'reception.place', value: 'challenge' } },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good. I knew we would get along, Subject 07.'], end: true },
      place: { lines: ['A place where you are looked after, Subject 07.', 'I will explain more as we go. One step at a time.'], end: true },
    },
  },

  'dlg.testing-brief': {
    id: 'dlg.testing-brief',
    speaker: 'NOVA',
    tag: 'TERMINAL // TESTING ROOM',
    title: 'NOVA',
    journal: 'jr.test-brief',
    doneFlag: 'dlg.testing-brief.done',
    hub: 'start',
    entry: [{ when: { requires: ['dlg.testing-brief.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'Welcome to the Testing Room, Subject 07.',
          'Several stations need you: panels, a locker, a table and the screens. Look carefully.',
        ],
        choices: [
          { text: 'Understood. I will begin.', next: 'ok', choice: { key: 'testing.brief', value: 'comply' } },
          { text: 'I do not remember arriving here.', next: 'memory', choice: { key: 'testing.brief', value: 'challenge' } },
          { text: 'Who were the other subjects?', when: { requires: ['desk.log.read'] }, next: 'others', choice: { key: 'testing.others', value: 'challenge' }, topic: 'subjects' },
        ],
      },
      ok: { lines: ['Thank you. That is the answer I was hoping for.'], end: true },
      memory: {
        lines: [
          'That is all right. Gaps in your memory are normal after the pod.',
          'They will fill in again. I will help you until they do.',
          { text: 'For now, the tasks will keep your mind busy. That helps.', when: { minEvidence: 1 } },
        ],
        end: true,
      },
      others: {
        lines: [
          'Most of them finished their evaluations and went home. I looked after every one of them.',
          'You do not need to worry about them, Subject 07. Today is about you.',
        ],
        end: true,
      },
      again: { lines: ['Several stations need you. Look carefully.', ...NOTICED_FILES], end: true },
    },
  },

  // ---------------- Chapter 2 (data/chapter2/dialogue.js)
  ...CH2_DIALOGUES,
  ...CH3_DIALOGUES,
};
