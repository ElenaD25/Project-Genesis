import { PuzzleBase } from '../PuzzleBase.js';

/** Environmental manipulation: rotate rings to the right symbols. */
export class DialPuzzle extends PuzzleBase {
  validate(answer) {
    const sol = this.config.solution;
    const ok = Array.isArray(answer) && answer.length === sol.length && answer.every((v, i) => v === sol[i]);
    return ok
      ? { status: 'correct', feedback: 'The lock releases.' }
      : { status: 'wrong', feedback: 'The rings grind and stop. Wrong combination.' };
  }
}
