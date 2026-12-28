import * as THREE from 'three';
import { ROOMS } from '../data/rooms.js';
import { buildColliders, buildInteractables, corridorBounds, doorBounds, exitBounds, WALL_VISUAL } from './RoomLogic.js';
import { DoorController } from './DoorController.js';
import { GlassShadow, GlassFigures } from './GlassShadow.js';

function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0a16';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(34, 211, 238, 0.35)';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(168, 85, 247, 0.12)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(128, 0);
  g.lineTo(128, 256);
  g.moveTo(0, 128);
  g.lineTo(256, 128);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLabelTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.fillStyle = '#22d3ee';
  g.shadowColor = '#22d3ee';
  g.shadowBlur = 24;
  // Long names shrink to fit the sign
  const fit = (text, weight, size) => {
    let s = size;
    do g.font = `${weight} ${s}px "Segoe UI", Arial, sans-serif`;
    while (g.measureText(text).width > 960 && (s -= 4) > 24);
  };
  fit(lines[0], 700, 96);
  g.fillText(lines[0], 512, 120);
  g.fillStyle = '#ff2bd6';
  g.shadowColor = '#ff2bd6';
  fit(lines[1] ?? '', 600, 48);
  g.fillText(lines[1] ?? '', 512, 200);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const emissiveMat = (color, intensity = 1.7) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });

const RATTLE_TIME = 0.45; // seconds a locked cabinet or drawer rattles

/** Builds the visible room from data and exposes colliders, interactables, door and prop meshes. */
export class RoomManager {
  constructor(scene, bus) {
    this.scene = scene;
    this.bus = bus;
    this.group = null;
    this.props = new Map();
    this.colliders = [];
    this.interactables = [];
    this.tweens = [];
    this.parts = new Map(); // cabinet doors and drawers that open and close (see operate)
    this.signs = []; // the signs of the room: door names, cell numbers (for tests)
    this.door = null;
    this.exitDoor = null;
    this.shadow = null;
    this.data = null;
  }

