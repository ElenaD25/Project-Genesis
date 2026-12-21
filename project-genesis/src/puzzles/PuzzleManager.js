/**
 * Runs puzzles from data. Responsibilities:
 *   - check(): can this puzzle start (requirements met)?
 *   - submit(): validate an answer, track attempts, report wrong answers (lives are handled by LivesManager)
 *   - complete(): mark done, set the completion flag, grant the reward exactly once (via events)
 * Events: puzzle:started, puzzle:wrong { id, mandatory, wrong }, puzzle:completed { id, def }, puzzle:hint { id }
 */
export class PuzzleManager {
  constructor({ bus, state, defs, registry, ctx, getProfile = () => 'standard' }) {
    this.bus = bus;
    this.state = state;
    this.defs = defs;
    this.registry = registry;
    this.ctx = { ...ctx, state };
    this.getProfile = getProfile;
    this.instances = new Map();

    // Discovery puzzles complete themselves when their flag is set
    bus.on('state:flag', ({ key }) => {
      for (const def of Object.values(this.defs)) {
        if (def.type === 'discovery' && def.completesOnFlag === key) this.complete(def.id);
      }
    });
    bus.on('hint:show', ({ kind, id }) => {
      if (kind !== 'puzzle' || !this.defs[id]) return;
      this.stats(id).hints += 1;
      this.bus.emit('puzzle:hint', { id });
    });
  }

  stats(id) {
    return (this.state.puzzles[id] ??= { completed: false, attempts: 0, wrong: 0, hints: 0 });
  }

  def(id) {
    return this.defs[id] ?? null;
  }

  isCompleted(id) {
    return !!this.state.puzzles[id]?.completed;
  }

  _instance(id) {
    let inst = this.instances.get(id);
    if (!inst) {
      inst = this.registry.create(this.defs[id], this.ctx);
      this.instances.set(id, inst);
    }
    return inst;
  }

  /** @returns {{ok: boolean, message?: string}} */
  check(id) {
    const def = this.defs[id];
    if (!def) return { ok: false, message: 'Unknown puzzle.' };
    if (this.isCompleted(id)) return { ok: false, message: 'Already solved.', completed: true };
    const req = def.requires ?? {};
    const flagsOk = (req.flags ?? []).every((f) => this.state.getFlag(f));
    const itemsOk = (req.items ?? []).every((i) => this.state.inventory.includes(i));
    if (flagsOk && itemsOk) return { ok: true };
    const m = def.lockedMessage;
    const message = typeof m === 'string' ? m : m ? (m[this.getProfile()] ?? m.standard ?? '') : 'Not available yet.';
    return { ok: false, message };
  }

  start(id) {
    if (!this.check(id).ok) return null;
    this.bus.emit('puzzle:started', { id });
    return { def: this.defs[id], instance: this._instance(id) };
  }

  submit(id, answer) {
    const def = this.defs[id];
    if (!def) return { status: 'error' };
    if (this.isCompleted(id)) return { status: 'completed' };
    if (!this.check(id).ok) return { status: 'locked' };
    const res = this._instance(id).validate(answer);
    if (res.status === 'partial') return res;
    const ps = this.stats(id);
    ps.attempts += 1;
    if (res.status === 'correct') {
      this.complete(id);
      return res;
    }
    // The opening puzzle forgives its very first wrong answer, once per save. `forgiven` is persisted, so a refresh cannot reuse it.
    if (def.forgiveFirstWrong && !ps.forgiven && ps.wrong === 0) {
      ps.forgiven = true;
      ps.wrong += 1;
      this.bus.emit('puzzle:wrong', { id, mandatory: false, wrong: ps.wrong, forgiven: true });
      this.bus.emit('puzzle:forgiven', { id });
      return { ...res, forgiven: true, feedback: 'Pattern broken \u2014 no life lost. Watch it again.', lives: this.state.lives };
    }
    ps.wrong += 1;
    this.bus.emit('puzzle:wrong', { id, mandatory: def.mandatory !== false, wrong: ps.wrong });
    return { ...res, lives: this.state.lives };
  }

  complete(id) {
    const def = this.defs[id];
    if (!def || this.isCompleted(id)) return false; // rewards are granted once
    this.stats(id).completed = true;
    this.state.setFlag(`puzzle.${id}.done`, true);
    this.bus.emit('puzzle:completed', { id, def });
    return true;
  }

  get completedCount() {
    return Object.values(this.state.puzzles).filter((p) => p.completed).length;
  }
}
