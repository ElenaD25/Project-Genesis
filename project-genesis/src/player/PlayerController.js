import * as THREE from 'three';

/** Normal hold on the floor, and hardly any: the player slides on for metres and turns late. */
export const GRIP = 14;
export const ICE = 0.75;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function lerpAngle(a, b, t) {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Kinematic third-person controller (no physics engine).
 *  - Camera-relative movement with smoothed velocity.
 *  - Circle-vs-AABB collision on the XZ plane, sub-stepped so running can't tunnel through walls.
 *  - Simple gravity with a pluggable floor-height query (flat floor for now), and a jump (input.jump).
 *    A jump only goes up and comes down: walls and furniture still stop the player in the air, so it never
 *    reaches a place that walking cannot (nothing to climb onto, no way over a barrier).
 * DOM-free so it can be tested in Node.
 */
export class PlayerController {
  constructor({ model, colliders, spawn, getFloorHeight = () => 0 }) {
    this.model = model;
    this.colliders = colliders;
    this.getFloorHeight = getFloorHeight;

    this.position = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.velocity = new THREE.Vector3();
    this.vy = 0;
    this.grounded = true;

    this.radius = 0.38;
    this.height = 1.8;
    this.walkSpeed = 3.2;
    this.runSpeed = 6.0;
    this.gravity = 22;
    this.jumpHeight = 0.55; // metres
    this.grip = GRIP; // how quickly the feet answer; low = ice

    this.facing = (spawn.yaw ?? 0) + Math.PI; // look into the room, away from the camera
    this.speed = 0;
    this.moveDir = new THREE.Vector3();

    this._sync(0, false);
  }

  teleport(x, z) {
    this.position.set(x, this.getFloorHeight(x, z), z);
    this.velocity.set(0, 0, 0);
    this.vy = 0;
    this.grounded = true;
    this.model.airborne = false;
  }

  /** Place the avatar directly, without controls or collisions (cutscenes). `speed` only moves the legs. */
  pose(x, y, z, facing, speed = 0, dt = 0) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.vy = 0;
    this.grounded = true;
    this.model.airborne = false;
    this.facing = facing;
    this.speed = speed;
    this._sync(dt, false);
  }

  update(dt, input, camYaw) {
    // Camera-relative wish direction
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    let dx = fx * input.forward + rx * input.strafe;
    let dz = fz * input.forward + rz * input.strafe;
    const len = Math.hypot(dx, dz);
    if (len > 1) {
      dx /= len;
      dz /= len;
    }

    const max = input.run ? this.runSpeed : this.walkSpeed;
    const k = 1 - Math.exp(-this.grip * dt);
    this.velocity.x += (dx * max - this.velocity.x) * k;
    this.velocity.z += (dz * max - this.velocity.z) * k;

    // Sub-stepped horizontal move + collision resolution
    const ox = this.position.x;
    const oz = this.position.z;
    const mx = this.velocity.x * dt;
    const mz = this.velocity.z * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.12));
    for (let i = 0; i < steps; i++) {
      this.position.x += mx / steps;
      this.position.z += mz / steps;
      this._resolve();
    }
    this.speed = dt > 0 ? Math.hypot(this.position.x - ox, this.position.z - oz) / dt : 0;

    // Jump, gravity, floor
    const floor = this.getFloorHeight(this.position.x, this.position.z);
    if (input.jump && this.grounded) {
      this.vy = Math.sqrt(2 * this.gravity * this.jumpHeight);
      this.grounded = false;
    }
    this.vy -= this.gravity * dt;
    this.position.y += this.vy * dt;
    if (this.position.y <= floor) {
      this.position.y = floor;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    this.model.airborne = !this.grounded;

    // Face movement direction
    if (len > 0.1 && this.speed > 0.2) {
      this.facing = lerpAngle(this.facing, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
    }

    this._sync(dt, input.run);
  }

  _resolve() {
    const r = this.radius;
    const feet = this.getFloorHeight(this.position.x, this.position.z); // the floor, not the feet: a jump clears nothing
    for (const c of this.colliders) {
      if (!c.enabled) continue;
      const b = c.box;
      if (b.max.y < feet + 0.3 || b.min.y > feet + this.height) continue;

      const px = this.position.x;
      const pz = this.position.z;
      const cx = clamp(px, b.min.x, b.max.x);
      const cz = clamp(pz, b.min.z, b.max.z);
      const ddx = px - cx;
      const ddz = pz - cz;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 >= r * r) continue;

      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        const push = r - d;
        this.position.x += (ddx / d) * push;
        this.position.z += (ddz / d) * push;
      } else {
        // Centre is inside the box: leave through the nearest face
        const l = px - b.min.x;
        const rr = b.max.x - px;
        const t = pz - b.min.z;
        const bt = b.max.z - pz;
        const m = Math.min(l, rr, t, bt);
        if (m === l) this.position.x = b.min.x - r;
        else if (m === rr) this.position.x = b.max.x + r;
        else if (m === t) this.position.z = b.min.z - r;
        else this.position.z = b.max.z + r;
      }
    }
  }

  _sync(dt, running) {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.facing;
    if (dt > 0) this.model.update(dt, this.speed, running);
  }
}
