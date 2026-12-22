export const PROFILES = ['guided', 'standard', 'expert'];

/**
 * Adaptive assistance. Observes wrong attempts and hint requests (time on a puzzle is handled by the stuck
 * timer in Game) and picks one of three internal profiles. The player is never told they are "doing badly":
 * the only visible effect is how soon and how explicitly NOVA helps.
 * The player's own setting (Settings > Guidance) can pin a profile; 'adaptive' lets this manager decide.
 * Adaptive assistance only ever eases things (guided) or keeps them as designed (standard): it never makes the puzzles
 * harder as the game goes on. The 'expert' profile (faster sequences, terser panels) is used only if the player picks it.
 * Events: difficulty:changed { profile }
 */
export class DifficultyManager {
  constructor({ bus, state, puzzles, getSetting = () => 'adaptive' }) {
    this.bus = bus;
    this.state = state;
    this.defs = puzzles;
    this.getSetting = getSetting;
    this.currentId = null;

    bus.on('puzzle:started', ({ id }) => {
      this.currentId = id;
    });
    bus.on('puzzle:wrong', ({ id }) => this._recompute(id));
    bus.on('puzzle:hint', ({ id }) => this._recompute(id));
    bus.on('puzzle:completed', ({ id }) => {
      const def = this.defs[id];
      if (!def || def.countsForDifficulty === false) return;
      const ps = this.state.puzzles[id] ?? {};
      const recent = this.state.difficulty.recent;
      recent.push((ps.wrong ?? 0) * 2 + (ps.hints ?? 0));
      while (recent.length > 4) recent.shift();
      this._recompute(null);
    });
  }

  /** The profile in effect: the player's pinned choice, or the adaptive one. */
  get profile() {
    const s = this.getSetting();
    if (PROFILES.includes(s)) return s;
    return this.state.difficulty.profile === 'guided' ? 'guided' : 'standard'; // an old save may still say 'expert'
  }

  _score(id) {
    const ps = this.state.puzzles[id];
    return ps ? ps.wrong * 2 + ps.hints : 0;
  }

  _recompute(currentId) {
    const recent = this.state.difficulty.recent;
    const cur = currentId && !this.state.puzzles[currentId]?.completed ? this._score(currentId) : 0;
    const last2 = recent.slice(-2);
    let next = 'standard';
    if (cur >= 4 || (last2.length === 2 && last2.reduce((a, b) => a + b, 0) / 2 >= 3)) next = 'guided';
    if (next !== this.state.difficulty.profile) {
      this.state.difficulty.profile = next;
      this.bus.emit('difficulty:changed', { profile: next });
    }
  }
}
