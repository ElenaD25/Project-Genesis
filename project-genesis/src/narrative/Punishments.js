/**
 * NOVA's punishments for things that are "not your concern" (DOM-free). Only ever ONE at a time, for a limited time:
 * however many questions were asked in a conversation, closing it brings a single punishment, and a new one
 * replaces the one still running. They are harmless: no life, item, digit or progress is ever touched.
 *
 *  strike(topic, { line })  something unwanted happened. A forbidden topic (the other subjects, the figure in the
 *                           glass) draws from the harsher list. `line` replaces what NOVA says as it begins.
 *  update(dt, canBegin)     a waiting punishment only begins when `canBegin` (the player is in control, no panel open)
 *  The `on` handlers do the visible work: on[kind](true | false). Movement ones are read with is(kind).
 */
export const DURATION = 30; // seconds, unless a punishment sets its own `seconds` (only the false life count still uses it)

export const PUNISHMENTS = {
  steer: { label: 'DISORIENTED', line: 'Your sense of direction is a privilege, Subject 07.', seconds: 13 },
  lives: { label: 'LIVES SEIZED', line: 'I decide how many chances you have left. Remember that.' },
  blackout: { label: 'POWER OFF', line: 'You wanted to see more. Now see nothing.', seconds: 15 }, // and for a moment she stands behind the player
  // `holds`: the player cannot move while it lasts. Pulsed ones come and go, so the game stays playable: on for the first `on` of every `every` seconds
  stare: { label: 'WATCHED', line: 'Look at me, Subject 07. Not at the others. At me.', seconds: 5, holds: true },
  freeze: { label: 'SEIZURES', line: 'Your body obeys me too. Stop.', seconds: 10, pulse: { on: 1.5, every: 5 } },
  slow: { label: 'EXHAUSTED', line: 'You seem tired. Let me slow you down.', seconds: 10 },
  vision: { label: 'BLURRED SIGHT', line: 'Your eyes are unreliable. I will prove it.', seconds: 10 },
  tilt: { label: 'VERTIGO', line: 'Is the room moving? No. That is you.', seconds: 10 },
};
export const MILD = ['blackout', 'steer', 'lives'];
export const HARSH = ['stare', 'vision', 'tilt', 'freeze', 'blackout', 'slow'];
export const secondsOf = (kind) => PUNISHMENTS[kind].seconds ?? DURATION;

/**
 * What a body out of control does to the player's steering, `t` seconds into the punishment.
 *  turn: radians the direction of walking is off; forward / strafe: added to the player's own input (they move the
 *  player even with no key held); look: radians per second the view drifts away by itself.
 */
export function unsteadiness(kind, t) {
  if (kind === 'tilt') {
    // Long slow waves: the floor seems to lean one way, then the other
    return {
      turn: 0.75 * Math.sin(t * 0.9) + 0.35 * Math.sin(t * 2.3 + 1),
      forward: 0.3 * Math.sin(t * 1.1 + 2),
      strafe: 0.5 * Math.sin(t * 0.7),
      look: 0.45 * Math.sin(t * 0.8 + 0.5),
    };
  }
  if (kind === 'freeze') {
    // Twitches: a sudden stagger in a random direction, a moment of control, the next one
    const n = Math.floor(t / 0.8);
    const rnd = (k) => { const x = Math.sin((n + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    if (t - n * 0.8 < 0.4) {
      const a = rnd(1) * Math.PI * 2;
      return { turn: (rnd(2) - 0.5) * 2.4, forward: 1.1 * Math.cos(a), strafe: 1.1 * Math.sin(a), look: (n % 2 ? -1 : 1) * (0.7 + rnd(3)) };
    }
  }
  return { turn: 0, forward: 0, strafe: 0, look: 0 };
}

export class Punishments {
  constructor({ on = {}, say = () => {} } = {}) {
    this.on = on;
    this.say = say;
    this.active = null;
    this.left = 0;
    this.lit = false; // is the effect applied right now (pulsed ones switch on and off)
    this._clear();
  }

  _clear() {
    this.waiting = null;
    this.given = { mild: 0, harsh: 0 };
  }

  strike(topic = null, { line = null } = {}) {
    // Several questions in one conversation are still one punishment: the worst of them decides
    this.waiting = { harsh: !!topic || !!this.waiting?.harsh, line: line ?? this.waiting?.line ?? null };
  }

  is(kind) {
    return this.active === kind && this.lit;
  }

  /** Is the player held in place right now? */
  get holding() {
    return this.lit && (this.active === 'freeze' || !!PUNISHMENTS[this.active].holds);
  }

  update(dt, canBegin = true) {
    if (this.waiting && canBegin) return this._begin();
    if (!this.active) return;
    this.left -= dt;
    if (this.left <= 0) return this._stop();
    const { pulse } = PUNISHMENTS[this.active];
    if (pulse) this._light((secondsOf(this.active) - this.left) % pulse.every < pulse.on);
  }

  _begin() {
    const { harsh, line } = this.waiting;
    this._stop();
    this.waiting = null;
    const list = harsh ? HARSH : MILD;
    this.active = list[this.given[harsh ? 'harsh' : 'mild']++ % list.length];
    this.left = secondsOf(this.active);
    this._light(true);
    this.say(line ?? PUNISHMENTS[this.active].line);
  }

  _light(on) {
    if (on === this.lit) return;
    this.lit = on;
    this.on[this.active]?.(on);
  }

  _stop() {
    if (this.active) this._light(false);
    this.active = null;
    this.left = 0;
  }

  reset() {
    this._stop();
    this._clear();
  }
}
