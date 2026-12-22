import { PuzzleBase } from '../PuzzleBase.js';

/** A number lock with a fixed answer that is found in the room (a stopped clock, tally marks, nameplates...). */
export class ComboPuzzle extends PuzzleBase {
  validate(answer) {
    const { solution } = this.config;
    if (typeof answer !== 'string' || !/^\d+$/.test(answer) || answer.length !== solution.length) return { status: 'partial' };
    return answer === solution
      ? { status: 'correct', feedback: this.config.success ?? 'The lock opens.' }
      : { status: 'wrong', feedback: this.config.failure ?? 'The lock stays shut.' };
  }
}
