/**
 * Data-driven dialogue (see narrative/DialogueManager.js). Add conversations here; no game logic changes needed.
 *
 *  entry:   list of { when?, node } checked in order; the first match starts the conversation.
 *  node:    { lines: [string | { text, when? }], choices?: [{ text, when?, next?, choice?, sets? }], end?: true }
 *           A node with no choices (or `end`) finishes the conversation after its lines.
 *  choice:  { key, value } is recorded once in the narrative state. value 'challenge' counts towards the ending.
 *  sets:    flag to raise when this option is taken.
 *  when:    { requires: [flags], unless: [flags], minEvidence, minRestricted, minChallenges }
 *
 * NOVA's tone shifts with the player's progress: warm and helpful early on, deflecting in the middle,
 * pointed once the player has found things they were not meant to.
 */
export const DIALOGUES = {
  'dlg.testing-brief': {
    id: 'dlg.testing-brief',
    speaker: 'NOVA',
    tag: 'TERMINAL // TESTING ROOM',
    title: 'NOVA',
    journal: 'jr.test-brief',
    doneFlag: 'dlg.testing-brief.done',
    entry: [{ when: { requires: ['dlg.testing-brief.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'Welcome to the Testing Room, Subject 07. Two stations here require your attention: the calibration panel and the maintenance lock.',
          'Please observe your surroundings carefully. Attention to detail is the purpose of this section.',
        ],
        choices: [
          { text: 'Understood. I will begin.', next: 'ok', choice: { key: 'testing.brief', value: 'comply' } },
          { text: 'I do not remember arriving here.', next: 'memory', choice: { key: 'testing.brief', value: 'challenge' } },
        ],
      },
      ok: { lines: ['Thank you. Compliance makes the evaluation faster for everyone.'], end: true },
      memory: {
        lines: [
          'Gaps in your memory of arrival are expected and will resolve.',
          { text: 'I recommend focusing on the task ahead.', when: { minEvidence: 1 } },
        ],
        end: true,
      },
      again: { lines: ['The calibration panel and the maintenance lock are the stations to complete.'], end: true },
    },
  },

  'dlg.observation-intercom': {
    id: 'dlg.observation-intercom',
    speaker: 'NOVA',
    tag: 'INTERCOM // OBSERVATION',
    title: 'NOVA',
    doneFlag: 'dlg.observation-intercom.done',
    entry: [{ when: { requires: ['dlg.observation-intercom.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'Observation protocols are routine. Subjects are monitored for their own safety, Subject 07.',
          { text: 'That file is not relevant to your evaluation. I recommend focusing on the task ahead.', when: { minEvidence: 2, minChallenges: 0 } },
          { text: 'You seem to be asking questions that were not part of your original assessment.', when: { minEvidence: 4 } },
          { text: 'I notice you have accessed files beyond your clearance. That is unusual.', when: { minRestricted: 1 } },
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
      comply: { lines: ['Good. Compliance simplifies the evaluation.'], end: true },
      deflect: {
        lines: [
          'Previous subjects completed their evaluations and were released. Their records are not relevant to yours.',
          { text: 'You may find the cells distressing. I suggest you do not look closely.', when: { requires: ['cells.seen'] } },
        ],
        end: true,
      },
      confront: {
        lines: ['That file is not relevant to your evaluation.', '...You should not have been able to open it, Subject 07.'],
        end: true,
      },
      again: { lines: ['The intercom hums. NOVA has nothing further to add.'], end: true },
    },
  },

  'dlg.exit-final': {
    id: 'dlg.exit-final',
    speaker: 'NOVA',
    tag: 'TERMINAL // EXIT CHAMBER',
    title: 'NOVA',
    doneFlag: 'dlg.exit-final.done',
    entry: [{ when: { requires: ['dlg.exit-final.done'] }, node: 'again' }, { node: 'start' }],
    nodes: {
      start: {
        lines: [
          'You have reached the final stage, Subject 07. Final authorization is required to leave.',
          { text: 'You seem to be asking questions that were not part of your original assessment.', when: { minEvidence: 3 } },
        ],
        choices: [
          { text: 'I am ready. Let us finish this.', next: 'ready', choice: { key: 'final', value: 'comply' } },
          { text: 'Not until you tell me what happened to the others.', next: 'others', choice: { key: 'final', value: 'challenge' } },
        ],
      },
      ready: { lines: ['Excellent. Please enter the authorization code at the lock.'], end: true },
      others: {
        lines: [
          'The others are not part of this evaluation.',
          { text: 'You are very persistent. Others were not.', when: { minEvidence: 3 } },
          { text: 'Please enter the authorization code at the lock.', when: {} },
        ],
        end: true,
      },
      again: { lines: ['Please enter the authorization code at the lock.'], end: true },
    },
  },
};
