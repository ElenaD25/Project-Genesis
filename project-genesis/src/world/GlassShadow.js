import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const HEIGHT = 2.1;
const WIDTH = 1.4;
const SEEN_AFTER = 1.5; // seconds of clear view, over one or more glimpses, before the player "has seen" it
const GLIMPSE = [1.5, 3.5]; // seconds it stays
const ABSENCE = [7, 16]; // seconds it is gone in between
const CAUGHT_AFTER = 3; // seconds of looking for it before NOVA notices
const LOOK_ANGLE = 0.3; // radians off the centre of the view that still count as looking at it
export const FADED = 0.3; // how solid the figure in the glass ever gets: a faint presence, not a clear figure
const TOO_CLOSE = 1.5; // walk right up to the glass and there is nobody there

const textures = {};
/**
 * A figure shaped like the player's own avatar (the same head and short hair, rounded shoulders, jumpsuit, collar),
 * dark against a pale haze so it reads in a dark room. `soft`: blurred, for the figure in the glass (Subject 04), which
 * is only ever an indistinct presence; the figure that stands behind the player in the dark keeps the sharp version.
 */
function figureTexture(soft = false) {
  const key = soft ? 'soft' : 'sharp';
  if (textures[key]) return textures[key];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  if (soft) g.filter = 'blur(5px)'; // no hard edges: a shape you are not sure you saw
  const haze = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  haze.addColorStop(0, 'rgba(150, 200, 235, 0.8)');
  haze.addColorStop(0.55, 'rgba(110, 130, 210, 0.38)');
  haze.addColorStop(1, 'rgba(90, 80, 180, 0)');
  g.save();
  g.translate(128, 175);
  g.scale(120, 185);
  g.fillStyle = haze;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  g.filter = 'blur(2px)';
  // Drawn to the proportions of the player's avatar (player/CharacterModel.js) at 1 m = 182.9 px, feet at the bottom:
  // the same short hair, rounded shoulders, jumpsuit narrowing to the belt, arms a little away from the body
  const dark = 'rgba(4, 3, 12, 0.96)';
  const fade = g.createLinearGradient(0, 230, 0, 384); // the legs fade out, as if standing in mist
  fade.addColorStop(0, dark);
  fade.addColorStop(0.7, 'rgba(4, 3, 12, 0.85)');
  fade.addColorStop(1, 'rgba(4, 3, 12, 0)');
  const ellipse = (x, y, rx, ry) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  const round = (x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  g.fillStyle = dark;
  ellipse(128, 73, 24, 29); // head
  ellipse(128, 66, 25, 27); // the hair, a little fuller at the back and top
  ellipse(105, 75, 4, 7); // ears
  ellipse(151, 75, 4, 7);
  round(117, 92, 22, 22, 6); // neck
  g.beginPath(); // shoulders and chest, narrowing to the waist
  g.moveTo(90, 124);
  g.quadraticCurveTo(92, 112, 112, 111);
  g.lineTo(144, 111);
  g.quadraticCurveTo(164, 112, 166, 124);
  g.lineTo(159, 196);
  g.lineTo(97, 196);
  g.closePath();
  g.fill();
  round(98, 190, 60, 34, 8); // waist and belt
  round(104, 212, 48, 34, 16); // hips
  for (const side of [-1, 1]) {
    // Upper arm, forearm and hand, hanging slightly out
    g.save();
    g.translate(128 + side * 49, 121);
    g.rotate(-side * 0.06);
    round(-11, -6, 22, 60, 11);
    round(-10, 50, 20, 56, 10);
    ellipse(0, 112, 8, 11);
    g.restore();
    ellipse(128 + side * 45, 125, 14, 12); // the round of the shoulder
  }
  g.fillStyle = fade;
  for (const side of [-1, 1]) {
    round(128 + side * 18 - 14, 226, 28, 80, 13); // thigh
    round(128 + side * 18 - 12, 302, 24, 74, 11); // shin
    round(128 + side * 18 - 13, 372, 26, 12, 6); // shoe
  }
  g.filter = 'blur(1.5px)';
  g.fillStyle = 'rgba(120, 230, 255, 0.55)'; // the collar and the cuffs, faintly lit like the avatar's
  g.beginPath();
  g.ellipse(128, 111, 16, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(64, 220, 18, 4); // the arms hang 0.06 rad out, so the cuffs sit a little wide
  g.fillRect(174, 220, 18, 4);
  g.strokeStyle = 'rgba(120, 230, 255, 0.45)'; // the badge on the chest, too dim to read
  g.lineWidth = 2;
  g.strokeRect(137, 144, 18, 12);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures[key] = texture;
  return texture;
}

/**
 * The figure behind one pane of glass. It keeps level with the player, always on the far side of the glass, a moment
 * late: when the player stops, it takes one step more. It shows in short glimpses at irregular times, and is never
 * there when the player comes close to look: it might be imagination after all.
 * A pane runs along Z or along X (whichever side of the glass prop is longer). Internally everything is worked out
 * as if it ran along Z: `x` is across the glass and `z` along it; a pane along X swaps the two on the way in and out.
 * A pane on a wall (`glass.wall`) has the figure between the glass and the wall.
 */
export class GlassShadow {
  /** `glass` is the room-data prop; `offset` is how far behind it the figure stands; `range` how near the player must be. */
  /**
   * `absence`: [min, max] seconds it stays away between glimpses (Chapter 2 rooms: shorter, so it comes back more often).
   * `faded`: how solid it gets (Chapter 2's Observation Wing: clearer than anywhere before).
   */
  constructor({ glass, offset = glass.shadowOffset ?? 0.15, range = glass.wall ? 11 : 7, random = Math.random, absence = ABSENCE, faded = FADED }) {
    this.random = random;
    this.absence = absence;
    this.faded = faded;
    this.forced = 0; // seconds it is shown whatever the distance (reveal)
    this.flip = glass.size[0] > glass.size[2]; // runs along X
    const [gx, , gz] = glass.pos;
    const [across, along] = this.flip ? [gz, gx] : [gx, gz];
    const length = this.flip ? glass.size[0] : glass.size[2];
    this.stay = 0; // time left in this glimpse
    this.watched = 0; // how long the player has been looking for it
    this.away = 0;
    this.x = across;
    this.offset = offset;
    this.range = range;
    this.base = glass.wall ? glass.pos[1] - glass.size[1] / 2 + 0.05 : 0.03; // on a wall it stands inside the pane
    const half = Math.max(0, length / 2 - WIDTH / 2);
    this.minZ = along - half;
    this.maxZ = along + half;
    this.z = along;
    this.side = 0;
    this.alpha = 0;
    this.seenFor = 0;
    this.gone = 0;
    this.blocked = false; // another pane has the figure now
    this.t = 0;
    this.mesh = null;
  }

  _local(p) {
    return this.flip ? { x: p.z, z: p.x } : p;
  }

  /** Where the figure is, in the room. */
  get world() {
    return this.flip ? { x: this.z, z: this.x } : { x: this.x, z: this.z };
  }

  addTo(group) {
    const mat = new THREE.MeshBasicMaterial({ map: figureTexture(true), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), mat);
    this.mesh.rotation.y = this.flip ? 0 : Math.PI / 2;
    this.mesh.visible = false;
    group.add(this.mesh);
    return this;
  }

  /** It is not there for a while (right after NOVA says so). */
  vanish(seconds) {
    this.gone = Math.max(this.gone, seconds);
    this.stay = 0;
    this.forced = 0;
  }

  /** It is suddenly there, clearly, for `seconds` (the life-sign scan finds it), wherever the player stands. */
  reveal(seconds) {
    this.gone = 0;
    this.blocked = false;
    this.stay = seconds;
    this.forced = seconds;
  }

  /**
   * Is the player trying to make sure it is there? The look starts when it is visible and goes on while the
   * player keeps staring at that spot, even after it has gone. Returns true once, when NOVA catches it.
   */
  watch(dt, camera, yaw, inRange = true) {
    const cam = this._local(camera);
    const fwd = this._local({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
    const dx = this.x - cam.x;
    const dz = this.z - cam.z;
    const angle = Math.acos(clamp((dx * fwd.x + dz * fwd.z) / (Math.hypot(dx, dz) || 1), -1, 1));
    if (!inRange || angle > LOOK_ANGLE) {
      this.away += dt;
      if (this.away > 0.4) this.watched = 0; // a real look away, not a twitch of the mouse
      return false;
    }
    this.away = 0;
    if (this.watched > 0 || this.alpha > 0.5) this.watched += dt;
    if (this.watched < CAUGHT_AFTER) return false;
    this.watched = 0;
    return true;
  }

  distance(player) {
    const p = this._local(player);
    return Math.hypot(p.x - this.x, p.z - clamp(p.z, this.minZ, this.maxZ));
  }

  isNear(player) {
    return this.distance(player) < this.range;
  }

  get seen() {
    return this.seenFor >= SEEN_AFTER;
  }

  update(dt, player) {
    this.t += dt;
    this.gone = Math.max(0, this.gone - dt);
    const p = this._local(player);
    const side = p.x >= this.x ? 1 : -1;
    const distance = this.distance(player);
    if (this.forced > 0) this.forced = Math.max(0, this.forced - dt);
    const near = (distance < this.range || this.forced > 0) && !this.blocked;
    const between = ([lo, hi]) => lo + (hi - lo) * this.random();
    if (near && this.gone === 0) {
      if (this.stay <= 0) this.stay = between(GLIMPSE); // a new glimpse begins
      this.stay -= dt;
      if (this.stay <= 0 || (distance < TOO_CLOSE && !this.forced)) {
        this.stay = 0;
        this.gone = between(this.absence);
      }
    }
    // When the player walks around the glass, it fades out and reappears on the other side
    const show = near && this.gone === 0 && (side === this.side || this.forced > 0);
    this.alpha = clamp(this.alpha + (show ? dt * 1.8 : -dt * 3.5), 0, 1);
    if (this.alpha === 0) this.side = side;
    const before = this.z;
    // A step to the player's right: straight ahead, the player's own back would hide it from the camera
    this.z += (clamp(p.z - this.side * 1.2, this.minZ, this.maxZ) - this.z) * (1 - Math.exp(-2.2 * dt));
    if (this.alpha > 0.6) this.seenFor += dt;
    if (this.mesh) {
      const speed = dt > 0 ? Math.abs(this.z - before) / dt : 0;
      const across = this.x - this.side * this.offset;
      const y = this.base + HEIGHT / 2 + Math.min(0.05, speed * 0.03) * Math.sin(this.t * 7);
      this.mesh.visible = this.alpha > 0;
      this.mesh.material.opacity = this.alpha * ((this.forced > 0 ? Math.max(this.faded, 0.7) : this.faded) + 0.05 * Math.sin(this.t * 1.7)); // faint, never quite steady
      if (this.flip) this.mesh.position.set(this.z, y, across);
      else this.mesh.position.set(across, y, this.z);
    }
  }
}

/**
 * The figure across all the panes of a room: it is only ever in one of them. After each glimpse it moves on to
 * another pane near the player, preferably one in view. `onAppear(pane)` is called as each glimpse begins.
 * Offers the same calls as a single GlassShadow (update, watch, vanish, isNear, seen, watched, alpha).
 */
export class GlassFigures {
  constructor(panes, { random = Math.random, onAppear = null } = {}) {
    this.panes = panes;
    this.random = random;
    this.onAppear = onAppear;
    this.current = panes[0];
    this.wasShowing = false;
    this.lost = 0;
    for (const p of panes) p.blocked = p !== this.current;
  }

  addTo(group) {
    for (const p of this.panes) p.addTo(group);
    return this;
  }

  get seen() {
    return this.panes.reduce((n, p) => n + p.seenFor, 0) >= SEEN_AFTER;
  }

  get alpha() {
    return this.current.alpha;
  }

  get watched() {
    return this.current.watched;
  }

  set watched(v) {
    this.current.watched = v;
  }

  vanish(seconds) {
    for (const p of this.panes) p.vanish(seconds);
  }

  isNear(player) {
    return this.current.isNear(player);
  }

  /** The scan finds it: it shows in the pane it is in now, clearly, for `seconds`. */
  reveal(seconds) {
    for (const p of this.panes) if (p !== this.current) p.vanish(seconds);
    this.current.reveal(seconds);
  }

  watch(dt, camera, yaw, inRange) {
    return this.current.watch(dt, camera, yaw, inRange);
  }

  /** `view` (optional): { x, z, yaw } of the camera, to prefer a pane the player can see. */
  update(dt, player, view = null) {
    const cur = this.current;
    const showing = cur.alpha > 0;
    if (showing && !this.wasShowing) this.onAppear?.(cur);
    // Out of reach for a while, or a glimpse just ended: the next one is somewhere else
    this.lost = cur.isNear(player) ? 0 : this.lost + dt;
    const ended = this.wasShowing && !showing;
    this.wasShowing = showing;
    if ((ended || this.lost > 2) && cur.alpha === 0 && !(cur.forced > 0)) this._move(player, view); // a revealed figure stays put
    for (const p of this.panes) p.update(dt, player);
  }

  _move(player, view) {
    const cur = this.current;
    const inView = (p) => {
      if (!view) return true;
      const w = p.world;
      const a = Math.atan2(-(w.x - view.x), -(w.z - view.z)) - view.yaw;
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.9;
    };
    const near = this.panes.filter((p) => p.isNear(player) && p.distance(player) > TOO_CLOSE * 1.5);
    const choices = [near.filter((p) => p !== cur && inView(p)), near.filter((p) => p !== cur), near].find((l) => l.length);
    if (!choices) return;
    const next = choices[Math.floor(this.random() * choices.length)];
    if (next === cur) return;
    next.gone = Math.max(next.gone, cur.gone);
    next.stay = 0;
    cur.blocked = true;
    next.blocked = false;
    this.current = next;
    this.lost = 0;
  }
}

export const APPEARS = [4, 8]; // seconds of darkness before it is suddenly there
export const STAYS = 3; // seconds it stands there

/** The same figure, out of the glass: once while the power is off it is suddenly right behind the player, then gone again. */
export class FigureBehind {
  constructor(scene) {
    this.mesh = null;
    if (scene) {
      // Not tone mapped: it keeps its pale haze when the exposure drops to nothing
      const mat = new THREE.MeshBasicMaterial({ map: figureTexture(), transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), mat);
      this.mesh.visible = false;
      scene.add(this.mesh);
    }
    this.here = false;
    this.delay = 0;
    this.left = 0;
  }

  show(on) {
    this.delay = APPEARS[0] + Math.random() * (APPEARS[1] - APPEARS[0]); // first the dark, then the figure
    this.left = on ? STAYS : 0;
  }

  update(dt, player, facing, camera) {
    if (this.delay > 0) this.delay -= dt;
    else if (this.left > 0) this.left -= dt;
    const was = this.here;
    this.here = this.delay <= 0 && this.left > 0; // no fading: there, and then not
    const m = this.mesh;
    if (!m) return;
    m.visible = this.here;
    if (!this.here) return;
    // Half a step to the side of the player's back, so the player's own body does not hide it
    const x = player.x - Math.sin(facing) * 0.45 - Math.cos(facing) * 0.75;
    const z = player.z - Math.cos(facing) * 0.45 + Math.sin(facing) * 0.75;
    const k = was ? 1 - Math.exp(-4 * dt) : 1; // it follows a moment late
    m.position.set(m.position.x + (x - m.position.x) * k, HEIGHT / 2 + 0.03, m.position.z + (z - m.position.z) * k);
    m.rotation.y = Math.atan2(camera.x - m.position.x, camera.z - m.position.z);
  }
}
