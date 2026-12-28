import * as THREE from 'three';

/**
 * Procedural humanoid avatar (no external assets): Subject 07 in the facility's fitted jumpsuit, with a face, hands,
 * shoes and a number on the chest. Faces +Z at rotation.y = 0.
 * Kept for the rest of the game (the intro poses them): `root`, `body`, and the hip / shoulder pivots `legL`, `legR`,
 * `armL`, `armR` (rotation.x swings them). Knees and elbows (`kneeL`, `kneeR`, `elbowL`, `elbowR`) bend on their own.
 */
export class CharacterModel {
  constructor({ accent = 0x22d3ee, hair = 0x2a1d17, suit = 0x2c3147, skin = 0xd9b49a, shoes = 0x15161c } = {}) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.phase = 0;
    this.moving = 0;

    const mSuit = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.62, metalness: 0.15 });
    const mPanel = new THREE.MeshStandardMaterial({ color: new THREE.Color(suit).multiplyScalar(0.72), roughness: 0.7, metalness: 0.1 });
    const mAccent = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.1 });
    const mSkin = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
    const mHair = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.85 });
    const mShoe = new THREE.MeshStandardMaterial({ color: shoes, roughness: 0.45, metalness: 0.2 });
    const mEye = new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.25 });
    const badgeMap = badgeTexture(accent); // none outside a browser (the logic tests)
    const mBadge = badgeMap && new THREE.MeshBasicMaterial({ map: badgeMap, transparent: true });

    const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = this.body) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);

    // --- Torso: chest narrowing to the waist, a belt, the hips ---
    const chest = mesh(new THREE.CylinderGeometry(0.205, 0.165, 0.4, 20), mSuit, 0, 1.25, 0);
    chest.scale.z = 0.62;
    const top = mesh(new THREE.SphereGeometry(0.205, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mSuit, 0, 1.448, 0); // the shoulders, rounded
    top.scale.set(1, 0.32, 0.62);
    const waist = mesh(new THREE.CylinderGeometry(0.165, 0.17, 0.16, 18), mSuit, 0, 0.98, 0);
    waist.scale.z = 0.64;
    const belt = mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 18), mPanel, 0, 0.92, 0);
    belt.scale.z = 0.66;
    const hips = mesh(capsule(0.12, 0.1), mSuit, 0, 0.84, 0);
    hips.rotation.z = Math.PI / 2;
    hips.scale.set(1, 1, 0.9);
    // A collar in the accent colour, the subject number on the chest
    const collar = mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 20), mAccent, 0, 1.5, 0);
    collar.rotation.x = Math.PI / 2;
    collar.scale.y = 0.8;
    if (mBadge) mesh(new THREE.PlaneGeometry(0.1, 0.0625), mBadge, 0.085, 1.32, 0.122);

    // --- Neck and head: a face with eyes, brows, nose and ears; short hair ---
    mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 12), mSkin, 0, 1.55, 0);
    const head = new THREE.Group();
    head.position.set(0, 1.7, 0.005);
    this.body.add(head);
    this.head = head;
    const skull = mesh(new THREE.SphereGeometry(0.14, 24, 18), mSkin, 0, 0, 0, head);
    skull.scale.set(0.92, 1.1, 1);
    const jaw = mesh(new THREE.SphereGeometry(0.1, 20, 12), mSkin, 0, -0.06, 0.012, head);
    jaw.scale.set(0.92, 0.85, 0.95);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.018, 10, 8), mEye, s * 0.047, 0.018, 0.122, head);
      const brow = mesh(new THREE.BoxGeometry(0.05, 0.011, 0.012), mHair, s * 0.048, 0.052, 0.124, head);
      brow.rotation.z = s * -0.12;
      const ear = mesh(new THREE.SphereGeometry(0.03, 10, 8), mSkin, s * 0.128, 0, -0.005, head);
      ear.scale.set(0.5, 1, 0.8);
    }
    const nose = mesh(new THREE.ConeGeometry(0.019, 0.05, 8), mSkin, 0, -0.012, 0.136, head);
    nose.rotation.x = Math.PI / 2 - 0.25;
    const mouth = mesh(new THREE.BoxGeometry(0.045, 0.007, 0.01), mEye, 0, -0.062, 0.112, head);
    mouth.material = new THREE.MeshStandardMaterial({ color: 0x8a5a4e, roughness: 0.6 });
    // Short hair: a cap tilted back so the forehead shows, fuller at the back of the head
    const hairCap = mesh(new THREE.SphereGeometry(0.143, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), mHair, 0, 0.022, -0.012, head);
    hairCap.scale.set(0.97, 1.12, 1.03);
    hairCap.rotation.x = -0.32;
    const back = mesh(new THREE.SphereGeometry(0.128, 18, 12), mHair, 0, 0.0, -0.035, head);
    back.scale.set(1, 1.08, 0.95);

    // --- Limbs: a pivot at the hip / shoulder, a second one at the knee / elbow ---
    const limb = (px, py, upper, lower, r, mat, end) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, py, 0);
      this.body.add(pivot);
      mesh(capsule(r, upper - 2 * r), mat, 0, -upper / 2, 0, pivot);
      const joint = new THREE.Group();
      joint.position.y = -upper;
      pivot.add(joint);
      mesh(capsule(r * 0.88, lower - 2 * r * 0.88), mat, 0, -lower / 2, 0, joint);
      end(joint, -lower);
      return [pivot, joint];
    };
    const foot = (joint, y) => {
      mesh(new THREE.CylinderGeometry(0.068, 0.07, 0.03, 12), mAccent, 0, y + 0.115, 0, joint); // the cuff of the trousers
      const shoe = mesh(capsule(0.06, 0.13), mShoe, 0, y + 0.03, 0.055, joint);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.1, 1, 0.7);
    };
    const hand = (joint, y) => {
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.025, 12), mAccent, 0, y + 0.05, 0, joint); // the cuff of the sleeve
      const palm = mesh(new THREE.SphereGeometry(0.048, 12, 10), mSkin, 0, y - 0.015, 0.005, joint);
      palm.scale.set(0.8, 1.2, 0.65);
    };
    [this.legL, this.kneeL] = limb(-0.1, 0.85, 0.42, 0.42, 0.078, mSuit, foot);
    [this.legR, this.kneeR] = limb(0.1, 0.85, 0.42, 0.42, 0.078, mSuit, foot);
    [this.armL, this.elbowL] = limb(-0.27, 1.44, 0.3, 0.28, 0.058, mSuit, hand);
    [this.armR, this.elbowR] = limb(0.27, 1.44, 0.3, 0.28, 0.058, mSuit, hand);
    for (const s of [-1, 1]) {
      const shoulder = mesh(new THREE.SphereGeometry(0.075, 14, 10), mSuit, s * 0.25, 1.42, 0);
      shoulder.scale.set(1, 0.85, 0.9);
    }
    this.armL.rotation.z = -0.06; // arms hang a little away from the body
    this.armR.rotation.z = 0.06;

    // Blob shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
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
    const amp = running ? 0.85 : 0.5;
    this.phase += dt * freq * this.moving;
    this.breath = (this.breath ?? 0) + dt;

    const m = this.moving;
    const s = Math.sin(this.phase) * amp * m;
    this.legL.rotation.x = s;
    this.legR.rotation.x = -s;
    this.armL.rotation.x = -s * 0.8;
    this.armR.rotation.x = s * 0.8;
    // The knee bends as the leg swings forward, the elbows stay a little bent
    this.kneeL.rotation.x = Math.max(0, -Math.cos(this.phase)) * (running ? 1.1 : 0.6) * m;
    this.kneeR.rotation.x = Math.max(0, Math.cos(this.phase)) * (running ? 1.1 : 0.6) * m;
    this.elbowL.rotation.x = this.elbowR.rotation.x = -(0.12 + (running ? 0.9 : 0.25) * m);
    this.body.position.y = Math.abs(Math.sin(this.phase)) * (running ? 0.06 : 0.035) * m;
    // In the air: knees drawn up, arms lifted for balance
    this.air = (this.air ?? 0) + ((this.airborne ? 1 : 0) - (this.air ?? 0)) * (1 - Math.exp(-14 * dt));
    if (this.air > 0.01) {
      const a = this.air;
      this.legL.rotation.x = this.legL.rotation.x * (1 - a) - 0.55 * a;
      this.legR.rotation.x = this.legR.rotation.x * (1 - a) - 0.25 * a;
      this.kneeL.rotation.x = this.kneeL.rotation.x * (1 - a) + 0.9 * a;
      this.kneeR.rotation.x = this.kneeR.rotation.x * (1 - a) + 0.6 * a;
      this.armL.rotation.x = this.armL.rotation.x * (1 - a) - 0.5 * a;
      this.armR.rotation.x = this.armR.rotation.x * (1 - a) - 0.5 * a;
    }
    // Standing still: a slow breath and a small turn of the head
    this.head.rotation.y = 0.12 * Math.sin(this.breath * 0.35) * (1 - m);
    this.head.position.y = 1.7 + 0.004 * Math.sin(this.breath * 1.6) * (1 - m);
  }
}

/** The subject number on the chest of the jumpsuit. */
function badgeTexture(accent) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12, 14, 24, 0.9)';
  g.fillRect(0, 0, 128, 80);
  g.strokeStyle = `#${accent.toString(16).padStart(6, '0')}`;
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 74);
  g.fillStyle = '#e8f6ff';
  g.font = '600 46px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('07', 64, 44);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
