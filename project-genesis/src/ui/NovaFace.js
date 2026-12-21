import { NovaHead } from './NovaHead.js';

/**
 * Brings NOVA's 3D head (NovaHead.js) to life on a canvas: she blinks, turns her head, moves her mouth while a line is
 * spoken, and changes expression with the mood of the conversation.
 *
 * Moods: calm | pleased | cold | angry | watch (the giant stare) | lie (she turns away and blinks too much while denying something)
 */
// rgb is the light on her face, rgb2 the colour it turns into towards the back of the head
const MOODS = {
  calm: { rgb: [50, 160, 255], rgb2: [150, 60, 255], lid: 0.68, frown: 0, smile: 0.1, gaze: 0, yaw: -0.42, pitch: 0, lean: 0, jitter: 0 },
  pleased: { rgb: [60, 225, 235], rgb2: [70, 110, 255], lid: 0.6, frown: -0.3, smile: 0.9, gaze: 0, yaw: -0.36, pitch: 0.03, lean: 0, jitter: 0 },
  cold: { rgb: [150, 110, 255], rgb2: [255, 45, 160], lid: 0.46, frown: 0.7, smile: -0.35, gaze: 0, yaw: -0.3, pitch: -0.06, lean: 0, jitter: 0.3 },
  angry: { rgb: [255, 60, 95], rgb2: [190, 30, 255], lid: 0.8, frown: 1.2, smile: -0.6, gaze: 0, yaw: -0.16, pitch: 0.08, lean: 0.25, jitter: 0.8 },
  watch: { rgb: [45, 150, 255], rgb2: [165, 50, 255], lid: 0.74, frown: 0.75, smile: -0.25, gaze: 0, yaw: -0.24, pitch: 0.07, lean: 0.2, jitter: 0.2 },
  lie: { rgb: [120, 120, 255], rgb2: [225, 70, 255], lid: 0.62, frown: -0.5, smile: 0.3, gaze: -0.75, yaw: -0.62, pitch: 0.03, lean: 0, jitter: 0.15 },
};
const EASED = ['lid', 'frown', 'smile', 'gaze', 'yaw', 'pitch', 'lean', 'jitter'];
const BLINK = 0.16; // seconds

let head; // one 3D head shared by every canvas; null when WebGL is not available for it
function sharedHead() {
  if (head === undefined) {
    try {
      head = new NovaHead();
    } catch {
      head = null; // the conversation still works without the picture
    }
  }
  return head;
}

