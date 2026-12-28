/**
 * NOVA's irritation (Chapter 3, data/level.js `nova: 'irritated'`). Words and face only: it never costs the player
 * anything (no lives, no coins, no punishments). DOM-free, so the logic tests can drive it.
 *
 * She grows irritated when the player:
 *  - asks about Subject 04 again (the second question about Subject 04 in the chapter, and every one after it),
 *  - keeps staring at the glass (the "noticed" moment of world/GlassShadow.js),
 *  - lingers in a room once its corridor exit is open: remarks at 30, 60 and 90 seconds, once each per room.
 *
 * Saved without a new save format, in state.narrative.choices (SaveManager keeps number values there):
 *  'nova.irritation'  how many times she has been irritated (a hidden count, for later chapters and the endings)
 *  'nova.asked04'     how many questions about Subject 04 she was asked in an irritated chapter
 * and as flags: nova.linger.<room>.<n> (remark n of that room was made; n = 0, 1, 2).
 * The linger timer itself is not saved: after loading it starts again, and the remarks already made are not repeated.
 */
export const LINGER_AT = [30, 60, 90];

export const LINGER_LINES = [
  'The door is open, Subject 07. Please proceed.',
  'You are finished here. There is no reason to stay.',
  'Your delay has been recorded, Subject 07.',
];

export const ASKED_LINES = [
  'You have asked about Subject 04 before, Subject 07.',
  'That is enough questions about Subject 04.',
  'I will not discuss Subject 04 again. Noted.',
];

export const STARE_LINES = [
  'Stop looking at the glass, Subject 07.',
  'There is nothing behind the glass. I have told you that.',
  'Every time you look, I note it.',
];

const count = (state, key) => {
  const v = state.narrative.choices[key];
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
};

export class NovaMood {
  constructor(state) {
    this.state = state;
    this.room = null;
    this.t = 0;
    this._stared = 0;
  }

  get irritation() {
    return count(this.state, 'nova.irritation');
  }

  get asked() {
    return count(this.state, 'nova.asked04');
  }

  irritate() {
    this.state.narrative.choices['nova.irritation'] = this.irritation + 1;
    return this.irritation;
  }

  /** A question about Subject 04 was asked. Returns NOVA's remark (from the second question on) or null. */
  asked04() {
    const n = this.asked + 1;
    this.state.narrative.choices['nova.asked04'] = n;
    if (n < 2) return null;
    this.irritate();
    return ASKED_LINES[Math.min(n - 2, ASKED_LINES.length - 1)];
  }

  /** NOVA caught the player staring at the glass. Returns her remark. */
  stared() {
    this.irritate();
    return STARE_LINES[this._stared++ % STARE_LINES.length];
  }

  /** A new room (or a load, a retry): the linger timer starts again. */
  enter(roomId) {
    this.room = roomId;
    this.t = 0;
  }

  /**
   * Advance the linger timer. `exitOpen`: the room's corridor exit is open; `active`: the game is running (not paused,
   * not a menu); `canSpeak`: NOVA may talk right now (otherwise a due remark waits). Returns the remark to say, or null.
   */
  step(dt, { roomId, exitOpen, active, canSpeak }) {
    if (roomId !== this.room) this.enter(roomId);
    if (!exitOpen || !active) return null;
    this.t += dt;
    if (!canSpeak) return null;
    for (const [n, at] of LINGER_AT.entries()) {
      const flag = `nova.linger.${roomId}.${n}`;
      if (this.state.getFlag(flag)) continue;
      if (this.t < at) return null;
      this.state.setFlag(flag, true);
      this.irritate();
      return LINGER_LINES[n];
    }
    return null;
  }
}
