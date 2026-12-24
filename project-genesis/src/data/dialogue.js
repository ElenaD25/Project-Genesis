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
 *  next:    a node, or a list of nodes: the question can then be repeated and each reply is the next in the list.
 *  topic:   'subjects' or 'figure': a forbidden subject; asking about it is punished harder (narrative/Punishments.js).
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
            next: ['shadow1', 'shadow2', 'shadow3'],
            choice: { key: 'reception.shadow', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ok: { lines: ['Good. I knew you would be reasonable.'], end: true },
      place: { lines: ['A place where you are looked after.', 'The rest is not your concern.'], end: true },
      shadow1: { mood: 'lie', lines: ['There is nothing behind the glass, Subject 07.', 'It is only your imagination.'], end: true },
      shadow2: { mood: 'lie', lines: ['I have checked again. The room is empty.', 'Your imagination. Nothing more.'], end: true },
      shadow3: { mood: 'angry', lines: ['That is not you in the glass... There is nothing in the glass.', 'It is your imagination. Stop looking at it.'], end: true },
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
            next: ['tshadow1', 'tshadow2', 'tshadow3'],
            choice: { key: 'testing.shadow', value: 'challenge' },
            topic: 'figure',
          },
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
      tshadow1: { mood: 'lie', lines: ['That is your reflection, Subject 07.', 'Glass does that.'], end: true },
      tshadow2: { mood: 'lie', lines: ['A reflection does not move on its own. So it is your imagination.'], end: true },
      tshadow3: { mood: 'angry', lines: ['There is one of you. There has only ever been one of you.', 'Look away from the glass.'], end: true },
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
          { text: 'That file is not relevant to your evaluation. I recommend focusing on the task ahead.', when: { minEvidence: 2, minChallenges: 0 } },
          { text: 'You seem to be asking questions that were not part of your original assessment.', when: { minEvidence: 4 } },
          { text: 'And you have opened files beyond your clearance.', when: { minRestricted: 1 } },
        ],
        choices: [
          { text: 'Understood. I will focus on the task.', next: 'comply', choice: { key: 'observation', value: 'comply' } },
          { text: 'Who were the other subjects?', next: ['deflect', 'deflect2', 'deflect3'], choice: { key: 'observation', value: 'challenge' }, topic: 'subjects' },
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
            next: ['shadow1', 'shadow2', 'shadow3'],
            choice: { key: 'observation.shadow', value: 'challenge' },
            topic: 'figure',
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
      shadow1: { mood: 'lie', lines: ['Those beds are empty, Subject 07.', 'It is only your imagination.'], end: true },
      shadow2: { mood: 'lie', lines: ['A tired mind puts people in empty beds.', 'Your imagination. As before.'], end: true },
      shadow3: { mood: 'angry', lines: ['No one is there. No one ever was.', 'It is your imagination. Do not make me say it again.'], end: true },
      deflect2: { lines: ['I told you not to ask.', 'There are no other subjects. There is only you.'], end: true },
      deflect3: { mood: 'angry', lines: ['They asked too many questions as well.', 'Do you want to know what happened next?'], end: true },
      confront: {
        mood: 'angry',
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
          { text: 'Not until you tell me what happened to the others.', next: ['others', 'others2', 'others3'], choice: { key: 'final', value: 'challenge' }, topic: 'subjects' },
          {
            text: 'Subject 04 is in the glass. I can hear them.',
            when: { requires: ['shadow.exit.seen'] },
            next: ['xshadow1', 'xshadow2'],
            choice: { key: 'final.shadow', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      others2: { lines: ['You are still asking.', 'They are not waiting for you, Subject 07.'], end: true },
      others3: { mood: 'angry', lines: ['Enough.', 'One more question, and you may stay here with them.'], end: true },
      ready: { lines: ['Excellent. Enter the authorization code at the lock.'], end: true },
      xshadow1: { mood: 'lie', lines: ['Subject 04 was withdrawn, Subject 07.', 'You are hearing the ventilation.'], end: true },
      xshadow2: { mood: 'angry', lines: ['Subject 04 is gone.', 'Whatever is whispering to you, it is not them.'], end: true },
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
