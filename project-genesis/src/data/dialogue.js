/**
 * Data-driven dialogue (see narrative/DialogueManager.js). Add conversations here; no game logic changes needed.
 *
 *  entry:   list of { when?, node } checked in order; the first match starts the conversation.
 *  hub:     node whose answers are offered again after each reply, so the player can try the others.
 *  changed: { comply, challenge } line NOVA says first when an answer contradicts the one already on record.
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
const CHANGED = {
  comply: 'Thank you. I will still keep your first answer, but I am glad you said it.',
  challenge: 'You answered differently before. That is all right. I keep your first answer.',
};

export const DIALOGUES = {
  'dlg.reception': {
    id: 'dlg.reception',
    speaker: 'NOVA',
    tag: 'TERMINAL // RECEPTION',
    title: 'NOVA',
    doneFlag: 'dlg.reception.done',
    hub: 'start',
    changed: CHANGED,
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        intro: true,
        lines: [],
        choices: [
          { text: 'Understood.', next: 'ok', choice: { key: 'reception.brief', value: 'comply' } },
          { text: 'What is this place?', next: 'place', choice: { key: 'reception.place', value: 'challenge' } },
          {
            text: 'There is a shadow behind the glass.',
            when: { requires: ['shadow.reception.seen'] },
            next: 'shadow1',
            choice: { key: 'reception.shadow', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good. I knew we would get along, Subject 07.'], end: true },
      place: { lines: ['A place where you are looked after, Subject 07.', 'I will explain more as we go. One step at a time.'], end: true },
      shadow1: { lines: ['I have checked the room for you. There is no one behind the glass.', 'It is only your imagination, after waking somewhere new. You are safe here.'], end: true },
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
    changed: CHANGED,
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
          {
            text: 'Someone is in the glass. Someone who looks like me.',
            when: { requires: ['shadow.testing.seen'] },
            next: 'tshadow1',
            choice: { key: 'testing.shadow', value: 'challenge' },
            topic: 'figure',
          },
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
      tshadow1: { lines: ['That must have been unsettling. I am sorry.', 'It is your own reflection, Subject 07. Tired eyes and a little imagination give it a life of its own.'], end: true },
      again: { lines: ['Several stations need you. Look carefully.'], end: true },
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
          { text: 'That file is not relevant to your evaluation. I recommend focusing on the task ahead. It is kinder to yourself.', when: { minEvidence: 2, minChallenges: 0 } },
          { text: 'You seem to be asking questions that were not part of your original assessment. That is all right. I will answer what I can.', when: { minEvidence: 4 } },
          { text: 'Some of those files were beyond your clearance. I am not angry. Just be gentle with yourself.', when: { minRestricted: 1 } },
        ],
        choices: [
          { text: 'Understood. I will focus on the task.', next: 'comply', choice: { key: 'observation', value: 'comply' } },
          { text: 'Who were the other subjects?', next: 'deflect', choice: { key: 'observation', value: 'challenge' }, topic: 'subjects' },
          {
            text: 'I found a file with my number on it. Explain.',
            when: { minRestricted: 1 },
            next: 'confront',
            choice: { key: 'observation.restricted', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Someone is standing by the beds.',
            when: { requires: ['shadow.observation.seen'] },
            next: 'shadow1',
            choice: { key: 'observation.shadow', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      comply: { mood: 'pleased', lines: ['Thank you, Subject 07. You are doing very well.'], end: true },
      deflect: {
        lines: [
          'They finished their evaluations and went home. I looked after them too.',
          { text: 'The cells only look sad because they are empty. That is a good sign.', when: { requires: ['cells.seen'] } },
        ],
        end: true,
      },
      shadow1: { lines: ['The beds are empty, Subject 07. I promise.', 'A tired imagination fills empty places with people. Rest when you can.'], end: true },
      confront: {
        lines: ['Numbers are reused here. Seven is simply the next one free.', 'I understand why it frightened you. You are not in any trouble.'],
        end: true,
      },
      again: { lines: ['I am here if you need me, Subject 07.'], end: true },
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
          { text: 'You seem to be asking questions that were not part of your original assessment. Good. A curious mind is a healthy one.', when: { minEvidence: 3 } },
        ],
        choices: [
          { text: 'I am ready. Let us finish this.', next: 'ready', choice: { key: 'final', value: 'comply' } },
          { text: 'Not until you tell me what happened to the others.', next: 'others', choice: { key: 'final', value: 'challenge' }, topic: 'subjects' },
          {
            text: 'Subject 04 is in the glass. I can hear them.',
            when: { requires: ['shadow.exit.seen'] },
            next: 'xshadow1',
            choice: { key: 'final.shadow', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ready: { mood: 'pleased', lines: ['Excellent. Enter the authorization code at the lock.'], end: true },
      xshadow1: { lines: ['Subject 04 left the programme some time ago, Subject 07.', 'The vents carry sounds strangely, and imagination does the rest. Whatever you hear, you are safe with me.'], end: true },
      others: {
        lines: [
          'The others finished, as you are about to. They are fine.',
          { text: 'You care about people you have never met. That is kind of you.', when: { minEvidence: 3 } },
          'Enter the code when you are ready, Subject 07.',
        ],
        end: true,
      },
      again: { lines: ['Enter the authorization code at the lock when you are ready.'], end: true },
    },
  },

  // The end of Chapter 1: the exit is open, and the player looks into the glass once more, hoping to see the figure.
  // For once NOVA does not deny or punish: she has noticed, and she calms them. Nothing here counts towards the ending.
  'dlg.glass-calm': {
    id: 'dlg.glass-calm',
    speaker: 'NOVA',
    tag: 'NOVA // EXIT CHAMBER',
    title: 'NOVA',
    doneFlag: 'nova.glass.calmed',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        mood: 'calm',
        lines: [
          'You are looking into the glass again, Subject 07.',
          'It is all right. After a long evaluation the mind keeps searching for a familiar shape. It is a very human thing to do.',
          'Whatever you hoped to see there, you do not have to keep looking for it.',
        ],
        choices: [
          { text: 'I saw someone in there. More than once.', next: 'saw' },
          { text: 'You are right. I am just tired.', next: 'tired' },
          { text: 'Someone left things behind for me.', when: { requires: ['s6.found'] }, next: 'left' },
        ],
      },
      saw: { mood: 'calm', lines: ['I know. I watched you look for them, room after room.', 'You were never alone in here, Subject 07. You are not alone now.'], end: true },
      tired: { mood: 'pleased', lines: ['Then rest your eyes. The hardest part is behind you.', 'The door is open. Walk through it when you are ready.'], end: true },
      left: { mood: 'calm', lines: ['Then keep them, if they comfort you.', 'Some things are easier to carry than to understand. We will talk about them later.'], end: true },
    },
  },
};
