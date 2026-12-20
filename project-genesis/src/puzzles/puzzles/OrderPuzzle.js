import { PuzzleBase } from '../PuzzleBase.js';

/** Deduction puzzle: arrange cards into the correct order using information found elsewhere. */
export class OrderPuzzle extends PuzzleBase {
  validate(answer) {
    const sol = this.config.solution;
    const ok =
      Array.isArray(answer) &&
      answer.length === sol.length &&
      new Set(answer).size === sol.length &&
      answer.every((id) => sol.includes(id));
    if (!ok) return { status: 'wrong', feedback: 'Incomplete arrangement.' };
    return answer.every((id, i) => id === sol[i])
      ? { status: 'correct', feedback: 'Records reconciled.' }
      : { status: 'wrong', feedback: 'The records do not reconcile.' };
  }
}
