/**
 * The opening, told by NOVA. About two minutes if it is not skipped. Each shot lasts `dur` seconds (longer if she is
 * still speaking) and is staged by the method of the same name in narrative/Intro.js.
 *  lines:  shown as subtitles and spoken, each at `at` seconds or as soon as the line before it is finished.
 *          `tone`: how NOVA says it (TONES in audio/NovaVoice.js; `narrate`, a storyteller's pace, when not given).
 *  home:   staged in the player's living room.   memory: the washed-out look of the past.
 *  light:  level of light, if not the usual one.   black: no picture.   card: which card of #intro is on screen.
 */
/** The cards of #intro in index.html (#intro-<name>). */
export const INTRO_CARDS = ['form', 'screening', 'letter', 'pass', 'elapsed'];

export const INTRO = [
  {
    id: 'evening',
    dur: 13,
    home: true,
    light: 0.9,
    lines: [
      { at: 0.9, text: 'Before Genesis, you lived alone, on the ninth floor of a grey building.' },
      { at: 6.1, text: 'The same work every day. The same quiet evenings.' },
      { at: 9.9, text: 'You were waiting for something to change.' },
    ],
  },
  {
    id: 'advert',
    dur: 12,
    home: true,
    light: 1.4,
    lines: [
      { at: 0.9, text: 'What is your mind truly capable of?', tone: 'advert' }, // the voice of the advertisement, which is also hers
      { at: 4.4, text: 'The Genesis Project. One day of cognitive evaluation.', tone: 'advert' },
      { at: 8.6, text: 'Volunteers wanted. Generous compensation. Apply today.', tone: 'advert' },
    ],
  },
  {
    id: 'apply',
    dur: 12,
    home: true,
    light: 1.4,
    card: 'form',
    lines: [
      { at: 0.8, text: 'You applied that same night. Some of the questions were strange.' },
      { at: 5.6, text: 'You answered every one of them honestly.' },
      { at: 9, text: 'Nobody forced you, Subject 07.' },
    ],
  },
  {
    id: 'screening',
    dur: 9.5,
    black: true,
    card: 'screening',
    lines: [
      { at: 1, text: 'Three weeks of tests followed. Blood, sleep, memory, reflexes.' },
      { at: 6, text: 'Thousands applied. Very few were chosen.' },
    ],
  },
  {
    id: 'letter',
    dur: 10.5,
    black: true,
    card: 'letter',
    lines: [
      { at: 1.2, text: 'Then the letter came. You had been admitted.' },
      { at: 5.4, text: 'One day, and enough money to start again. You were so proud.' },
    ],
  },
  {
    id: 'journey',
    dur: 11.5,
    black: true,
    card: 'pass',
    lines: [
      { at: 1, text: 'You took the first train. You told no one where you were going.' },
      { at: 6.4, text: 'At the gate, they kept your phone, your keys and your wallet.' },
    ],
  },
  {
    id: 'arrival',
    dur: 13,
    memory: true,
    lines: [
      { at: 0.8, text: 'The building was clean, bright, and very quiet.' },
      { at: 4.8, text: 'We took your name, and we gave you a number.' },
      { at: 8.9, text: 'That was the first time you heard my voice.' },
    ],
  },
  {
    id: 'pod',
    dur: 13,
    memory: true,
    lines: [
      { at: 0.8, text: 'I told you there was nothing to fear. The pod was only for observation.' },
      { at: 6.6, text: 'You stepped inside. You did not hesitate.' },
      { at: 10.2, text: 'It would only take a moment.' },
    ],
  },
  {
    id: 'sleep',
    dur: 9,
    memory: true,
    lines: [
      { at: 0.6, text: 'Breathe slowly. Count backwards with me.' },
      { at: 3.6, text: 'Ten. Nine. Eight. Seven. Six. Five. Four. Three.', tone: 'cold' },
    ],
  },
  { id: 'gap', dur: 3, black: true, card: 'elapsed', lines: [] },
  {
    id: 'wake',
    dur: 15.5,
    lines: [
      { at: 1.6, text: 'Subject 07. You are awake.' },
      { at: 5.6, text: 'Do not stand up too quickly. Your legs will feel heavy for a moment.' },
      { at: 11, text: 'You are early.' },
    ],
  },
];
