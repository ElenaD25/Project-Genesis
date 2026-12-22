import { PuzzleBase } from '../PuzzleBase.js';

/** A grid of tiles to light so that it matches a pattern shown somewhere else in the room. */
export class CellsPuzzle extends PuzzleBase {
  validate(answer) {
    const { solution } = this.config;
    const ok = Array.isArray(answer) && answer.length === solution.length && answer.every((row, r) => Array.isArray(row) && row.length === solution[r].length);
    if (!ok) return { status: 'partial' };
    return answer.every((row, r) => row.every((v, c) => (v ? 1 : 0) === solution[r][c]))
      ? { status: 'correct', feedback: 'Pattern accepted.' }
      : { status: 'wrong', feedback: 'The tiles flash red. That is not the pattern.' };
  }
}
