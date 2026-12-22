import { HINT_COST } from './CoinManager.js';

/**
 * Progressive hints (DOM-free). Hints guide the player towards the answer; none of them gives it away.
 *  - The first FREE_HINTS hints of a task or puzzle are free. Any further hint is an extra hint and costs HINT_COST
 *    Genesis coins (see CoinManager). Buying takes two presses: the first one offers it (hint:offer), the second one,
 *    within OFFER_SECONDS, buys it. Hints already seen can be shown again for free.
 *  - request():          player pressed H with no puzzle open. Escalates through the active task's hints.
 *  - requestFor(target): same for a puzzle that is open (target = { id, hints }).
 *  - update(dt):         if the player makes no progress for a while, NOVA offers a gentle suggestion
 *                        (stages 1-2 only; the stronger hints are always player-requested).
 * The assistance profile (guided / standard / expert) sets how soon NOVA steps in; it comes from the
 * DifficultyManager through getProfile().
 * Events: hint:show { id, kind: 'objective'|'puzzle', objectiveId, stage, total, text, source: 'player'|'nova', paid },
 *         hint:offer { id, stage, total, cost, coins }, hint:poor { id, cost, coins }, hint:none
 */
export const ASSIST_PROFILES = {
  guided: { idleSeconds: 25 },
  standard: { idleSeconds: 45 },
  expert: { idleSeconds: 90 },
};
export const FREE_HINTS = 3;
export const OFFER_SECONDS = 8;
const AUTO_MAX_STAGE = 2;

export class HintManager {
  constructor({ bus, objectives, coins = null, profile = 'standard', getProfile = null, now = () => Date.now() }) {
    this.bus = bus;
    this.objectives = objectives;
    this.coins = coins;
    this.now = now;
    this._profile = ASSIST_PROFILES[profile] ? profile : 'standard';
    this._getProfile = getProfile;
    this.stages = {};
    this.idle = 0;
    this.activeId = null;
    this.offer = null; // { id, stage, until } while an extra hint waits for the second press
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

  /** What the next press of H would do for `target`: 'free', 'buy' (an extra hint), 'confirm' (offer waiting) or 'repeat'. */
  nextFor(target) {
    if (!target?.hints?.length) return 'none';
    const next = (this.stages[target.id] ?? 0) + 1;
    if (next > target.hints.length) return 'repeat';
    if (next <= FREE_HINTS) return 'free';
    return this._offerFor(target.id, next) ? 'confirm' : 'buy';
  }

  update(dt) {
    if (this.offer && this.now() > this.offer.until) this.offer = null;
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
    this.idle = 0;
    return this._step(a, 'objective');
  }

  requestFor(target) {
    if (!target || !target.hints?.length) {
      this.bus.emit('hint:none');
      return null;
    }
    this.idle = 0;
    return this._step(target, 'puzzle');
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
    this.offer = null;
  }

  _offerFor(id, stage) {
    return this.offer && this.offer.id === id && this.offer.stage === stage && this.now() <= this.offer.until;
  }

  _step(a, kind) {
    const current = this.stages[a.id] ?? 0;
    const next = current + 1;
    if (next > a.hints.length) return this._show(a, a.hints.length, 'player', kind); // all seen: the last one again
    if (next <= FREE_HINTS || !this.coins) return this._show(a, next, 'player', kind);
    const coins = this.coins.coins;
    if (!this._offerFor(a.id, next)) {
      if (!this.coins.canAfford(HINT_COST)) {
        this.bus.emit('hint:poor', { id: a.id, cost: HINT_COST, coins });
        return null;
      }
      this.offer = { id: a.id, stage: next, until: this.now() + OFFER_SECONDS * 1000 };
      this.bus.emit('hint:offer', { id: a.id, stage: next, total: a.hints.length, cost: HINT_COST, coins });
      return null;
    }
    this.offer = null;
    if (!this.coins.spend(HINT_COST, 'hint')) {
      this.bus.emit('hint:poor', { id: a.id, cost: HINT_COST, coins: this.coins.coins });
      return null;
    }
    return this._show(a, next, 'player', kind, true);
  }

  _show(a, stage, source, kind, paid = false) {
    this.stages[a.id] = Math.max(this.stages[a.id] ?? 0, stage);
    const payload = {
      id: a.id,
      kind,
      objectiveId: a.id,
      stage,
      total: a.hints.length,
      text: a.hints[stage - 1],
      source,
      paid: paid || stage > FREE_HINTS,
    };
    this.bus.emit('hint:show', payload);
    return payload;
  }
}
