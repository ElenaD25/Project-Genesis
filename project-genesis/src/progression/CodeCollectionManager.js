/**
 * Collects the digits awarded by mandatory puzzles and checks the final exit code.
 *  - A digit is recorded once per puzzle (rewards can never be collected twice).
 *  - The code order is level data and is never exposed here: the UI lists digits by where they were found.
 * Events: code:digit { id, digit, source, count, total }, puzzles:solved
 */
export class CodeCollectionManager {
  constructor({ bus, state, puzzles, level }) {
    this.bus = bus;
    this.state = state;
    this.defs = puzzles;
    this.level = level;

    bus.on('puzzle:completed', ({ id, def }) => {
      const digit = def.reward?.digit;
      if (digit == null || this.state.digits[id] != null) return;
      this.state.digits[id] = digit;
      this.bus.emit('code:digit', { id, digit, source: def.reward.source, count: this.count, total: this.total });
      if (this.count >= this.total && !this.state.getFlag(this.level.solvedFlag)) {
        this.state.setFlag(this.level.solvedFlag, true);
        this.bus.emit('puzzles:solved', {});
      }
    });
  }

  /** puzzles that award a digit */
  get digitPuzzles() {
    return this.level.codeOrder.filter((id) => this.defs[id]?.reward?.digit != null);
  }

  get total() {
    return this.digitPuzzles.length;
  }

  get count() {
    return this.digitPuzzles.filter((id) => this.state.digits[id] != null).length;
  }

  /** Slots for the UI, sorted by source name (deliberately NOT the code order). */
  slots() {
    return this.digitPuzzles
      .map((id) => ({
        id,
        source: this.defs[id].reward.source,
        digit: this.state.digits[id] ?? null,
      }))
      .sort((a, b) => a.source.localeCompare(b.source));
  }

  expectedCode() {
    if (this.count < this.total) return null;
    return this.level.codeOrder.map((id) => String(this.state.digits[id])).join('');
  }

  validate(entry) {
    const code = this.expectedCode();
    return code !== null && typeof entry === 'string' && entry === code;
  }
}
