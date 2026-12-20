import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Over-the-shoulder camera.
 *  - yaw/pitch orbit around a pivot at head height, offset to the right shoulder.
 *  - A ray from the shoulder anchor back to the desired position is tested against the
 *    camera-blocking colliders; on a hit the camera pulls in instantly and eases back out.
 * DOM-free (mouse events are fed in via addLook()).
 */
export class CameraController {
  constructor(camera, colliders, { yaw = 0 } = {}) {
    this.camera = camera;
    this.colliders = colliders;

    this.yaw = yaw;
    this.pitch = -0.18;
    this.minPitch = -0.75;
    this.maxPitch = 0.55;
    this.sensitivity = 0.0022;

    this.distance = 3.3;
    this.shoulder = 0.75;
    this.height = 1.55;
    this.margin = 0.28;

    this.currentDistance = this.distance;
    this.currentShoulder = this.shoulder;

    this.pivot = new THREE.Vector3();
    this._ray = new THREE.Ray();
    this._hit = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._anchor = new THREE.Vector3();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  addLook(dx, dy) {
    this.yaw -= dx * this.sensitivity;
    this.pitch = clamp(this.pitch - dy * this.sensitivity, this.minPitch, this.maxPitch);
  }

  /** Distance along `dir` from `origin` to the nearest camera-blocking collider (or Infinity). */
  _cast(origin, dir, maxDist) {
    this._ray.set(origin, dir);
    let best = Infinity;
    for (const c of this.colliders) {
      if (!c.enabled || !c.blocksCamera) continue;
      const p = this._ray.intersectBox(c.box, this._hit);
      if (!p) continue;
      const d = origin.distanceTo(p);
      if (d < best && d <= maxDist) best = d;
    }
    return best;
  }

  update(dt, target) {
    const cp = Math.cos(this.pitch);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.pivot.set(target.x, target.y + this.height, target.z);

    // 1) Shoulder offset, clamped so it can't poke through a wall
    let allowedShoulder = this.shoulder;
    const hitS = this._cast(this.pivot, right, this.shoulder + this.margin);
    if (hitS < Infinity) allowedShoulder = Math.max(0, Math.min(this.shoulder, hitS - this.margin));
    this.currentShoulder += (allowedShoulder - this.currentShoulder) * (allowedShoulder < this.currentShoulder ? 1 : 1 - Math.exp(-6 * dt));
    this._anchor.copy(this.pivot).addScaledVector(right, this.currentShoulder);

    // 2) Pull back along -forward, stopping short of obstacles
    this._dir.copy(fwd).negate();
    let allowed = this.distance;
    const hit = this._cast(this._anchor, this._dir, this.distance + this.margin);
    // Never place the camera at or beyond the hit point, even when the wall is closer than the margin.
    if (hit < Infinity) allowed = Math.min(this.distance, Math.max(hit - this.margin, hit * 0.4));
    if (allowed < this.currentDistance) this.currentDistance = allowed;
    else this.currentDistance += (allowed - this.currentDistance) * (1 - Math.exp(-4 * dt));

    this.camera.position.copy(this._anchor).addScaledVector(this._dir, this.currentDistance);
    this._euler.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this._euler);
  }
}
