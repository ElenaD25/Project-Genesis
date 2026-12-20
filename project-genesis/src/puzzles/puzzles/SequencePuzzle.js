import { PuzzleBase } from '../PuzzleBase.js';

/** Memory puzzle: reproduce a sequence of lit symbols. A wrong symbol is wrong immediately; a correct prefix is 'partial'. */
export class SequencePuzzle extends PuzzleBase {
  validate(answer) {
    const seq = this.config.sequence;
    if (!Array.isArray(answer) || answer.length === 0 || answer.length > seq.length) {
      return { status: answer && answer.length === 0 ? 'partial' : 'wrong', feedback: 'Pattern broken.' };
    }
    for (let i = 0; i < answer.length; i++) {
      if (answer[i] !== seq[i]) return { status: 'wrong', feedback: 'Pattern broken. Watch it again.' };
    }
    if (answer.length < seq.length) return { status: 'partial' };
    return { status: 'correct', feedback: 'Pattern accepted.' };
  }
}
