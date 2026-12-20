/**
 * Progressive hints (DOM-free). Hints never cost anything.
 *  - request():          player pressed H. Escalates 1 -> 2 -> 3 for the active task (stays on 3).
 *  - requestFor(target): same for a puzzle that is open (target = { id, hints }).
 *  - update(dt):         if the player makes no progress for a while, NOVA offers a gentle suggestion
 *                        (stages 1-2 only; the strongest hint is always player-requested).
 * The assistance profile (guided / standard / expert) sets how soon NOVA steps in; it comes from the
 * DifficultyManager through getProfile().
 * Events: hint:show { id, kind: 'objective'|'puzzle', objectiveId, stage, total, text, source: 'player'|'nova' }, hint:none
 */
export const ASSIST_PROFILES = {
  guided: { idleSeconds: 25 },
  standard: { idleSeconds: 45 },
  expert: { idleSeconds: 90 },
};
const AUTO_MAX_STAGE = 2;

export class HintManager {
  constructor({ bus, objectives, profile = 'standard', getProfile = null }) {
    this.bus = bus;
    this.objectives = objectives;
    this._profile = ASSIST_PROFILES[profile] ? profile : 'standard';
    this._getProfile = getProfile;
    this.stages = {};
    this.idle = 0;
    this.activeId = null;
    bus.on('objective:completed', () => {
      this.idle = 0;
    });
  }

  get profile() {
    const p = this._getProfile ? this._getProfile() : this._profile;
    return ASSIST_PROFILES[p] ? p : 'standard';
  }

  setProfile(profile) {
    if (ASSIST_PROFILES[profile]) this._profile = profile;
  }

  update(dt) {
    const a = this.objectives.active();
    if (!a || !a.hints?.length) {
      this.idle = 0;
      this.activeId = null;
      return;
    }
    if (a.id !== this.activeId) {
      this.activeId = a.id;
      this.idle = 0;
    }
    this.idle += dt;
    if (this.idle >= ASSIST_PROFILES[this.profile].idleSeconds) {
      this.idle = 0;
      const current = this.stages[a.id] ?? 0;
      if (current < AUTO_MAX_STAGE) this._show(a, current + 1, 'nova', 'objective');
    }
  }

  request() {
    const a = this.objectives.active();
    if (!a || !a.hints?.length) {
      this.bus.emit('hint:none');
      return null;
    }
    const current = this.stages[a.id] ?? 0;
    this.idle = 0;
    return this._show(a, Math.min(current + 1, a.hints.length), 'player', 'objective');
  }

  requestFor(target) {
    if (!target || !target.hints?.length) {
      this.bus.emit('hint:none');
      return null;
    }
    const current = this.stages[target.id] ?? 0;
    this.idle = 0;
    return this._show(target, Math.min(current + 1, target.hints.length), 'player', 'puzzle');
  }

  /** NOVA offers the first hint of a puzzle on its own (the player has been stuck for a while). Once per puzzle. */
  offerFor(target) {
    if (!target?.hints?.length || (this.stages[target.id] ?? 0) >= 1) return null;
    return this._show(target, 1, 'nova', 'puzzle');
  }

  /** Forget escalation (after a retry or a new game). */
  reset() {
    this.stages = {};
    this.idle = 0;
    this.activeId = null;
  }

  _show(a, stage, source, kind) {
    this.stages[a.id] = Math.max(this.stages[a.id] ?? 0, stage);
    const payload = {
      id: a.id,
      kind,
      objectiveId: a.id,
      stage,
      total: a.hints.length,
      text: a.hints[stage - 1],
      source,
    };
    this.bus.emit('hint:show', payload);
    return payload;
  }
}
