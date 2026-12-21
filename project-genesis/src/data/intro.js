/**
 * The opening, told by NOVA. Each shot lasts `dur` seconds (longer if she is still speaking) and is staged by the
 * method of the same name in narrative/Intro.js.
 *  lines:  shown as subtitles and spoken, each at `at` seconds or as soon as the line before it is finished.
 *  memory: the washed-out look of the past.   black: no picture.   card: which card of #intro is on screen.
 */
export const INTRO = [
  {
    id: 'invitation',
    dur: 9,
    black: true,
    card: 'invite',
    lines: [
      { at: 1.2, text: 'You received an invitation. One evaluation. One day.' },
      { at: 5.4, text: 'You accepted. Nobody forced you, Subject 07.' },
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
