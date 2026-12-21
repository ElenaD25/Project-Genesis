import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const HEIGHT = 2.7;
const WIDTH = 1.9;
const SEEN_AFTER = 1.5; // seconds of clear view, over one or more glimpses, before the player "has seen" it
const GLIMPSE = [1.8, 4.5]; // seconds it stays
const ABSENCE = [2.5, 9]; // seconds it is gone in between
const CAUGHT_AFTER = 3; // seconds of looking for her before NOVA notices
const LOOK_ANGLE = 0.3; // radians off the centre of the view that still count as looking at her
const TOO_CLOSE = 1.5; // walk right up to the glass and there is nobody there

let texture = null;
/** A tall, long-haired figure, dark against a pale haze so it reads in a dark room. */
function figureTexture() {
  if (texture) return texture;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  const haze = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  haze.addColorStop(0, 'rgba(150, 200, 235, 0.8)');
  haze.addColorStop(0.55, 'rgba(110, 130, 210, 0.38)');
  haze.addColorStop(1, 'rgba(90, 80, 180, 0)');
  g.save();
  g.translate(128, 185);
  g.scale(125, 185);
  g.fillStyle = haze;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  g.filter = 'blur(3px)';
  g.fillStyle = 'rgba(4, 3, 12, 0.96)';
  // hair and head
  g.beginPath();
  g.ellipse(128, 72, 23, 31, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(106, 66);
  g.bezierCurveTo(96, 120, 98, 150, 104, 176);
  g.lineTo(152, 176);
  g.bezierCurveTo(158, 150, 160, 120, 150, 66);
  g.fill();
  // shoulders, narrow body and a long coat that fades before the floor
  const coat = g.createLinearGradient(0, 110, 0, 372);
  coat.addColorStop(0, 'rgba(4, 3, 12, 0.96)');
  coat.addColorStop(0.75, 'rgba(4, 3, 12, 0.9)');
  coat.addColorStop(1, 'rgba(4, 3, 12, 0)');
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(120, 100);
  g.bezierCurveTo(96, 112, 84, 118, 82, 140);
  g.lineTo(78, 250);
  g.lineTo(90, 252);
  g.lineTo(84, 372);
  g.lineTo(172, 372);
  g.lineTo(166, 252);
  g.lineTo(178, 250);
  g.lineTo(174, 140);
  g.bezierCurveTo(172, 118, 160, 112, 136, 100);
  g.fill();
  texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * The figure behind a glass wall that runs along Z. It keeps level with the player, always on the far side of
 * the glass, a moment late: when the player stops, it takes one step more. It only shows in short glimpses, at
 * irregular times, and is never there when the player comes close to look: it might be imagination after all.
 */
export class GlassShadow {
  /** `glass` is the room-data prop; `offset` is how far behind it the figure stands; `range` how near the player must be. */
  constructor({ glass, offset = 0.15, range = 7, random = Math.random }) {
    this.random = random;
    this.stay = 0; // time left in this glimpse
    this.watched = 0; // how long the player has been looking for her
    this.away = 0;
    this.x = glass.pos[0];
    this.offset = offset;
    this.range = range;
    const half = glass.size[2] / 2 - WIDTH / 2;
    this.minZ = glass.pos[2] - half;
    this.maxZ = glass.pos[2] + half;
    this.z = glass.pos[2];
    this.side = 0;
    this.alpha = 0;
    this.seenFor = 0;
    this.gone = 0;
    this.t = 0;
    this.mesh = null;
  }

  addTo(group) {
    const mat = new THREE.MeshBasicMaterial({ map: figureTexture(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT), mat);
    this.mesh.rotation.y = Math.PI / 2;
    this.mesh.visible = false;
    group.add(this.mesh);
    return this;
  }

  /** It is not there for a while (right after NOVA says so). */
  vanish(seconds) {
    this.gone = Math.max(this.gone, seconds);
    this.stay = 0;
  }

  /**
   * Is the player trying to make sure she is there? The look starts when she is visible and goes on while the
   * player keeps staring at that spot, even after she has gone. Returns true once, when NOVA catches it.
   */
  watch(dt, camera, yaw, inRange = true) {
    const dx = this.x - camera.x;
    const dz = this.z - camera.z;
    const angle = Math.acos(clamp((dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / (Math.hypot(dx, dz) || 1), -1, 1));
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

  isNear(player) {
    return Math.hypot(player.x - this.x, player.z - clamp(player.z, this.minZ, this.maxZ)) < this.range;
  }

  get seen() {
    return this.seenFor >= SEEN_AFTER;
  }

  update(dt, player) {
    this.t += dt;
    this.gone = Math.max(0, this.gone - dt);
    const side = player.x >= this.x ? 1 : -1;
    const distance = Math.hypot(player.x - this.x, player.z - clamp(player.z, this.minZ, this.maxZ));
    const near = distance < this.range;
    const between = ([lo, hi]) => lo + (hi - lo) * this.random();
    if (near && this.gone === 0) {
      if (this.stay <= 0) this.stay = between(GLIMPSE); // a new glimpse begins
      this.stay -= dt;
      if (this.stay <= 0 || distance < TOO_CLOSE) {
        this.stay = 0;
        this.gone = between(ABSENCE);
      }
    }
    // When the player walks around the glass, it fades out and reappears on the other side
    const show = near && this.gone === 0 && side === this.side;
    this.alpha = clamp(this.alpha + (show ? dt * 1.8 : -dt * 3.5), 0, 1);
    if (this.alpha === 0) this.side = side;
    const before = this.z;
    // A step to the player's right: straight ahead, the player's own back would hide it from the camera
    this.z += (clamp(player.z - this.side * 1.2, this.minZ, this.maxZ) - this.z) * (1 - Math.exp(-2.2 * dt));
    if (this.alpha > 0.6) this.seenFor += dt;
    if (this.mesh) {
      const speed = dt > 0 ? Math.abs(this.z - before) / dt : 0;
      this.mesh.visible = this.alpha > 0;
      this.mesh.material.opacity = this.alpha * (0.88 + 0.07 * Math.sin(this.t * 1.7));
      this.mesh.position.set(this.x - this.side * this.offset, HEIGHT / 2 + 0.03 + Math.min(0.05, speed * 0.03) * Math.sin(this.t * 7), this.z);
    }
  }
}

export const APPEARS = [4, 8]; // seconds of darkness before she is suddenly there
export const STAYS = 3; // seconds she stands there

/** The same figure, out of the glass: once while the power is off she is suddenly right behind the player, then gone again. */
export class FigureBehind {
  constructor(scene) {
    this.mesh = null;
    if (scene) {
      // Not tone mapped: she keeps her pale haze when the exposure drops to nothing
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
    this.delay = APPEARS[0] + Math.random() * (APPEARS[1] - APPEARS[0]); // first the dark, then her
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
    // Half a step to the side of the player's back, so the player's own body does not hide her
    const x = player.x - Math.sin(facing) * 0.45 - Math.cos(facing) * 0.75;
    const z = player.z - Math.cos(facing) * 0.45 + Math.sin(facing) * 0.75;
    const k = was ? 1 - Math.exp(-4 * dt) : 1; // she follows a moment late
    m.position.set(m.position.x + (x - m.position.x) * k, HEIGHT / 2 + 0.03, m.position.z + (z - m.position.z) * k);
    m.rotation.y = Math.atan2(camera.x - m.position.x, camera.z - m.position.z);
  }
}
