import { PuzzleBase } from '../PuzzleBase.js';

/** Hidden-object discovery: no interface, it is solved by finding the object (a flag set by the interaction). */
export class DiscoveryPuzzle extends PuzzleBase {
  validate() {
    return this.ctx.state.getFlag(this.def.completesOnFlag)
      ? { status: 'correct' }
      : { status: 'partial' }; // never penalised: nothing to get wrong
  }
}
