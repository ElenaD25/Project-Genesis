/**
 * Tiny synthesized sound effects (WebAudio, no asset files). Everything is wrapped in try/catch:
 * audio must never break gameplay. The full AudioManager (ambience, music, volume sliders) comes later.
 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.3;
  }

  /** Call from a user gesture (e.g. the start button). */
  unlock() {
    try {
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (C) this.ctx = new C();
      }
      if (this.ctx && this.ctx.resume) this.ctx.resume();
    } catch {
      /* no audio available */
    }
  }

  setVolume(v) {
    this.volume = 0.3 * Math.min(1, Math.max(0, v));
  }

  setMuted(m) {
    this.muted = !!m;
  }

  error() {
    this._tone(180, 0.28, { type: 'sawtooth', gain: 0.4, slideTo: 110 });
  }

  digit() {
    [660, 880, 1320].forEach((f, i) => this._tone(f, 0.2, { type: 'triangle', gain: 0.6, when: i * 0.09 }));
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, dur, { type = 'sine', gain = 1, when = 0, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(this.volume * gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.05);
    } catch {
      /* ignore */
    }
  }

  interact() {
    this._tone(520, 0.12, { type: 'triangle', gain: 0.6 });
  }

  blip() {
    this._tone(740, 0.1, { type: 'sine', gain: 0.5 });
  }

  hint() {
    this._tone(440, 0.18, { type: 'sine', gain: 0.6 });
    this._tone(660, 0.22, { type: 'sine', gain: 0.5, when: 0.12 });
  }

  complete() {
    this._tone(587, 0.14, { type: 'triangle', gain: 0.7 });
    this._tone(880, 0.22, { type: 'triangle', gain: 0.7, when: 0.12 });
  }

  chime() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.45, { type: 'sine', gain: 0.7, when: i * 0.14 }));
  }

  /** Tape playback: a short rising hiss-and-click, standing in for the recorded voice. */
  recording() {
    this._tone(220, 0.5, { type: 'sawtooth', gain: 0.18, slideTo: 330 });
    [0, 0.25, 0.5, 0.75].forEach((w) => this._tone(1800, 0.03, { type: 'square', gain: 0.12, when: w }));
  }

  /** NOVA starts to speak: two very short, quiet data ticks. */
  nova() {
    this._tone(1480, 0.04, { type: 'sine', gain: 0.22 });
    this._tone(2220, 0.05, { type: 'sine', gain: 0.16, when: 0.05 });
  }

  /** NOVA's displeasure: a burst of digital static over a falling tone. */
  glitch() {
    [310, 95, 540, 130, 220].forEach((f, i) => this._tone(f, 0.05, { type: 'square', gain: 0.22, when: i * 0.055 }));
    this._tone(160, 0.6, { type: 'sawtooth', gain: 0.3, when: 0.2, slideTo: 45 });
  }

  door() {
    this._tone(90, 1.6, { type: 'sawtooth', gain: 0.35, slideTo: 200 });
    this._tone(300, 1.4, { type: 'sine', gain: 0.25, when: 0.2, slideTo: 600 });
  }
}