export class NovaFace {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.calmMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.mood = 'calm';
    this.now = { ...MOODS.calm, rgb: [...MOODS.calm.rgb], rgb2: [...MOODS.calm.rgb2] };
    this.speaking = false;
    this.miming = 0;
    this.mouth = 0;
    this.glitch = 0;
    this.blinkIn = 2;
    this.t = 0;
    this.servo = { yaw: 0, pitch: 0, roll: 0, toYaw: 0, toPitch: 0, toRoll: 0, next: 1 };
    this._raf = 0;
    this._last = 0;
  }

  /** Builds the head and its shaders ahead of time, so the first conversation opens without a pause. */
  prepare() {
    if (sharedHead()) this._render(64);
  }

  show(mood = 'calm') {
    if (!sharedHead()) return;
    this.mood = MOODS[mood] ? mood : 'calm';
    // The small reaction: a twitch of static as her expression changes for the worse
    this.glitch = { cold: 0.5, angry: 0.9, lie: 0.3 }[this.mood] ?? 0;
    if (this.mood === 'lie') this.blinkIn = 0.3;
    this.canvas.classList.remove('hidden');
    if (this._raf) return;
    this._last = performance.now();
    const loop = (ms) => {
      this._raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (ms - this._last) / 1000));
      this._last = ms;
      this._update(dt);
      this._draw();
    };
    this._raf = requestAnimationFrame(loop);
  }

  /** Moves the mouth for a while without sound (voice off or not available). */
  mime(seconds) {
    this.miming = seconds;
  }

  hide() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this.speaking = false;
    this.miming = 0;
    this.canvas.classList.add('hidden');
  }

  _update(dt) {
    this.t += dt;
    const to = MOODS[this.mood];
    const k = 1 - Math.exp(-7 * dt);
    for (const p of EASED) this.now[p] += (to[p] - this.now[p]) * k;
    for (const p of ['rgb', 'rgb2']) this.now[p] = this.now[p].map((c, i) => c + (to[p][i] - c) * k);
    this.miming = Math.max(0, this.miming - dt);
    const open = this.speaking || this.miming > 0 ? 0.1 + 0.8 * Math.abs(Math.sin(this.t * 11) * Math.sin(this.t * 6.3 + 1)) : 0;
    this.mouth += (open - this.mouth) * (1 - Math.exp(-22 * dt));
    this.glitch = Math.max(0, this.glitch - dt);
    // Her head holds perfectly still, then moves to a new angle in one short, exact motion, like a servo
    const s = this.servo;
    s.next -= dt;
    if (s.next <= 0) {
      s.next = 1.2 + Math.random() * 2.2;
      s.toYaw = (Math.random() - 0.5) * 0.2;
      s.toPitch = (Math.random() - 0.5) * 0.09;
      s.toRoll = (Math.random() - 0.5) * 0.12;
    }
    const m = 1 - Math.exp(-14 * dt);
    s.yaw += (s.toYaw - s.yaw) * m;
    s.pitch += (s.toPitch - s.pitch) * m;
    s.roll += (s.toRoll - s.roll) * m;
    this.blinkIn -= dt;
    if (this.blinkIn < -BLINK) this.blinkIn = this.mood === 'lie' ? 0.35 + Math.random() * 0.6 : this.mood === 'angry' ? 6 : 2 + Math.random() * 3;
  }

  _render(size) {
    const { now, t } = this;
    const idle = this.calmMotion ? 0 : 1;
    // Eyelids close and open again within one blink
    const blink = this.blinkIn < 0 ? Math.sin(Math.min(1, -this.blinkIn / BLINK) * Math.PI) : 0;
    return head.render(size, {
      rgb: now.rgb,
      rgb2: now.rgb2,
      time: this.calmMotion ? 0 : t,
      open: this.mouth,
      smile: now.smile,
      frown: now.frown,
      lid: now.lid * (1 - blink),
      gaze: now.gaze - (now.yaw + idle * this.servo.yaw) * 0.75, // the eyes stay on the player while the head turns
      gazeY: -now.pitch,
      yaw: now.yaw + idle * (this.servo.yaw + now.jitter * 0.012 * Math.sin(t * 37)),
      pitch: now.pitch + idle * (this.servo.pitch + this.mouth * 0.02),
      roll: idle * this.servo.roll,
      lean: now.lean,
    });
  }

  _draw() {
    const { g, canvas } = this;
    // Measured here, not in show(): the panel around the canvas may still be hidden at that moment
    const px = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(900, Math.round(canvas.clientWidth * px));
    if (!size) return;
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    const picture = this._render(size);
    g.clearRect(0, 0, size, size);
    g.drawImage(picture, 0, 0);
    if (this.glitch > 0 && !this.calmMotion) this._tear(size);
  }

  /** Static: a few horizontal slices of the picture slip sideways. */
  _tear(size) {
    const { g, canvas } = this;
    const step = Math.floor(this.t * 14); // hold each tear for a moment instead of flickering every frame
    for (let i = 0; i < 4; i++) {
      const n = Math.abs(Math.sin(step * 12.9 + i * 78.2) * 43758.5) % 1;
      const y = Math.round((0.12 + n * 0.7) * size);
      const h = Math.round((0.03 + n * 0.06) * size);
      const dx = (((n * 57) % 1) - 0.5) * 0.22 * size;
      g.drawImage(canvas, 0, y, size, h, dx, y, size, h);
    }
  }
}
