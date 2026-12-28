import * as THREE from 'three';
import { INTRO } from '../data/intro.js';
import { lerpAngle } from '../player/PlayerController.js';
import { HomeSet, HOME } from '../world/HomeSet.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp01(x) ** 2 * (3 - 2 * clamp01(x));
const FADE = 0.8;
const MEMORY = 1.6; // light level of the past: brighter than the room is now
const OVERRUN = 6; // seconds a shot may wait for NOVA to finish speaking
const POD = { x: -7, y: 0.3, z: 5.5 };
const EAST = Math.PI / 2; // out of the pod
/** Where the player takes over. */
// Turned towards the room (the desk and the terminal), with the glass partition off to the left, out of view
export const HANDOVER = { x: -3.2, z: 5, facing: Math.PI - 0.6, yaw: -0.6 };

/**
 * Plays data/intro.js in the Reception Room with the real avatar, pod and lights; it begins in the player's living room.
 * The game calls update() before and film() after its own camera has moved. `onEnd` runs once, also when skipped.
 */
export class Intro {
  constructor({ ui, voice, sfx, env, player, model, room, camera, setFade, onEnd }) {
    Object.assign(this, { ui, voice, sfx, env, player, model, camera, setFade, onEnd });
    this.glass = room.props.get('pod-glass');
    this.lamps = ['pod-base', 'pod-cap'].map((id) => room.props.get(id));
    this.group = room.group;
    this.glassY = this.glass.position.y;
    this.glassH = this.glass.geometry.parameters.height;
    this.home = new HomeSet();
    this.group.add(this.home.group);
    this.cam = new THREE.PerspectiveCamera();
    this.look = new THREE.Vector3();
    this.blend = 1; // 1 = the intro's camera, 0 = the player's
    this.index = -1;
    this.over = false;
    this._next();
  }

  get shot() {
    return INTRO[this.index];
  }

  get talking() {
    return this.voice.current?.channel === 'talk';
  }

  _next() {
    this.index++;
    this.t = 0;
    this.said = 0;
    this.cues = new Set();
    if (!this.shot) return this.end();
    this.ui.introShot(this.shot);
    this.setFade(1);
    if (!this.shot.home) this._leaveHome();
    this.model.body.rotation.set(0, 0, 0);
    this.model.body.position.z = 0;
    this.env.power = this.shot.light ?? (this.shot.memory ? MEMORY : 0); // each time has its own light, from the first frame
    this.env.setPower(this.env.power);
  }

  update(dt) {
    if (this.over) return;
    this.t += dt;
    const { lines, dur, black, id } = this.shot;
    const line = lines[this.said];
    if (line && this.t >= line.at && (!this.talking || this.t > dur + OVERRUN)) {
      this.said++;
      this.ui.introLine(line.text);
      this.voice.converse([line.text], { tone: line.tone ?? 'narrate' });
    }
    this[`_${id}`]?.(this.t, dt);
    const last = this.index === INTRO.length - 1;
    const waiting = this.said < lines.length || this.talking;
    if (this.t >= dur && !waiting) this.endAt ??= this.t + (last ? 0 : FADE);
    if (this.t >= dur + OVERRUN) this.endAt ??= this.t + (last ? 0 : FADE);
    const out = this.endAt == null ? 0 : 1 - (this.endAt - this.t) / FADE;
    this.setFade(black ? 1 : Math.max(1 - this.t / FADE, last ? 0 : out, 0));
    if (this.endAt != null && this.t >= this.endAt) {
      this.endAt = null;
      this._next();
    }
  }

  /** Puts the intro's camera in place of the player's, or on the way between the two. */
  film() {
    if (this.over || this.shot.black) return;
    this.cam.lookAt(this.look);
    this.camera.position.lerp(this.cam.position, this.blend);
    this.camera.quaternion.slerp(this.cam.quaternion, this.blend);
  }

  /** The end, or the player skipped: everything is put back as the room expects it. */
  end() {
    if (this.over) return;
    this.over = true;
    this._leaveHome();
    this._glass(0);
    for (const m of this.lamps) {
      m.material.emissive.setHex(m.userData.baseEmissive);
      m.material.emissiveIntensity = m.userData.baseIntensity;
    }
    if (this.mist) {
      this.group.remove(this.mist);
      this.mist.children[0].material.map.dispose();
      for (const s of this.mist.children) s.material.dispose();
    }
    this.model.body.rotation.set(0, 0, 0);
    this.model.body.position.z = 0;
    this.env.setPower(1);
    this.voice.stopConversation();
    this.setFade(0);
    this.ui.introShot(null);
    this.player.pose(HANDOVER.x, 0, HANDOVER.z, HANDOVER.facing, 0);
    this.onEnd();
  }

  // ------------------------------------------------------------------ the shots

