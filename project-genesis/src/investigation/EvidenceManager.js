/**
 * Narrative evidence summary (what the player actually found). Phase 3 uses this to choose between
 * Ending A (compliant) and Ending B (uncovering the truth); dialogue choices will be added to `choices`.
 */
export class EvidenceManager {
  constructor({ state, entries }) {
    this.state = state;
    this.entries = entries;
  }

  get totalOptional() {
    return Object.values(this.entries).filter((e) => e.optional).length;
  }

  summary() {
    const n = this.state.narrative;
    return {
      optionalFound: n.evidence.length,
      optionalTotal: this.totalOptional,
      restrictedAccessed: n.restricted.length,
      choices: { ...n.choices },
    };
  }

  setChoice(key, value) {
    this.state.narrative.choices[key] = value;
  }

  /** Provisional rule, refined in Phase 3: truth-seeking play = enough optional evidence or any restricted file. */
  leaning() {
    const s = this.summary();
    return s.restrictedAccessed > 0 || s.optionalFound >= 3 ? 'B' : 'A';
  }
}
