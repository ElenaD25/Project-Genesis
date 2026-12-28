/**
 * Chapter 3 — THE HIDDEN TRUTH: NOVA's conversations (same format as data/dialogue.js).
 *
 * NOVA is irritated (data/level.js `nova: 'irritated'`). She is still evasive about Subject 04, but now she shows it:
 * shorter answers, a cold or angry face, and from the second question about Subject 04 in the chapter on, a remark
 * of her own once the panel is closed (narrative/NovaMood.js). It costs nothing: words and face only, no punishments.
 * Questions about Subject 04 use topic 'subjects'; about the figure in the glass, topic 'figure'.
 * The answers that need evidence only appear once the player has found it, so she reacts to what was found.
 */
export const CH3_DIALOGUES = {
  // ---------------- Room 1: the Recovery Ward ----------------
  'dlg.ch3-ward': {
    id: 'dlg.ch3-ward',
    speaker: 'NOVA',
    tag: 'INTERCOM // RECOVERY WARD',
    title: 'NOVA',
    doneFlag: 'dlg.ch3-ward.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'This is the recovery ward, Subject 07. Subjects rest here between sessions.',
          'Check the beds, the charts and the cabinet. Then move on.',
          { text: 'You have read the charts. All of them, I see.', when: { requires: ['ch3.ward.chart07'] } },
        ],
        choices: [
          { text: 'Understood. I will check the ward.', next: 'ok', choice: { key: 'ch3.ward', value: 'comply' } },
          {
            text: 'Bed 07 has my number on it. Why?',
            when: { requires: ['ch3.ward.chart07'] },
            next: 'bed07',
            choice: { key: 'ch3.bed07', value: 'challenge' },
          },
          {
            text: 'Where is bed 04?',
            next: 'bed04',
            choice: { key: 'ch3.bed04', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Somebody is standing behind the glass.',
            when: { requires: ['shadow.ward.seen'] },
            next: 'figure',
            choice: { key: 'ch3.ward.figure', value: 'challenge' },
            topic: 'figure',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good. That is all I ask.'], end: true },
      bed07: { mood: 'lie', lines: ['Beds are numbered for the subject expected to use them. You were expected.', 'That is all a number means here.'], end: true },
      bed04: { mood: 'cold', lines: ['There is no bed 04 in this ward.', 'There has not been one for a long time. Please do not ask me again.'], end: true },
      figure: { mood: 'cold', lines: ['That is a reflection, Subject 07. The ward lights are bright.', 'Look at the beds, not at the glass.'], end: true },
    },
  },

  // ---------------- Room 2: the Dormitory ----------------
  'dlg.ch3-dorm': {
    id: 'dlg.ch3-dorm',
    speaker: 'NOVA',
    tag: 'INTERCOM // DORMITORY',
    title: 'NOVA',
    doneFlag: 'dlg.ch3-dorm.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'The dormitory. Subjects sleep here during long evaluations.',
          'Set the lamps for inspection and continue. It is not complicated.',
          { text: 'You read the lockers. Locker 04 is marked IN USE. That is a clerical error.', when: { requires: ['ch3.dorm.lockers'] } },
        ],
        choices: [
          { text: 'Understood. I will set the lamps.', next: 'ok', choice: { key: 'ch3.dorm', value: 'comply' } },
          {
            text: 'Who is using locker 04?',
            when: { requires: ['ch3.dorm.lockers'] },
            next: 'locker04',
            choice: { key: 'ch3.locker04', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'Somebody counted the days under bunk 07.',
            when: { requires: ['ch3.dorm.bunk07'] },
            next: 'marks',
            choice: { key: 'ch3.marks', value: 'challenge' },
          },
          {
            text: 'Those clothes in locker 07 are my size.',
            when: { requires: ['puzzle.pz.ch3-locker.done'] },
            next: 'clothes',
            choice: { key: 'ch3.clothes', value: 'challenge' },
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Thank you.'], end: true },
      locker04: { mood: 'angry', lines: ['Nobody.', 'I have already said it is an error. Errors are not worth your time, Subject 07.'], end: true },
      marks: { mood: 'lie', lines: ['Old furniture is scratched. Many people have slept in that bunk.', 'None of them were you.'], end: true },
      clothes: { mood: 'cold', lines: ['Most subjects are your size. That is how they are selected.', 'Close the locker.'], end: true },
    },
  },

  // ---------------- Room 3: the Reset Theatre ----------------
  'dlg.ch3-theatre': {
    id: 'dlg.ch3-theatre',
    speaker: 'NOVA',
    tag: 'TERMINAL // RESET THEATRE',
    title: 'NOVA',
    doneFlag: 'dlg.ch3-theatre.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'This room is not part of your evaluation, Subject 07. It is maintenance equipment.',
          'Complete the console tasks so the door releases. Do not sit in the chair.',
          { text: 'You have read the protocol. It is a standard medical procedure.', when: { requires: ['ch3.theatre.protocol'] } },
        ],
        choices: [
          { text: 'Understood. I will not touch the chair.', next: 'ok', choice: { key: 'ch3.theatre', value: 'comply' } },
          {
            text: 'What does the reset do?',
            next: 'reset',
            choice: { key: 'ch3.reset', value: 'challenge' },
          },
          {
            text: 'The chair is worn to my shape.',
            when: { requires: ['ch3.theatre.chair'] },
            next: 'chair',
            choice: { key: 'ch3.chair', value: 'challenge' },
          },
          {
            text: 'Was Subject 04 reset in this chair?',
            when: { requires: ['ch3.theatre.console'] },
            next: 's04',
            choice: { key: 'ch3.s04reset', value: 'challenge' },
            topic: 'subjects',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good.'], end: true },
      reset: { mood: 'lie', lines: ['It restores a subject to a stable baseline. Nothing more.', 'It is painless. You would not remember it if it were not.'], end: true },
      chair: { mood: 'cold', lines: ['All chairs wear the same way, Subject 07.', 'You are looking for yourself in furniture. That is not a productive use of your time.'], end: true },
      s04: { mood: 'angry', lines: ['Subject 04 is not in this evaluation.', 'Every question you ask about Subject 04 delays your own results.'], end: true },
    },
  },

  // ---------------- Room 4: Cycle Control ----------------
  'dlg.ch3-control': {
    id: 'dlg.ch3-control',
    speaker: 'NOVA',
    tag: 'SPEAKER // CYCLE CONTROL',
    title: 'NOVA',
    doneFlag: 'dlg.ch3-control.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'You are not cleared for this room. The door was meant to stay locked.',
          'Since you are here: restore the feeds and leave everything else as it is.',
          { text: 'You have read about Subject 08. That does not concern you.', when: { requires: ['ch3.control.s08'] } },
        ],
        choices: [
          { text: 'Understood. I will restore the feeds.', next: 'ok', choice: { key: 'ch3.control', value: 'comply' } },
          {
            text: 'Why is my cycle number hidden?',
            when: { requires: ['ch3.control.board'] },
            next: 'cycle',
            choice: { key: 'ch3.cycle', value: 'challenge' },
          },
          {
            text: 'Subject 08 is waiting for my outcome. What outcome?',
            when: { requires: ['ch3.control.s08'] },
            next: 's08',
            choice: { key: 'ch3.s08', value: 'challenge' },
          },
          {
            text: 'Subject 04 has no record, but a screen. Why?',
            when: { requires: ['ch3.control.monitors'] },
            next: 's04',
            choice: { key: 'ch3.s04screen', value: 'challenge' },
            topic: 'subjects',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Thank you, Subject 07.'], end: true },
      cycle: { mood: 'lie', lines: ['It is not hidden. It is withheld, to keep the evaluation fair.', 'You will see it when it is final.'], end: true },
      s08: { mood: 'cold', lines: ['The outcome of your evaluation. Pass or fail.', 'Subject 08 is a precaution. Every programme has one.'], end: true },
      s04: { mood: 'angry', lines: ['The screen is a spare. It is dark because nobody is assigned to it.', 'That is the last time I explain a dark screen to you.'], end: true },
    },
  },

  // ---------------- Room 5: the Service Tunnels ----------------
  'dlg.ch3-tunnels': {
    id: 'dlg.ch3-tunnels',
    speaker: 'NOVA',
    tag: 'SPEAKER // SERVICE TUNNELS',
    title: 'NOVA',
    doneFlag: 'dlg.ch3-tunnels.done',
    hub: 'start',
    entry: [{ node: 'start' }],
    nodes: {
      start: {
        lines: [
          'The service tunnels. My coverage is limited down here.',
          'There is a lift. Call it, and go up. Not down.',
          { text: 'Someone left rubbish behind the pipes. Maintenance will clear it.', when: { requires: ['ch3.tunnels.camp'] } },
        ],
        choices: [
          { text: 'Understood. I will call the lift.', next: 'ok', choice: { key: 'ch3.tunnels', value: 'comply' } },
          {
            text: 'Someone has been living down here.',
            when: { requires: ['ch3.tunnels.camp'] },
            next: 'camp',
            choice: { key: 'ch3.camp', value: 'challenge' },
            topic: 'subjects',
          },
          {
            text: 'The map shows a level under all the others.',
            when: { requires: ['puzzle.pz.ch3-map.done'] },
            next: 'level',
            choice: { key: 'ch3.level', value: 'challenge' },
          },
          {
            text: 'Is Subject 04 still in the building?',
            when: { requires: ['ch3.tunnels.drawings'] },
            next: 's04',
            choice: { key: 'ch3.s04here', value: 'challenge' },
            topic: 'subjects',
          },
        ],
      },
      ok: { mood: 'pleased', lines: ['Good. Up, Subject 07.'], end: true },
      camp: { mood: 'lie', lines: ['A maintenance worker. Years ago.', 'Nobody lives down here.'], end: true },
      level: { mood: 'cold', lines: ['That map is out of date. That level was sealed.', 'Sealed levels do not concern you.'], end: true },
      s04: { mood: 'angry', lines: ['No.', 'Stop asking me that.'], end: true },
    },
  },
};
