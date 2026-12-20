/**
 * Tracks room objectives from game-state flags (DOM-free).
 * Objectives are completed by flags, so any system (interaction, puzzle, trigger) completes one by calling
 * state.setFlag(...). Tasks are listed in groups; a group with a completeFlag raises its event once all its
 * required tasks are done (the "inspection" group raises room:inspected, which unlocks the door).
 * Events: objective:revealed, objective:completed, room:inspected, objectives:changed
 */
export class ObjectiveManager {
  constructor({ bus, state, set }) {
    this.bus = bus;
    this.state = state;
    this.set = set;
    this.list = set.objectives;
    this.groups = set.groups;
    this.revealed = new Set();
    this.completed = new Set();
    this.groupDone = {};
    this._busy = false;
    this.resync(false);
    bus.on('state:flag', () => this.refresh());
  }

  /** Switch to another room's task list (silent: nothing is announced). */
  setSet(set) {
    this.set = set;
    this.list = set.objectives;
    this.groups = set.groups;
    this.resync(true);
  }

  _isRevealed(o) {
    const r = o.revealedBy;
    if (!r) return true;
    return (Array.isArray(r) ? r : [r]).every((f) => this.state.getFlag(f));
  }

  /** Rebuild from the current flags without announcing anything (after loading a save or a retry). */
  resync(emit = true) {
    this.revealed.clear();
    this.completed.clear();
    for (const o of this.list) {
      if (this._isRevealed(o)) this.revealed.add(o.id);
      if (this.state.getFlag(o.flag)) this.completed.add(o.id);
    }
    for (const g of this.groups) this.groupDone[g.id] = g.completeFlag ? this.state.getFlag(g.completeFlag) : false;
    if (emit) this.bus.emit('objectives:changed', this.snapshot());
  }

  _scan() {
    for (const o of this.list) {
      const done = this.state.getFlag(o.flag);
      if (!this.revealed.has(o.id) && this._isRevealed(o) && !done) {
        this.revealed.add(o.id);
        this.bus.emit('objective:revealed', { objective: o });
      }
      if (done && !this.completed.has(o.id)) {
        this.revealed.add(o.id);
        this.completed.add(o.id);
        this.bus.emit('objective:completed', { objective: o });
      }
    }
  }

  refresh() {
    if (this._busy) return;
    this._busy = true;
    try {
      this._scan();
      for (const g of this.groups) {
        if (!g.completeFlag || this.groupDone[g.id]) continue;
        const req = this.list.filter((o) => o.group === g.id && o.required);
        if (req.length && req.every((o) => this.completed.has(o.id))) {
          this.groupDone[g.id] = true;
          this.state.setFlag(g.completeFlag, true);
          if (g.event) this.bus.emit(g.event, { room: this.set.id, group: g.id });
          this._scan(); // reveals follow-up tasks
        }
      }
      this.bus.emit('objectives:changed', this.snapshot());
    } finally {
      this._busy = false;
    }
  }

  counts(groupId = this.groups[0].id) {
    const req = this.list.filter((o) => o.group === groupId && o.required);
    return { done: req.filter((o) => this.completed.has(o.id)).length, total: req.length };
  }

  snapshot() {
    const item = (o) => ({ id: o.id, title: o.title, done: this.completed.has(o.id), required: !!o.required });
    const groups = this.groups.map((g) => {
      const { done, total } = this.counts(g.id);
      return {
        id: g.id,
        title: g.title,
        done,
        total,
        items: this.list.filter((o) => o.group === g.id && this.revealed.has(o.id)).map(item),
      };
    });
    const first = groups[0];
    return {
      groups,
      items: groups.flatMap((g) => g.items),
      requiredDone: first.done,
      requiredTotal: first.total,
      roomDone: !!this.groupDone[first.id],
    };
  }

  /** The task the player should be working on (used by the hint system). */
  active() {
    const pending = this.list.filter((o) => this.revealed.has(o.id) && !this.completed.has(o.id));
    return pending.find((o) => o.required) ?? pending.find((o) => o.followUp) ?? null;
  }
}
