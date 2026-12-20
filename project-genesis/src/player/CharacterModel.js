import * as THREE from 'three';

/**
 * Procedural humanoid avatar (no external assets). Faces +Z at rotation.y = 0.
 * Appearance is driven by a small options object so the Phase 2 customization UI can reuse it.
 */
export class CharacterModel {
  constructor({ accent = 0x22d3ee, hair = 0x2b1b3d, suit = 0x23233a, skin = 0xd9b49a } = {}) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.phase = 0;
    this.moving = 0;

    const mSuit = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.5, metalness: 0.55 });
    const mAccent = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 1.2,
    });
    const mSkin = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
    const mHair = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.8 });

    const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      return m;
    };

    // Torso, accent stripe, head, hair, visor
    this.body.add(mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), mSuit, 0, 1.15, 0));
    this.body.add(mesh(new THREE.BoxGeometry(0.52, 0.05, 0.3), mAccent, 0, 1.27, 0));
    this.body.add(mesh(new THREE.SphereGeometry(0.17, 20, 16), mSkin, 0, 1.66, 0));
    this.body.add(
      mesh(new THREE.SphereGeometry(0.185, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mHair, 0, 1.69, -0.01),
    );
    this.body.add(mesh(new THREE.BoxGeometry(0.22, 0.045, 0.04), mAccent, 0, 1.67, 0.16));

    // Limbs hang from pivots so rotation.x swings them from hip / shoulder.
    const limb = (w, h, d, mat, px, py, drop) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, py, 0);
      pivot.add(mesh(new THREE.BoxGeometry(w, h, d), mat, 0, -drop, 0));
      this.body.add(pivot);
      return pivot;
    };
    this.legL = limb(0.18, 0.82, 0.2, mSuit, -0.14, 0.85, 0.41);
    this.legR = limb(0.18, 0.82, 0.2, mSuit, 0.14, 0.85, 0.41);
    this.armL = limb(0.13, 0.6, 0.15, mSuit, -0.34, 1.42, 0.28);
    this.armR = limb(0.13, 0.6, 0.15, mSuit, 0.34, 1.42, 0.28);
    // Accent cuffs
    this.armL.add(mesh(new THREE.BoxGeometry(0.14, 0.05, 0.16), mAccent, 0, -0.55, 0));
    this.armR.add(mesh(new THREE.BoxGeometry(0.14, 0.05, 0.16), mAccent, 0, -0.55, 0));

    // Blob shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.root.add(shadow);
  }

  /** speed in m/s (actual, after collision). */
  update(dt, speed, running) {
    const target = speed > 0.3 ? 1 : 0;
    this.moving += (target - this.moving) * (1 - Math.exp(-12 * dt));
    const freq = running ? 11 : 7;
    const amp = running ? 0.95 : 0.55;
    this.phase += dt * freq * this.moving;

    const s = Math.sin(this.phase) * amp * this.moving;
    this.legL.rotation.x = s;
    this.legR.rotation.x = -s;
    this.armL.rotation.x = -s * 0.8;
    this.armR.rotation.x = s * 0.8;
    this.body.position.y = Math.abs(Math.sin(this.phase)) * (running ? 0.06 : 0.035) * this.moving;
  }
}
