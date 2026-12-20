import { PuzzleBase } from '../PuzzleBase.js';

/** Final exit lock: the entered digits must match the code derived from the collected digits and the code order. */
export class KeypadPuzzle extends PuzzleBase {
  validate(answer) {
    const len = this.config.length ?? 4;
    if (typeof answer !== 'string' || !/^\d+$/.test(answer) || answer.length !== len) {
      return { status: 'partial' };
    }
    return this.ctx.codes.validate(answer)
      ? { status: 'correct', feedback: 'Authorization accepted.' }
      : { status: 'wrong', feedback: 'Authorization denied.' };
  }
}
