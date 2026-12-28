import { PuzzleBase } from '../PuzzleBase.js';

/**
 * Deduction puzzle: arrange cards into the correct order using information found elsewhere.
 * Optional config: `feedback: { correct, wrong }` replaces the default texts, and `progress: true`
 * tells the player how many cards from the start are already right (an easier variant).
 */
export class OrderPuzzle extends PuzzleBase {
  validate(answer) {
    const sol = this.config.solution;
    const fb = this.config.feedback ?? {};
    const ok =
      Array.isArray(answer) &&
      answer.length === sol.length &&
      new Set(answer).size === sol.length &&
      answer.every((id) => sol.includes(id));
    if (!ok) return { status: 'wrong', feedback: 'Incomplete arrangement.' };
    if (answer.every((id, i) => id === sol[i])) return { status: 'correct', feedback: fb.correct ?? 'Records reconciled.' };
    const wrong = fb.wrong ?? 'The records do not reconcile.';
    if (!this.config.progress) return { status: 'wrong', feedback: wrong };
    const right = answer.findIndex((id, i) => id !== sol[i]);
    const tail = right === 0 ? 'The very first one is already wrong.' : `The first ${right === 1 ? 'one is' : `${right} are`} right.`;
    return { status: 'wrong', feedback: `${wrong} ${tail}` };
  }
}
