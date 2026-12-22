/**
 * The opening, told by NOVA. Each shot lasts `dur` seconds (longer if she is still speaking) and is staged by the
 * method of the same name in narrative/Intro.js.
 *  lines:  shown as subtitles and spoken, each at `at` seconds or as soon as the line before it is finished.
 *  memory: the washed-out look of the past.   light: level of light, if not the usual one.
 *  black: no picture.   card: which card of #intro is on screen.
 */
export const INTRO = [
  {
    id: 'advert',
    dur: 12,
    light: 1.4,
    lines: [
      { at: 0.9, text: 'What is your mind truly capable of?' }, // the voice of the advertisement, which is also hers
      { at: 4.4, text: 'The Genesis Project. We are looking for you.' },
      { at: 8.4, text: 'Apply today.' },
    ],
  },
  {
    id: 'apply',
    dur: 10.5,
    light: 1.4,
    card: 'form',
    lines: [
      { at: 0.8, text: 'You saw it on television, and you applied that same night.' },
      { at: 6, text: 'Nobody forced you, Subject 07.' },
    ],
  },
  {
    id: 'letter',
    dur: 9,
    black: true,
    card: 'letter',
    lines: [
      { at: 1.2, text: 'Then the letter came. You had been admitted.' },
      { at: 5.2, text: 'One evaluation. One day. You were so proud.' },
    ],
  },
  {
    id: 'arrival',
    dur: 9.5,
    memory: true,
    lines: [
      { at: 0.8, text: 'You came alone. You told no one where you were going.' },
      { at: 5.2, text: 'We took your name, and we gave you a number.' },
    ],
  },
  {
    id: 'pod',
    dur: 10,
    memory: true,
    lines: [
      { at: 0.8, text: 'You stepped into the pod. You did not hesitate.' },
      { at: 6, text: 'It would only take a moment.' },
    ],
  },
  { id: 'sleep', dur: 8, memory: true, lines: [{ at: 0.6, text: 'Ten. Nine. Eight. Seven. Six. Five. Four. Three.' }] },
  { id: 'gap', dur: 3.6, black: true, card: 'elapsed', lines: [] },
  {
    id: 'wake',
    dur: 16,
    lines: [
      { at: 1.6, text: 'Subject 07. You are awake.' },
      { at: 6.5, text: 'You are early.' },
    ],
  },
];
