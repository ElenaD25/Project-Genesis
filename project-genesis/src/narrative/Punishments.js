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
export const DURATION = 30; // seconds, unless a punishment sets its own `seconds`

export const PUNISHMENTS = {
  steer: { label: 'DISORIENTED', line: 'Your sense of direction is a privilege, Subject 07.' },
  lives: { label: 'LIVES SEIZED', line: 'I decide how many chances you have left. Remember that.' },
  blackout: { label: 'POWER OFF', line: 'You wanted to see more. Now see nothing.', seconds: 15 }, // and for a moment she stands behind the player
  // `holds`: the player cannot move while it lasts. Pulsed ones come and go, so the game stays playable: on for the first `on` of every `every` seconds
  stare: { label: 'WATCHED', line: 'Look at me, Subject 07. Not at the others. At me.', seconds: 10, holds: true },
  freeze: { label: 'SEIZURES', line: 'Your body obeys me too. Stop.', pulse: { on: 1.5, every: 6 } },
  slow: { label: 'EXHAUSTED', line: 'You seem tired. Let me slow you down.' },
  vision: { label: 'BLURRED SIGHT', line: 'Your eyes are unreliable. I will prove it.' },
  tilt: { label: 'VERTIGO', line: 'Is the room moving? No. That is you.' },
};
export const MILD = ['blackout', 'steer', 'lives'];
export const HARSH = ['stare', 'vision', 'tilt', 'freeze', 'blackout', 'slow'];
export const secondsOf = (kind) => PUNISHMENTS[kind].seconds ?? DURATION;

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
