/**
 * Base class for puzzle logic (DOM-free). Subclasses implement validate(answer) and return
 *   { status: 'correct' | 'wrong' | 'partial', feedback?: string }
 * 'partial' means "so far so good, keep going" and never costs anything.
 * `ctx` gives access to shared systems (state, codes).
 */
export class PuzzleBase {
  constructor(def, ctx = {}) {
    this.def = def;
    this.ctx = ctx;
  }

  get config() {
    return this.def.config ?? {};
  }

  validate() {
    throw new Error(`${this.constructor.name}.validate() not implemented`);
  }
}
