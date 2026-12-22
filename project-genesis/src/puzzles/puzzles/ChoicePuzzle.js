import { PuzzleBase } from '../PuzzleBase.js';

/** One question, a few answers, one of them right: found by reasoning or in the evidence. */
export class ChoicePuzzle extends PuzzleBase {
  validate(answer) {
    const { options, answer: right } = this.config;
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return { status: 'partial' };
    return answer === right
      ? { status: 'correct', feedback: this.config.success ?? 'Answer accepted.' }
      : { status: 'wrong', feedback: this.config.failure ?? 'Answer rejected.' };
  }
}
