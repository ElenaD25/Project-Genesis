import * as THREE from 'three';

/** Where the living room stands: far behind the fog, so it can never be seen from the game's rooms. */
export const HOME = { x: 0, z: 60 };
const W = 640;
const H = 360;

/** The player's living room, seen only in the intro: a sofa, a window over the city, and the television. */
export class HomeSet {
  constructor() {
    this.group = new THREE.Group();
    this.group.position.set(HOME.x, 0, HOME.z);
    const box = (size, pos, color, glow = 0) => {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, emissive: glow ? color : 0, emissiveIntensity: glow });
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      m.position.set(...pos);
      this.group.add(m);
    };
    box([10, 0.1, 9], [0, -0.05, 0], 0x2b2433); // floor, walls, ceiling
    box([10, 3.2, 0.1], [0, 1.6, 3.2], 0x3a3348);
    box([10, 3.2, 0.1], [0, 1.6, -4.4], 0x3a3348);
    box([0.1, 3.2, 9], [-4.6, 1.6, 0], 0x332d41);
    box([0.1, 3.2, 9], [4.6, 1.6, 0], 0x332d41);
    box([10, 0.1, 9], [0, 3.2, 0], 0x1c1826);
    box([3.6, 0.02, 2.4], [0, 0.01, 0.6], 0x54465f); // rug
    box([2.6, 0.42, 0.9], [0, 0.21, -0.5], 0x5b5570); // sofa
    box([2.6, 0.5, 0.25], [0, 0.6, -1.0], 0x655f7c);
    box([0.25, 0.62, 0.95], [-1.4, 0.31, -0.5], 0x655f7c);
    box([0.25, 0.62, 0.95], [1.4, 0.31, -0.5], 0x655f7c);
    box([1.5, 0.08, 0.6], [0, 0.4, 0.75], 0x75604e); // low table
    box([0.08, 0.36, 0.5], [-0.65, 0.18, 0.75], 0x5c4a3b);
    box([0.08, 0.36, 0.5], [0.65, 0.18, 0.75], 0x5c4a3b);
    box([3.2, 0.4, 0.45], [0, 0.2, 2.9], 0x2a2533); // under the television
    box([3.64, 2.12, 0.08], [0, 1.65, 3.12], 0x0b0a10);
    box([0.06, 1.5, 0.06], [-3.2, 0.75, 2.4], 0x1a1720); // a lamp
    box([0.36, 0.34, 0.36], [-3.2, 1.6, 2.4], 0xffd9a0, 0.8);

    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.screen = this._picture(this.canvas, 3.5, 1.97, [0, 1.65, 3.07], Math.PI);
    this._picture(cityWindow(), 4.4, 1.7, [0.6, 1.75, -4.34], 0);
    this.draw(0);
  }

  _picture(canvas, w, h, pos, turn) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    m.position.set(...pos);
    m.rotation.y = turn;
    this.group.add(m);
    return m;
  }

  /** The advertisement at second `t`: a question, the name of the project, and the call for volunteers. */
  draw(t) {
    const frame = Math.floor(t * 20);
    if (frame === this._frame) return;
    this._frame = frame;
    const g = this.canvas.getContext('2d');
    const sky = g.createLinearGradient(0, 0, W, H);
    sky.addColorStop(0, '#dff6ff');
    sky.addColorStop(1, '#b9a5f5');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // A slowly turning double helix
    for (let i = 0; i < 34; i++) {
      const y = (i / 33) * (H + 40) - 20;
      const a = i * 0.36 + t * 1.6;
      const x = 105 + Math.sin(a) * 52;
      const x2 = 105 - Math.sin(a) * 52;
      g.strokeStyle = 'rgba(80, 60, 160, 0.3)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x2, y);
      g.stroke();
      for (const [px, c, s] of [[x, '#7a3ff2', Math.cos(a)], [x2, '#0fa7c9', -Math.cos(a)]]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(px, y, 6 + 2.5 * s, 0, Math.PI * 2);
        g.fill();
      }
    }
    const text = (s, y, size, color = '#2a1c55', weight = 300) => {
      g.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
      g.fillStyle = color;
      g.textAlign = 'center';
      g.fillText(s, 405, y, 440);
    };
    if (t < 4) {
      text('WHAT IS YOUR MIND', 165, 42);
      text('CAPABLE OF?', 218, 42);
    } else if (t < 8) {
      text('THE', 118, 26);
      text('GENESIS', 192, 82, '#5a21d6', 600);
      text('PROJECT', 240, 36);
      text('GENESIS CORPORATION', 306, 18, '#5b5580', 600);
    } else {
      text('VOLUNTEERS WANTED', 130, 40, '#2a1c55', 600);
      g.fillStyle = Math.sin(t * 6) > -0.4 ? '#5a21d6' : '#8a5cf0';
      g.fillRect(285, 165, 240, 62);
      text('APPLY TODAY', 207, 30, '#ffffff', 600);
      text('Participants may not remember participating.', 312, 15, '#5b5580', 400);
    }
    g.fillStyle = 'rgba(20, 10, 50, 0.06)'; // scan lines
    for (let y = (frame * 2) % 6; y < H; y += 6) g.fillRect(0, y, W, 2);
    if (t % 4 < 0.12 && t > 1) {
      g.fillStyle = 'rgba(255, 255, 255, 0.8)'; // a flash between two pictures
      g.fillRect(0, 0, W, H);
    }
    this.screen.material.map.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
    });
  }
}

/** Night over the city, with a fixed pattern of lit windows. */
function cityWindow() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#0c1024';
  g.fillRect(0, 0, 512, 200);
  for (let b = 0; b < 15; b++) {
    const top = 40 + ((b * 53) % 90);
    g.fillStyle = b % 2 ? '#141a33' : '#1a2140';
    g.fillRect(b * 35, top, 33, 200);
    for (let y = top + 8; y < 196; y += 11) {
      for (let x = 0; x < 3; x++) {
        if ((b * 7 + y * 3 + x * 5) % 11 > 3) continue;
        g.fillStyle = (b + x) % 3 ? '#ffd58a' : '#8fd8ff';
        g.fillRect(b * 35 + 5 + x * 9, y, 5, 5);
      }
    }
  }
  g.fillStyle = '#17131f'; // frame
  g.fillRect(0, 0, 512, 6);
  g.fillRect(0, 194, 512, 6);
  for (const x of [0, 252, 504]) g.fillRect(x, 0, 8, 200);
  return c;
}
