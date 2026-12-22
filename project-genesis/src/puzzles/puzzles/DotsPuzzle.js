import { PuzzleBase } from '../PuzzleBase.js';

/**
 * Connect the dots by rules. The answer is the line as a list of dots "column:row", in the order they are joined.
 * config: { cols, rows, start, end, pink?: [dots], numbers?: [dots, in order] }. Any line that keeps every rule
 * is right; there is no stored solution. `breaks()` names the first rule a line breaks, for the feedback.
 */
export class DotsPuzzle extends PuzzleBase {
  static breaks(config, line) {
    const { cols, rows, start, end, pink = [], numbers = [] } = config;
    const key = (p) => `${p[0]}:${p[1]}`;
    if (!Array.isArray(line) || line.length === 0) return 'empty';
    const pts = line.map((k) => (typeof k === 'string' ? k.split(':').map(Number) : null));
    if (pts.some((p) => !p || p.length !== 2 || p.some((v) => !Number.isInteger(v)) || p[0] < 0 || p[1] < 0 || p[0] >= cols || p[1] >= rows)) return 'outside';
    if (new Set(line).size !== line.length) return 'twice';
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]) !== 1) return 'step';
    if (line[0] !== key(start)) return 'start';
    if (line.length !== cols * rows) return 'all';
    if (line[line.length - 1] !== key(end)) return 'end';
    for (let i = 1; i < line.length; i++) if (pink.includes(line[i]) && pink.includes(line[i - 1])) return 'pink';
    const order = line.filter((k) => numbers.includes(k));
    if (order.some((k, i) => k !== numbers[i])) return 'order';
    return null;
  }

  validate(answer) {
    const broken = DotsPuzzle.breaks(this.config, answer);
    if (!broken) return { status: 'correct', feedback: 'The line holds. The circuit closes.' };
    const why = {
      empty: 'Draw a line first.',
      outside: 'That is not a dot on this board.',
      twice: 'The line crosses a dot twice.',
      step: 'Only up, down, left or right.',
      start: 'The line must begin at the white ring.',
      all: 'The line must pass through every dot.',
      end: 'The line must end at the black dot.',
      pink: 'Two pink dots are joined directly.',
      order: 'The numbered dots are passed out of order.',
    }[broken];
    return { status: 'wrong', feedback: why };
  }
}
