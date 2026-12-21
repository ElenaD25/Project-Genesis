/**
 * Data-driven dialogue (see narrative/DialogueManager.js). Add conversations here; no game logic changes needed.
 *
 *  entry:   list of { when?, node } checked in order; the first match starts the conversation.
 *  hub:     node whose answers are offered again after each reply, so the player can try the others.
 *  changed: { comply, challenge } line NOVA says first when an answer contradicts the one already on record.
 *  node:    { lines: [string | { text, when? }], choices?: [{ text, when?, next?, choice?, sets? }], end?: true }
 *           A node with no choices (or `end`) is a reply: the conversation counts as held from there.
 *  choice:  { key, value } is recorded once in the narrative state. 'comply' is the answer NOVA expects;
 *           'challenge' is not: she reacts coldly, and it counts towards the ending.
 *  sets:    flag to raise when this option is taken.
 *  when:    { requires: [flags], unless: [flags], minEvidence, minRestricted, minChallenges }
 *
 * Every line is shown AND spoken: keep lines short, and write only what NOVA would say aloud.
 * NOVA's tone shifts with the player's progress: warm and helpful early on, deflecting in the middle,
 * pointed once the player has found things they were not meant to.
 */
const CHANGED = {
  comply: 'A better answer. But I keep the first one you gave.',
  challenge: 'That is not what you said before. I keep your first answer.',
};

export const DIALOGUES = {
  'dlg.testing-brief': {
    id: 'dlg.testing-brief',
    speaker: 'NOVA',
    tag: 'TERMINAL // TESTING ROOM',
    title: 'NOVA',
    journal: 'jr.test-brief',
    doneFlag: 'dlg.testing-brief.done',
    hub: 'start',
    changed: CHANGED,
    entry: [{ when: { requires: ['dlg.testing-brief.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'Welcome to the Testing Room, Subject 07.',
          'Two stations need you: the calibration panel and the maintenance lock. Look carefully.',
        ],
        choices: [
          { text: 'Understood. I will begin.', next: 'ok', choice: { key: 'testing.brief', value: 'comply' } },
          { text: 'I do not remember arriving here.', next: 'memory', choice: { key: 'testing.brief', value: 'challenge' } },
        ],
      },
      ok: { lines: ['Thank you. That is the answer I was hoping for.'], end: true },
      memory: {
        lines: [
          'That was not one of the expected answers.',
          'Gaps in your memory are normal. They will resolve.',
          { text: 'I recommend focusing on the task ahead.', when: { minEvidence: 1 } },
        ],
        end: true,
      },
      again: { lines: ['Two stations: the calibration panel and the maintenance lock.'], end: true },
    },
  },

  'dlg.observation-intercom': {
    id: 'dlg.observation-intercom',
    speaker: 'NOVA',
    tag: 'INTERCOM // OBSERVATION',
    title: 'NOVA',
    doneFlag: 'dlg.observation-intercom.done',
    hub: 'start',
    changed: CHANGED,
    entry: [{ when: { requires: ['dlg.observation-intercom.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'Subjects are observed for their own safety, Subject 07.',
          { text: 'That file is not relevant to your evaluation. I recommend focusing on the task ahead.', when: { minEvidence: 2, minChallenges: 0 } },
          { text: 'You seem to be asking questions that were not part of your original assessment.', when: { minEvidence: 4 } },
          { text: 'And you have opened files beyond your clearance.', when: { minRestricted: 1 } },
        ],
        choices: [
          { text: 'Understood. I will focus on the task.', next: 'comply', choice: { key: 'observation', value: 'comply' } },
          { text: 'Who were the other subjects?', next: 'deflect', choice: { key: 'observation', value: 'challenge' } },
          {
            text: 'I found a file with my number on it. Explain.',
            when: { minRestricted: 1 },
            next: 'confront',
            choice: { key: 'observation.restricted', value: 'challenge' },
          },
        ],
      },
      comply: { lines: ['Good. Compliance keeps this simple.'], end: true },
      deflect: {
        lines: [
          'They finished. They were released. Do not ask again.',
          { text: 'And do not look too closely at the cells.', when: { requires: ['cells.seen'] } },
        ],
        end: true,
      },
      confront: {
        lines: ['That file does not concern you.', '...You should not have been able to open it, Subject 07.'],
        end: true,
      },
      again: { lines: ['I have nothing to add, Subject 07.'], end: true },
    },
  },

  'dlg.exit-final': {
    id: 'dlg.exit-final',
    speaker: 'NOVA',
    tag: 'TERMINAL // EXIT CHAMBER',
    title: 'NOVA',
    doneFlag: 'dlg.exit-final.done',
    hub: 'start',
    changed: CHANGED,
    entry: [{ when: { requires: ['dlg.exit-final.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'This is the final stage, Subject 07. You need authorization to leave.',
          { text: 'You seem to be asking questions that were not part of your original assessment.', when: { minEvidence: 3 } },
        ],
        choices: [
          { text: 'I am ready. Let us finish this.', next: 'ready', choice: { key: 'final', value: 'comply' } },
          { text: 'Not until you tell me what happened to the others.', next: 'others', choice: { key: 'final', value: 'challenge' } },
        ],
      },
      ready: { lines: ['Excellent. Enter the authorization code at the lock.'], end: true },
      others: {
        lines: [
          'The others are not part of this evaluation.',
          { text: 'You are very persistent. They were not.', when: { minEvidence: 3 } },
          'Enter the code, Subject 07.',
        ],
        end: true,
      },
      again: { lines: ['Enter the authorization code at the lock.'], end: true },
    },
  },
};
