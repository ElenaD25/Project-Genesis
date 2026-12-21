import * as THREE from 'three';

/** Lighting, fog and ambient particles. Rendering-only; no gameplay state. */
export class EnvironmentManager {
  constructor(scene) {
    this.scene = scene;
    scene.background = new THREE.Color(0x05040b);
    scene.fog = new THREE.Fog(0x07060f, 14, 36);

    this.power = 1; // current light level, eased towards powerTarget (NOVA can turn the lights down)
    this.powerTarget = 1;
    const ambient = new THREE.AmbientLight(0x3a3170, 1.5);
    const hemi = new THREE.HemisphereLight(0x8f86ff, 0x1a1030, 0.9);
    scene.add(ambient, hemi);

    // Soft light that follows the player so the avatar always reads against the dark room.
    this.playerLight = new THREE.PointLight(0xa8e8ff, 9, 7, 2);
    scene.add(this.playerLight);

    const key = new THREE.DirectionalLight(0xbfb4ff, 0.55);
    key.position.set(4, 8, 6);
    scene.add(key);
    this.steady = [ambient, hemi, this.playerLight, key].map((light) => ({ light, base: light.intensity }));

    this.lights = [];
    const addPoint = (color, x, y, z, intensity) => {
      const l = new THREE.PointLight(color, intensity, 22, 2);
      l.position.set(x, y, z);
      scene.add(l);
      this.lights.push({ light: l, base: intensity });
    };
    addPoint(0xa855f7, -6, 3.4, -4, 55);
    addPoint(0x22d3ee, 6, 3.4, -2, 50);
    addPoint(0xff2bd6, 0, 3.2, 6, 45);
    addPoint(0x22d3ee, -6, 3.2, 4, 35);

    this.particles = null;
  }

  initParticles({ w, d, h }) {
    const count = 160;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * (w - 1);
      pos[i * 3 + 1] = Math.random() * h;
      pos[i * 3 + 2] = (Math.random() - 0.5) * (d - 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Round, soft sprite instead of the default square point
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({
      color: 0x9ad8ff,
      map: new THREE.CanvasTexture(c),
      size: 0.09,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particleHeight = h;
    this.scene.add(this.particles);
  }

  /** 1 = normal light, 0 = none (glowing strips and screens stay visible). */
  setPower(level) {
    this.powerTarget = level;
  }

  update(time, dt, playerPos) {
    this.power += (this.powerTarget - this.power) * (1 - Math.exp(-7 * dt));
    for (const { light, base } of this.steady) light.intensity = base * (light === this.playerLight ? Math.max(0.4, this.power) : this.power);
    if (playerPos) this.playerLight.position.set(playerPos.x, playerPos.y + 2.4, playerPos.z + 0.8);
    this.lights.forEach(({ light, base }, i) => {
      light.intensity = this.power * base * (0.94 + 0.06 * Math.sin(time * 0.9 + i * 1.7));
    });
    if (this.particles) {
      const arr = this.particles.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += dt * 0.05;
        if (arr[i] > this.particleHeight) arr[i] = 0;
      }
      this.particles.geometry.attributes.position.needsUpdate = true;
    }
  }
}
