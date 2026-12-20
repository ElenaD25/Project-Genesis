import { PuzzleBase } from '../PuzzleBase.js';

/** Calibration puzzle: set N on/off switches to match a reference the player has to find in the room. */
export class SwitchPuzzle extends PuzzleBase {
  validate(answer) {
    const { count, solution } = this.config;
    const valid = Array.isArray(answer) && answer.length === count && answer.every((v) => v === 0 || v === 1);
    if (!valid) return { status: 'partial' };
    return answer.every((v, i) => v === solution[i])
      ? { status: 'correct', feedback: 'Calibration accepted.' }
      : { status: 'wrong', feedback: 'The panel buzzes. The configuration does not match.' };
  }
}