  load(id) {
    const data = ROOMS[id];
    if (!data) throw new Error(`Unknown room: ${id}`);
    this.unload();
    this.data = data;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    const group = this.group;

    const { w, d, h } = data.size;
    const hw = w / 2;
    const hd = d / 2;
    const addBox = (size, pos, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      m.position.set(...pos);
      group.add(m);
      return m;
    };

    // Floor
    const gridTex = makeGridTexture();
    gridTex.repeat.set(w, d);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.3, metalness: 0.75 }),
    );
    floor.rotation.x = -Math.PI / 2;
    group.add(floor);

    // Ceiling + light panels
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color: 0x0b0b14, roughness: 0.8, metalness: 0.3 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = h;
    group.add(ceiling);
    for (const [px, pz] of [[-5, -3], [5, -3], [-5, 3], [5, 3], [0, 0]]) {
      addBox(
        [2.4, 0.04, 0.5],
        [px, h - 0.03, pz],
        new THREE.MeshStandardMaterial({ color: 0x9fb8ff, emissive: 0x7a8cff, emissiveIntensity: 0.9 }),
      );
    }

    // Walls (visible shells; collision boxes come from RoomLogic)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x11111c, roughness: 0.4, metalness: 0.8 });
    const wv = WALL_VISUAL;
    addBox([w + 0.8, h, wv], [0, h / 2, hd + wv / 2], wallMat); // south
    addBox([wv, h, d], [-hw - wv / 2, h / 2, 0], wallMat); // west
    addBox([wv, h, d], [hw + wv / 2, h / 2, 0], wallMat); // east
    const db = doorBounds(data);
    if (db) {
      const zc = -hd - wv / 2;
      addBox([db.x0 + hw + wv, h, wv], [(-hw - wv + db.x0) / 2, h / 2, zc], wallMat);
      addBox([hw + wv - db.x1, h, wv], [(db.x1 + hw + wv) / 2, h / 2, zc], wallMat);
      addBox([db.x1 - db.x0, h - db.height, wv], [data.door.x, db.height + (h - db.height) / 2, zc], wallMat);
    } else {
      addBox([w + 0.8, h, wv], [0, h / 2, -hd - wv / 2], wallMat);
    }

    // Neon strips (the lower north strip stops at the doorway)
    const stripX = (xa, xb, y, z, color) =>
      addBox([xb - xa, 0.08, 0.08], [(xa + xb) / 2, y, z], emissiveMat(color));
    const stripZ = (x, y, color) => addBox([0.08, 0.08, d], [x, y, 0], emissiveMat(color));
    for (const y of [0.12, h - 0.14]) {
      stripX(-hw, hw, y, hd - 0.06, data.neon.south);
      if (db && y < db.height) {
        stripX(-hw, db.x0, y, -hd + 0.06, data.neon.north);
        stripX(db.x1, hw, y, -hd + 0.06, data.neon.north);
      } else {
        stripX(-hw, hw, y, -hd + 0.06, data.neon.north);
      }
      stripZ(-hw + 0.06, y, data.neon.west);
      stripZ(hw - 0.06, y, data.neon.east);
    }

    // Props
    for (const p of data.props) {
      if (p.invisible) continue;
      const geo =
        p.shape === 'cylinder'
          ? new THREE.CylinderGeometry(p.radius, p.radius, p.height, 28)
          : new THREE.BoxGeometry(...p.size);
      const opacity = p.opacity ?? 1;
      const mat = new THREE.MeshStandardMaterial({
        color: p.color ?? 0x1a1a2a,
        roughness: p.roughness ?? 0.45,
        metalness: p.metalness ?? 0.6,
        emissive: p.emissive ?? 0x000000,
        emissiveIntensity: p.emissiveIntensity ?? 0,
        transparent: opacity < 1,
        opacity,
      });
      if (opacity < 1) mat.depthWrite = false;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...p.pos);
      if (p.rot) mesh.rotation.set(...p.rot);
      mesh.userData.baseEmissive = mat.emissive.getHex();
      mesh.userData.baseIntensity = mat.emissiveIntensity;
      group.add(mesh);
      this.props.set(p.id, mesh);
    }

    // Props that only appear later (what Subject 04 left behind) start hidden; Game shows them when their flag is set
    for (const p of data.props) if (p.appearsWith) this.setPropVisible(p.id, false);

    // The figure in the glass: one pane at a time, across all the panes of the room
    if (data.shadow) {
      const { absence, faded } = data.shadow; // optional: a room where it comes back sooner, or shows more clearly
      const panes = data.shadow.glass.map((id) => new GlassShadow({ glass: data.props.find((p) => p.id === id), ...(absence && { absence }), ...(faded && { faded }) }));
      this.shadow = new GlassFigures(panes, { onAppear: (pane) => this.bus.emit('shadow:appeared', { room: data.id, pane }) }).addTo(group);
    }

    this.colliders = buildColliders(data);
    this.interactables = buildInteractables(data);
    if (db) this._buildDoorAndCorridor(data, wallMat);

    // Signs: above the room's door (door.label), above the door the player came in by (entry.label), and any others the room lists (cells, a booth...)
    this.signs = [];
    if (data.door?.label) this._addSign({ text: data.door.label, pos: [data.door.x, data.door.height + 0.42, -hd + 0.09], w: 2.2, h: 0.55 });
    if (data.entry?.label) this._addSign({ text: data.entry.label, pos: [0, 3.3, hd - 0.09], yaw: Math.PI, w: 2.2, h: 0.55 }); // the way in
    for (const l of data.labels ?? []) this._addSign(l);
    return this;
  }

  _buildDoorAndCorridor(data, wallMat) {
    const group = this.group;
    const { door, corridor } = data;
    const hd = data.size.d / 2;
    const db = doorBounds(data);
    const cb = corridorBounds(data);
    const wv = WALL_VISUAL;
    const addBox = (size, pos, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      m.position.set(...pos);
      group.add(m);
      return m;
    };

    // --- Door panels (slide sideways into the wall) ---
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x14141f, roughness: 0.35, metalness: 0.85 });
    const pw = door.width / 2 - 0.01;
    const panels = [-1, 1].map((side) => {
      const p = addBox([pw, door.height - 0.02, 0.2], [door.x + side * (door.width / 4), door.height / 2, -hd - wv / 2], panelMat);
      return p;
    });

    // --- Indicators: frame, status light, seams, control panel (all recoloured by DoorController) ---
    const indicators = [];
    const ind = (size, pos, parent = group) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), emissiveMat(0xff3b6b, 1.4));
      m.position.set(...pos);
      m.userData.baseEmissive = 0xff3b6b;
      m.userData.baseIntensity = 1.4;
      parent.add(m);
      indicators.push(m);
      return m;
    };
    ind([0.08, door.height, 0.08], [db.x0 - 0.04, door.height / 2, -hd + 0.04]);
    ind([0.08, door.height, 0.08], [db.x1 + 0.04, door.height / 2, -hd + 0.04]);
    ind([door.width + 0.16, 0.08, 0.08], [door.x, door.height + 0.04, -hd + 0.04]);
    ind([1.2, 0.1, 0.06], [door.x, door.height + 0.3, -hd + 0.03]); // status light
    ind([0.04, door.height - 0.3, 0.22], [door.width / 4 - 0.03, 0, 0], panels[0]); // seams move with the panels
    ind([0.04, door.height - 0.3, 0.22], [-(door.width / 4 - 0.03), 0, 0], panels[1]);
    const ctl = this.props.get(door.panelProp);
    if (ctl) indicators.push(ctl);

    // --- Corridor behind the door ---
    const len = corridor.depth;
    const zc = (cb.zNear + cb.zEnd) / 2;
    const cw = door.width;
    const ch = corridor.height;
    const cfloor = new THREE.Mesh(
      new THREE.PlaneGeometry(cw, len),
      new THREE.MeshStandardMaterial({ color: 0x0b0a16, roughness: 0.3, metalness: 0.8 }),
    );
    cfloor.rotation.x = -Math.PI / 2;
    cfloor.position.set(door.x, 0.005, zc);
    group.add(cfloor);
    const cceil = new THREE.Mesh(new THREE.PlaneGeometry(cw, len), new THREE.MeshStandardMaterial({ color: 0x0b0b14 }));
    cceil.rotation.x = Math.PI / 2;
    cceil.position.set(door.x, ch, zc);
    group.add(cceil);
    addBox([0.3, ch, len], [db.x0 - 0.15, ch / 2, zc], wallMat);
    addBox([0.3, ch, len], [db.x1 + 0.15, ch / 2, zc], wallMat);
    const eb = exitBounds(data);
    if (!eb) addBox([cw + 0.6, ch, 0.3], [door.x, ch / 2, cb.zEnd - 0.15], wallMat);
    else this._buildExit(data, cb, eb, wallMat, addBox);
    addBox([0.06, 0.04, len], [db.x0 + 0.1, 0.03, zc], emissiveMat(0x22d3ee, 1.6));
    addBox([0.06, 0.04, len], [db.x1 - 0.1, 0.03, zc], emissiveMat(0x22d3ee, 1.6));
    addBox([0.12, 0.04, len], [door.x, ch - 0.03, zc], emissiveMat(0xa855f7, 1.6));
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.5),
      new THREE.MeshBasicMaterial({ map: makeLabelTexture(corridor.label), transparent: true, depthWrite: false }),
    );
    sign.position.set(door.x, 1.9, cb.zEnd + 0.02);
    group.add(sign);

    const light = new THREE.PointLight(0x22d3ee, 0, 14, 2);
    light.position.set(door.x, 2.6, zc);
    group.add(light);

    this.door = new DoorController({
      bus: this.bus,
      id: door.id,
      panels,
      slide: door.width / 2,
      collider: this.colliders.find((c) => c.id === 'door'),
      indicators,
      lights: [{ light, target: 28 }],
    });
  }

  /** End wall with a doorway, sliding exit door, and a dark vestibule behind it. */
  _buildExit(data, cb, eb, wallMat, addBox) {
    const { door, corridor } = data;
    const ch = corridor.height;
    const exit = corridor.exit;
    const zw = cb.zEnd - 0.15;
    // wall segments either side of and above the doorway
    addBox([eb.x0 - (door.x - door.width / 2 - 0.3), ch, 0.3], [(eb.x0 + door.x - door.width / 2 - 0.3) / 2, ch / 2, zw], wallMat);
    addBox([door.x + door.width / 2 + 0.3 - eb.x1, ch, 0.3], [(eb.x1 + door.x + door.width / 2 + 0.3) / 2, ch / 2, zw], wallMat);
    addBox([exit.width, ch - exit.height, 0.3], [door.x, exit.height + (ch - exit.height) / 2, zw], wallMat);
    // vestibule (3 m deep), lit when the door opens
    const vd = 3;
    const vz = cb.zEnd - vd / 2;
    const vMat = new THREE.MeshStandardMaterial({ color: 0x0b0a16, roughness: 0.3, metalness: 0.8 });
    const vf = new THREE.Mesh(new THREE.PlaneGeometry(exit.width + 0.6, vd), vMat);
    vf.rotation.x = -Math.PI / 2;
    vf.position.set(door.x, 0.005, vz);
    this.group.add(vf);
    addBox([0.3, ch, vd], [eb.x0 - 0.15, ch / 2, vz], wallMat);
    addBox([0.3, ch, vd], [eb.x1 + 0.15, ch / 2, vz], wallMat);
    addBox([exit.width + 0.6, ch, 0.3], [door.x, ch / 2, cb.zEnd - vd - 0.15], wallMat);
    addBox([exit.width, 0.05, vd], [door.x, 0.02, vz], emissiveMat(0x34f5a1, 1.4));
    const vl = new THREE.PointLight(0xbff4ff, 0, 9, 2);
    vl.position.set(door.x, 2.3, vz);
    this.group.add(vl);

    // door panels + frame (recoloured by the controller)
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x14141f, roughness: 0.35, metalness: 0.85 });
    const pw = exit.width / 2 - 0.01;
    const panels = [-1, 1].map((side) =>
      addBox([pw, exit.height - 0.02, 0.2], [door.x + side * (exit.width / 4), exit.height / 2, cb.zEnd - 0.15], panelMat),
    );
    const indicators = [];
    const ind = (size, pos) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), emissiveMat(0xff3b6b, 1.4));
      m.position.set(...pos);
      m.userData.baseEmissive = 0xff3b6b;
      m.userData.baseIntensity = 1.4;
      this.group.add(m);
      indicators.push(m);
    };
    ind([0.08, exit.height, 0.08], [eb.x0 - 0.04, exit.height / 2, cb.zEnd + 0.04]);
    ind([0.08, exit.height, 0.08], [eb.x1 + 0.04, exit.height / 2, cb.zEnd + 0.04]);
    ind([exit.width + 0.16, 0.08, 0.08], [door.x, exit.height + 0.04, cb.zEnd + 0.04]);

    this.exitDoor = new DoorController({
      bus: this.bus,
      id: 'door-exit',
      panels,
      slide: exit.width / 2,
      collider: this.colliders.find((c) => c.id === 'exit-door'),
      indicators,
      lights: [{ light: vl, target: 18 }],
      openColor: 0xbff4ff,
      duration: 2.2,
    });
    this.exitDoor.eventNames = { opening: 'exit:opening', opened: 'exit:opened' };
  }

  unload() {
    if (this.group) {
      this.scene.remove(this.group);
      this.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose?.();
      });
    }
    this.props.clear();
    this.tweens = [];
    this.parts.clear();
    this.door = null;
    this.exitDoor = null;
    this.shadow = null;
    this.group = null;
  }

  update(dt) {
    if (this.door) this.door.update(dt);
    if (this.exitDoor) this.exitDoor.update(dt);
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const e = tw.t * tw.t * (3 - 2 * tw.t);
      tw.mesh.position.lerpVectors(tw.from, tw.to, e);
      if (tw.t >= 1) this.tweens.splice(i, 1);
    }
    for (const part of this.parts.values()) this._stepPart(part, dt);
  }

  /**
   * Cabinet doors and drawers (interactable `opens`, see data/rooms.js). `open` true swings the doors open on their
   * hinges and slides the drawers out; false closes them again. A locked one does not open: it rattles.
   *  opens.parts: [{ prop, hinge: [x, z], angle }]  a door turning by `angle` (radians) around a vertical hinge at x, z
   *               [{ prop, slide: [dx, dy, dz] }]   a drawer sliding by that much
   */
  operate(opens, open, { locked = false, closeAfter = 0 } = {}) {
    for (const spec of opens?.parts ?? []) {
      const part = this._part(spec);
      if (!part) continue;
      if (locked && open) part.rattle = RATTLE_TIME;
      else part.target = open ? 1 : 0;
      part.closeIn = open && !locked ? closeAfter : 0; // > 0: shut again by itself after that many seconds
    }
  }

  /** Close every open door and drawer of the room. */
  closeAll() {
    for (const part of this.parts.values()) {
      part.target = 0;
      part.closeIn = 0;
    }
  }

  /** How far each moving part is open, 0..1 (for tests). */
  partsState() {
    return Object.fromEntries([...this.parts].map(([id, p]) => [id, { open: Math.round(p.value * 100) / 100, target: p.target, rattling: p.rattle > 0 }]));
  }

  _part(spec) {
    if (this.parts.has(spec.prop)) return this.parts.get(spec.prop);
    const mesh = this.props.get(spec.prop);
    if (!mesh) return null;
    const part = { spec, mesh, base: mesh.position.clone(), baseRotY: mesh.rotation.y, value: 0, target: 0, rattle: 0, closeIn: 0 };
    this.parts.set(spec.prop, part);
    return part;
  }

  _stepPart(part, dt) {
    if (part.closeIn > 0 && (part.closeIn -= dt) <= 0) {
      part.closeIn = 0;
      part.target = 0;
    }
    if (part.value === part.target && part.rattle <= 0) return;
    const dur = part.spec.hinge ? 0.75 : 0.5;
    if (part.value < part.target) part.value = Math.min(part.target, part.value + dt / dur);
    else if (part.value > part.target) part.value = Math.max(part.target, part.value - dt / dur);
    part.rattle = Math.max(0, part.rattle - dt);
    const e = part.value * part.value * (3 - 2 * part.value);
    const shake = part.rattle > 0 ? Math.sin(part.rattle * 70) * (part.rattle / RATTLE_TIME) : 0;
    const { mesh, base } = part;
    if (part.spec.hinge) {
      const [px, pz] = part.spec.hinge;
      const a = e * part.spec.angle + shake * 0.05 * Math.sign(part.spec.angle);
      const dx = base.x - px;
      const dz = base.z - pz;
      mesh.position.set(px + dx * Math.cos(a) + dz * Math.sin(a), base.y, pz - dx * Math.sin(a) + dz * Math.cos(a));
      mesh.rotation.y = part.baseRotY + a;
    } else {
      const [sx, sy, sz] = part.spec.slide;
      const k = e + shake * (0.025 / Math.max(0.05, Math.hypot(sx, sy, sz)));
      mesh.position.set(base.x + sx * k, base.y + sy * k, base.z + sz * k);
    }
  }

  getFloorHeight() {
    return 0;
  }

  /** Subtle emissive highlight on an interactable's props while the player is in range (green once fully inspected). */
  setHighlight(interactable, on, color = 0x22d3ee) {
    for (const propId of interactable.def.highlight ?? []) {
      const m = this.props.get(propId);
      if (!m) continue;
      m.material.emissive.setHex(on ? color : m.userData.baseEmissive);
      m.material.emissiveIntensity = on ? 0.55 : m.userData.baseIntensity;
    }
  }

  setPropColor(propId, hex) {
    const m = this.props.get(propId);
    if (!m) return;
    m.material.color.setHex(hex);
    m.material.emissive.setHex(hex);
    m.userData.baseEmissive = hex;
  }

  /** Switch a prop's collider on or off (a door that has opened can be walked through). */
  setColliderEnabled(id, enabled) {
    const c = this.colliders.find((x) => x.id === id);
    if (c) c.enabled = !!enabled;
  }

  /** A sign: two lines of glowing text on a plane facing `yaw` (door names, cell numbers). */
  _addSign({ text, pos, yaw = 0, w = 2, h = 0.5 }) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: makeLabelTexture(text), transparent: true, depthWrite: false }),
    );
    sign.position.set(...pos);
    sign.rotation.y = yaw;
    sign.name = `sign:${text[0]}`;
    this.group.add(sign);
    this.signs.push({ text: text.filter(Boolean).join(' \u00B7 '), pos });
    return sign;
  }

  setPropVisible(propId, visible) {
    const m = this.props.get(propId);
    if (m) m.visible = visible;
  }

  /** Smoothly move a prop by `delta` (e.g. a drawer sliding open). */
  slideProp(propId, delta, duration = 0.7) {
    const m = this.props.get(propId);
    if (!m) return;
    const from = m.position.clone();
    if (duration <= 0) {
      m.position.add(new THREE.Vector3(...delta));
      return;
    }
    this.tweens.push({ mesh: m, from, to: from.clone().add(new THREE.Vector3(...delta)), t: 0, dur: duration });
  }
}
