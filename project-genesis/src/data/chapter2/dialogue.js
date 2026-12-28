/**
 * Chapter 2 — THE FORGOTTEN SUBJECT: NOVA's conversations (same format as data/dialogue.js).
 *
 * In the Transfer Corridor NOVA is still kind and supportive (the room has `novaKind`): she does not answer about
 * Subject 04, but gently, without a cold face. From the Records Archive on she is calm, evasive and subtly defensive. She avoids questions about Subject 04, plays evidence down and
 * steers the player back to the tasks. Her face can turn cold or evasive (mood 'cold' / 'lie'), and a challenged
 * answer gets a short glitch, but she never punishes and never threatens (data/level.js: Chapter 2, punishes off).
 * The answers that need evidence only appear once the player has found it, so she reacts to what was found.
 */
export const CH2_DIALOGUES = {
  // ---------------- Room 1: the Transfer Corridor ----------------
  'dlg.ch2-transfer': {
    id: 'dlg.ch2-transfer',
    speaker: 'NOVA',
    tag: 'INTERCOM // TRANSFER CORRIDOR',
    title: 'NOVA',
    doneFlag: 'dlg.ch2-transfer.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'This corridor connects the evaluation wings, Subject 07. You did very well in the Arrival Wing, and I am right here with you.',
          'Take your time. There is no hurry.',
          { text: 'I see you have been reading the transfer records. You are very thorough.', when: { requires: ['ch2.transfer.read'] } },
        ],
        choices: [
          { text: 'Understood. I will continue.', next: 'ok', choice: { key: 'ch2.transfer', value: 'comply' } },
          {
            text: 'Where was Subject 04 transferred?',
            when: { requires: ['ch2.transfer.read'] },
            next: 'where',
            choice: { key: 'ch2.where', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Somebody cleared the destination on purpose.',
            when: { requires: ['puzzle.pz.ch2-transfer-log.done'] },
            next: 'cleared',
            choice: { key: 'ch2.cleared', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Someone is standing in the sealed rooms.',
            when: { requires: ['shadow.transfer.seen'] },
            next: 'figure',
            choice: { key: 'ch2.transfer.figure', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Thank you, Subject 07. You are doing well. Call me whenever you need me.'], end: true },
      where: {
        mood: 'calm',
        lines: ['I understand why you ask. It is kind of you to wonder about someone you never met.', 'Subject 04 is no longer part of this evaluation, and I cannot say more about it right now. I am sorry.', 'Let us look after you first. One step at a time.'],
        end: true,
      },
      cleared: {
        mood: 'calm',
        lines: ['Old records can be unsettling. You read them very carefully.', 'An empty field does not have to mean something bad happened. Shall we go on together?'],
        end: true,
      },
      figure: {
        mood: 'calm',
        lines: ['Those rooms have been sealed for a long time. Dark glass and corridor lights can play tricks on anyone.', 'You are safe here, Subject 07. I am watching over you.'],
        end: true,
      },
    },
  },

  // ---------------- Room 2: the Records Archive ----------------
  'dlg.ch2-archive': {
    id: 'dlg.ch2-archive',
    speaker: 'NOVA',
    tag: 'TERMINAL // RECORDS ARCHIVE',
    title: 'NOVA',
    doneFlag: 'dlg.ch2-archive.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'The archive is open to you for your tasks, Subject 07. Not every file here concerns you.',
          { text: 'You have been comparing records. I would be careful with that.', when: { requires: ['puzzle.pz.ch2-cycles.done'] } },
        ],
        choices: [
          { text: 'I only need what my tasks require.', next: 'ok', choice: { key: 'ch2.archive', value: 'comply' } },
          {
            text: 'The record says one cycle. The photographs show three.',
            when: { requires: ['ch2.photos.seen', 'ch2.personnel.read'] },
            next: 'cycles',
            choice: { key: 'ch2.cycles', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Subject 04 remembered a previous cycle. It is on the tape.',
            when: { requires: ['puzzle.pz.ch2-tape.done'] },
            next: 'tape',
            choice: { key: 'ch2.tape', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'These records were changed after they were written.',
            when: { requires: ['puzzle.pz.ch2-modified.done'] },
            next: 'changed',
            choice: { key: 'ch2.changed', value: 'challenge' },
            topic: 'subjects',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['That is all I ask.'], end: true },
      cycles: {
        mood: 'cold',
        lines: ['These records are incomplete. Their contents should not be interpreted without the appropriate research context.'],
        end: true,
      },
      tape: {
        mood: 'lie',
        lines: ['Subject 04 is no longer part of this evaluation. I recommend focusing on your assigned objectives.', 'Subjects often feel they have been somewhere before. It is a known effect, and it fades. It is not a memory, Subject 07.'],
        end: true,
      },
      changed: {
        mood: 'cold',
        lines: ['Records are corrected when they are wrong. That is what records are for.', 'Your tasks are waiting.'],
        end: true,
      },
    },
  },

  // ---------------- Room 3: the Observation Wing ----------------
  'dlg.ch2-wing': {
    id: 'dlg.ch2-wing',
    speaker: 'NOVA',
    tag: 'INTERCOM // OBSERVATION WING',
    title: 'NOVA',
    doneFlag: 'dlg.ch2-wing.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'The Observation Wing has not been in use for some time, Subject 07.',
          { text: 'You keep looking at the glass. I have noticed.', when: { requires: ['shadow.wing.seen'] } },
        ],
        choices: [
          { text: 'Then I will finish quickly.', next: 'ok', choice: { key: 'ch2.wing', value: 'comply' } },
          {
            text: 'The booth log says Subject 04 was here after they were withdrawn.',
            when: { requires: ['ch2.booth-log.read'] },
            next: 'log',
            choice: { key: 'ch2.log', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Subject 04 is the one in the glass.',
            when: { requires: ['shadow.wing.seen'] },
            next: 'same',
            choice: { key: 'ch2.same', value: 'challenge' },
            topic: 'figure',
          },
          {
            text: 'The voice on the recording knew me.',
            when: { requires: ['puzzle.pz.ch2-voice.done'] },
            next: 'voice',
            choice: { key: 'ch2.voice', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good.'], end: true },
      log: { mood: 'lie', lines: ['The log contains a clerical error. Subject 04 was not present.'], end: true },
      same: {
        mood: 'cold',
        lines: ['There is no connection between a withdrawn subject and a reflection, Subject 07.', 'I would like you to stop looking for one.'],
        end: true,
      },
      voice: { mood: 'lie', lines: ['That recording is damaged. Damaged audio produces words that were never spoken.'], end: true },
    },
  },
};