  _cue(name, when, fn) {
    if (when && !this.cues.has(name)) {
      this.cues.add(name);
      fn();
    }
  }

  /** `keys`: [time, x, z, y = 0]. Walks between them, facing the way it goes (or `facing` when standing still). */
  _walk(dt, keys, facing) {
    let i = keys.findIndex((k) => k[0] > this.t) - 1;
    if (i === -2) i = keys.length - 1;
    const a = keys[Math.max(0, i)];
    const b = keys[Math.min(keys.length - 1, Math.max(0, i) + 1)];
    const k = b === a ? 1 : clamp01((this.t - a[0]) / (b[0] - a[0]));
    const dx = b[1] - a[1];
    const dz = b[2] - a[2];
    const dist = Math.hypot(dx, dz);
    const walking = k < 1 && dist > 0.01;
    const want = walking && facing == null ? Math.atan2(dx, dz) : (facing ?? this.player.facing);
    const turned = this.t <= dt * 1.5 ? want : lerpAngle(this.player.facing, want, 1 - Math.exp(-5 * dt));
    this.player.pose(a[1] + dx * k, (a[3] ?? 0) + ((b[3] ?? 0) - (a[3] ?? 0)) * k, a[2] + dz * k, turned, walking ? dist / (b[0] - a[0]) : 0, dt);
  }

  /** 0 = closed, 1 = drawn up into the cap of the pod. */
  _glass(open) {
    const s = Math.max(0.03, 1 - open);
    this.glass.scale.y = s;
    this.glass.position.y = this.glassY + (this.glassH * (1 - s)) / 2;
  }

  _lamp(color, level) {
    for (const m of this.lamps) {
      m.material.emissive.setHex(color);
      m.material.emissiveIntensity = level;
    }
  }

  _camera(from, to, k) {
    this.cam.position.set(...from.map((v, i) => v + (to[i] - v) * smooth(k)));
  }

  _follow(height) {
    const p = this.player.position;
    this.look.set(p.x, p.y + height, p.z);
  }

  _leaveHome() {
    this.home?.dispose();
    this.home = null;
  }

  /** On the sofa, feet on the low table. `lean` = how far forward, towards the screen. */
  _sit(dt, lean) {
    this.player.pose(HOME.x, -0.33, HOME.z - 0.45, 0, 0, dt);
    this.model.legL.rotation.x = this.model.legR.rotation.x = -1.5;
    this.model.armL.rotation.x = this.model.armR.rotation.x = -0.5 - lean;
    this.model.body.rotation.x = lean * 0.6;
    this.model.body.position.z = -lean * 0.45; // bend at the hips, not at the feet
  }

  /** An ordinary evening: slumped on the sofa, the city in the window behind. */
  _evening(t, dt) {
    this._sit(dt, 0.06 * Math.sin(t * 0.7));
    this.model.armR.rotation.x = -0.9 + 0.15 * smooth((t - 6) / 1.5); // a phone in the hand, then not
    this._camera([HOME.x - 1.4, 1.3, HOME.z + 1.9], [HOME.x - 0.7, 1.45, HOME.z + 1.3], t / this.shot.dur);
    this.look.set(HOME.x + 0.4, 1.2, HOME.z - 3);
  }

  _advert(t, dt) {
    this._sit(dt, 0.4 * smooth((t - 7.6) / 1.6)); // the call for volunteers gets their attention
    this.home.draw(t);
    this._cue('jingle', t > 0.3, () => this.sfx.hint());
    this._camera([HOME.x + 1.5, 1.9, HOME.z - 3.1], [HOME.x + 0.8, 1.65, HOME.z - 1.8], t / this.shot.dur);
    this.look.set(HOME.x + 0.1, 1.5, HOME.z + 3);
  }

  _apply(t, dt) {
    this._sit(dt, 0.4 + 0.03 * Math.sin(t * 5) * (t < 6.5 ? 1 : 0));
    this.home.draw(8 + t);
    for (const at of [1.8, 2.9, 4.2, 5.4]) this._cue(`field${at}`, t > at, () => this.sfx.blip());
    this._cue('sent', t > 6.8, () => this.sfx.complete());
    this._camera([HOME.x - 1.5, 1.45, HOME.z + 2.1], [HOME.x - 1.2, 1.4, HOME.z + 1.8], t / this.shot.dur);
    this.look.set(HOME.x + 1.15, 1.05, HOME.z - 0.5);
  }

  _arrival(t, dt) {
    this._walk(dt, [[0, 0, 7.2], [4.5, 0, 2.6], [6.5, 0, 2.6], [10.5, 0, -3]], t > 4.5 && t < 6.5 ? 0.5 * Math.sin((t - 4.5) * 1.6) + Math.PI : null);
    this._camera([2.4, 1.2, 0.5], [2.2, 1.7, -4.2], t / this.shot.dur);
    this._follow(1.2);
  }

