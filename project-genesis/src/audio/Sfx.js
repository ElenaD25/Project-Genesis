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

  /** Breath through a gap: soft noise rising and falling in a few syllables, under a whisper from the glass. */
  whisper() {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const len = 2.2;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 2200;
      band.Q.value = 0.9;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      [0.15, 0.55, 0.9, 1.35, 1.7].forEach((at, i) => {
        g.gain.exponentialRampToValueAtTime(this.volume * (0.09 + 0.03 * (i % 2)), t + at);
        g.gain.exponentialRampToValueAtTime(this.volume * 0.015, t + at + 0.22);
      });
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(band);
      band.connect(g);
      g.connect(ctx.destination);
      src.start(t);
      src.stop(t + len);
      this._breath = { src, g, until: t + len };
    } catch {
      /* ignore */
    }
  }

  /** Cut the whisper's breath sound short (NOVA starts speaking, or the player walks on). */
  stopWhisper() {
    const b = this._breath;
    this._breath = null;
    if (!b || !this.ctx || this.ctx.currentTime >= b.until) return;
    try {
      const t = this.ctx.currentTime;
      b.g.gain.cancelScheduledValues(t);
      b.g.gain.setValueAtTime(Math.max(0.0001, b.g.gain.value), t);
      b.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      b.src.stop(t + 0.15);
    } catch {
      /* ignore */
    }
  }

  door() {
    this._tone(90, 1.6, { type: 'sawtooth', gain: 0.35, slideTo: 200 });
    this._tone(300, 1.4, { type: 'sine', gain: 0.25, when: 0.2, slideTo: 600 });
  }
}
