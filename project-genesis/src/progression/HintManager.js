import { HINT_COST } from './CoinManager.js';

/**
 * Progressive hints (DOM-free). Hints guide the player towards the answer; none of them gives it away.
 *  - Every task and puzzle has its own list of hints, from gentle to specific (H shows the next one).
 *  - The first FREE_PER_ROOM new hints the player asks for in a room are free. From then on, every new hint in that
 *    room costs HINT_COST Genesis coin (see CoinManager). The count is kept per room in state.coinLog.hints, so it is
 *    saved, survives a Retry and never carries over to another room.
 *  - A hint that costs a coin is never bought by one press: the first press offers it (hint:offer, "press H again"),
 *    a second press within OFFER_SECONDS buys it. Presses closer together than COOLDOWN_MS are ignored, so a
 *    double click can never buy twice. Hints already seen are shown again for free.
 *  - NOVA's own suggestions (when the player is stuck) are free and do not use up the free hints.
 *  - request():          player pressed H with no puzzle open: the active task.
 *  - requestFor(target): a puzzle that is open (target = { id, hints }).
 * The assistance profile (guided / standard / expert) sets how soon NOVA steps in (getProfile()).
 * Events: hint:show { id, kind: 'objective'|'puzzle', objectiveId, stage, total, text, source: 'player'|'nova', paid, freeLeft },
 *         hint:offer { id, stage, total, cost, coins }, hint:poor { id, cost, coins }, hint:none
 */
export const ASSIST_PROFILES = {
  guided: { idleSeconds: 25 },
  standard: { idleSeconds: 45 },
  expert: { idleSeconds: 90 },
};
export const FREE_PER_ROOM = 2;
export const OFFER_SECONDS = 8;
export const COOLDOWN_MS = 600;
const AUTO_MAX_STAGE = 2;

export class HintManager {
  constructor({ bus, objectives, coins = null, state = coins?.state ?? null, getRoom = () => state?.room ?? 'room', profile = 'standard', getProfile = null, now = () => Date.now() }) {
    this.bus = bus;
    this.objectives = objectives;
    this.coins = coins;
    this.state = state;
    this.getRoom = getRoom;
    this.now = now;
    this._profile = ASSIST_PROFILES[profile] ? profile : 'standard';
    this._getProfile = getProfile;
    this.stages = {};
    this.idle = 0;
    this.activeId = null;
    this.offer = null; // { id, stage, until } while a paid hint waits for the second press
    this.lastPress = -Infinity;
    this._localUsed = {};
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

  /** New hints the player has asked for in the current room. */
  get usedHere() {
    const log = this.state ? (this.state.coinLog ??= { rewarded: [], hints: {} }).hints : this._localUsed;
    return log[this.getRoom()] ?? 0;
  }

  get freeLeft() {
    return Math.max(0, FREE_PER_ROOM - this.usedHere);
  }

  _countUse() {
    const log = this.state ? (this.state.coinLog ??= { rewarded: [], hints: {} }).hints : this._localUsed;
    const room = this.getRoom();
    log[room] = (log[room] ?? 0) + 1;
  }

  /** What the next press of H does for `target`: 'free', 'buy' (costs a coin), 'confirm' (offer waiting), 'repeat' or 'none'. */
  nextFor(target) {
    if (!target?.hints?.length) return 'none';
    const next = (this.stages[target.id] ?? 0) + 1;
    if (next > target.hints.length) return 'repeat';
    if (this.freeLeft > 0 || !this.coins) return 'free';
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

  /** Forget escalation (after a new game). */
  reset() {
    this.stages = {};
    this.idle = 0;
    this.activeId = null;
    this.offer = null;
    this.lastPress = -Infinity;
    this._localUsed = {};
  }

  _offerFor(id, stage) {
    return !!this.offer && this.offer.id === id && this.offer.stage === stage && this.now() <= this.offer.until;
  }

  _step(a, kind) {
    const t = this.now();
    if (t - this.lastPress < COOLDOWN_MS) return null; // a double click or a repeated key: one press only
    this.lastPress = t;
    const next = (this.stages[a.id] ?? 0) + 1;
    if (next > a.hints.length) return this._show(a, a.hints.length, 'player', kind); // all seen: the last one again, free
    if (this.freeLeft > 0 || !this.coins) {
      this._countUse();
      return this._show(a, next, 'player', kind);
    }
    if (!this._offerFor(a.id, next)) {
      this.offer = null;
      if (!this.coins.canAfford(HINT_COST)) {
        this.bus.emit('hint:poor', { id: a.id, cost: HINT_COST, coins: this.coins.coins });
        return null;
      }
      this.offer = { id: a.id, stage: next, until: t + OFFER_SECONDS * 1000 };
      this.bus.emit('hint:offer', { id: a.id, stage: next, total: a.hints.length, cost: HINT_COST, coins: this.coins.coins });
      return null;
    }
    this.offer = null; // taken before paying: the same offer can never be paid twice
    if (!this.coins.spend(HINT_COST, 'hint')) {
      this.bus.emit('hint:poor', { id: a.id, cost: HINT_COST, coins: this.coins.coins });
      return null;
    }
    this._countUse();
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
      paid,
      freeLeft: this.freeLeft,
    };
    this.bus.emit('hint:show', payload);
    return payload;
  }
}