  _pod(t, dt) {
    // NOVA says there was no hesitation. There was.
    if (t < 6.6) this._walk(dt, [[0, -3.2, 5.5], [1.9, -5.4, 5.5], [2.6, -5.4, 5.5], [3.2, -5.05, 5.5], [6.6, -5.05, 5.5]], -EAST);
    else this._walk(dt, [[6.6, -5.05, 5.5], [7.5, -5.9, 5.5], [7.8, -6.2, 5.5, POD.y], [8.5, POD.x, POD.z, POD.y]], t < 8.5 ? -EAST : EAST);
    this._cue('shut', t > 9.6, () => this.sfx.door());
    this._glass(1 - smooth((t - 9.6) / 1.5));
    this._lamp(0x22d3ee, 0.05 + 0.2 * smooth((t - 9.6) / 1.5));
    this._camera([-3.4, 1.9, 2.6], [-4, 1.6, 3.5], t / this.shot.dur);
    this.look.set(-6.3, 1.35, 5.4);
  }

  _sleep(t, dt) {
    this._stand(dt);
    this.model.body.rotation.x = 0.2 * smooth((t - 4.5) / 4);
    this._lamp(0x22d3ee, 0.25 + 0.12 * Math.sin(t * 5));
    this.env.setPower(MEMORY - (MEMORY - 0.12) * smooth((t - 1.5) / 7.5));
    this._camera([-4.3, 1.9, 5.2], [-5.4, 2, 5.5], t / this.shot.dur);
    this.look.set(POD.x, 1.85, POD.z);
  }

  _gap() {
    this._cue('static', this.t > 0.5, () => this.sfx.glitch());
  }

  _wake(t, dt) {
    const OPEN = 3.4;
    const HAND = this.shot.dur - 3;
    if (t < 6) this._stand(dt);
    else this._walk(dt, [[6, POD.x, POD.z, POD.y], [7, -6.1, 5.5, POD.y], [7.35, -5.75, 5.5], [8.8, -5.6, 5.5], [11.6, HANDOVER.x, HANDOVER.z]], t > 11.4 ? HANDOVER.facing : null);
    // Slumped against the glass, then unsteady on the feet
    const body = this.model.body.rotation;
    body.x = 0.24 * (1 - smooth((t - 4.6) / 1.4)) + 0.3 * smooth((t - 7) / 0.5) * (1 - smooth((t - 8.6) / 2));
    body.z = 0.1 * Math.sin((t - 6) * 2.4) * smooth((t - 6) / 0.5) * (1 - smooth((t - 9) / 2.4));

    this._cue('alarm', t > 0.3, () => this.sfx.error());
    this._lamp(t < OPEN ? 0xff3b6b : 0x22d3ee, t < OPEN ? 1 + 0.8 * Math.sin(t * 7) : 0.7 * (1 - smooth((t - 11) / 2)));
    // The lights come back with a stutter
    this.env.setPower(t < 0.4 ? 0.15 : t < OPEN ? 0.32 : t < OPEN + 1 && Math.sin(t * 34) > 0.2 ? 0.25 : 1);
    this._cue('open', t > OPEN, () => {
      this.sfx.door();
      this.mist = makeMist();
      this.group.add(this.mist);
    });
    this._cue('step', t > 7.3, () => this.sfx.interact());
    this._cue('close', t > 11.5, () => this.sfx.door());
    this._cue('quiet', t > HAND, () => this.ui.introLine(''));
    this._glass(smooth((t - OPEN) / 1.6) * (1 - smooth((t - 11.5) / 1.6)));
    this.mist?.children.forEach((s) => {
      const age = t - OPEN - s.userData.delay;
      const k = clamp01(age / 6);
      s.position.set(POD.x + s.userData.dx * (0.7 + 1.8 * k), s.userData.y * (1 - 0.6 * k), POD.z + s.userData.dz * (0.7 + 1.8 * k));
      s.scale.setScalar(1 + 1.8 * k);
      s.material.opacity = age < 0 ? 0 : 0.26 * smooth(age / 0.5) * (1 - k);
    });

    this._camera([-4.6, 1.5, 5.9], [-2.1, 1.6, 2.9], (t - 5) / 5);
    this._follow(1.25);
    this.blend = 1 - smooth((t - HAND) / 2.8);
  }

  _stand(dt) {
    this.player.pose(POD.x, POD.y, POD.z, EAST, 0, dt);
  }
}

/** Cold mist that spills out as the pod opens. */
function makeMist() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(215, 240, 255, 1)');
  grad.addColorStop(1, 'rgba(215, 240, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  const group = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false }));
    const a = i * 2.4;
    s.userData = { dx: Math.cos(a), dz: Math.sin(a), y: 0.4 + (i % 5) * 0.32, delay: (i % 4) * 0.3 };
    group.add(s);
  }
  return group;
}
