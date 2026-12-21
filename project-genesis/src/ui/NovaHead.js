import * as THREE from 'three';

/**
 * NOVA's head: a hologram made of light, sculpted in code (no model files). The face is a dense sphere pushed into shape by
 * `sculpt`; the mouth, smile and brow are morph targets made by sculpting it again with other settings.
 * Units: chin at y = -1, crown at y = 1, eyes near y = 0, the face looks towards +Z.
 */
const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const COLS = 210;
const ROWS = 190;
const EYE = { x: 0.275, y: 0.0, z: 0.535, r: 0.165 };
const LIP_Y = -0.585;

/** One surface point. `shape`: how far the mouth is open, the smile and the frown (0..1). Writes position and tint. */
function sculpt(a, polar, shape, pos, tint) {
  const s = Math.sin(polar);
  const round = Math.pow(s, 0.86); // fuller than a sphere at the crown and the jaw
  const dx = Math.sin(a) * round;
  const dy = Math.cos(polar);
  const dz = Math.cos(a) * round;

  // Skull: egg-shaped, narrow jaw, slightly flat face
  let x = dx * 0.7;
  let y = dy;
  let z = dz * (dz > 0 ? 0.8 : 1.06);
  x *= 1 - 0.3 * smooth(-0.1, -1.05, dy);
  if (dz < 0) z *= 1 - 0.35 * smooth(-0.2, -1, dy);
  const front = smooth(0.1, 0.5, dz);
  const ax = Math.abs(x);

  // Features, as additions to the depth
  const t = (0.13 - y) / 0.5; // 0 at the bridge of the nose, 1 at its tip
  const noseH = (0.035 + 0.185 * Math.pow(Math.max(0, Math.min(1, t)), 1.4)) * smooth(-0.35, 0.1, t) * (1 - smooth(1.0, 1.17, t));
  const mouthW = gauss(x, 0.125);
  let d = 0;
  d += noseH * gauss(x, 0.032 + 0.024 * Math.max(0, Math.min(1, t)));
  d += 0.055 * gauss(ax - 0.088, 0.032) * gauss(y + 0.35, 0.035); // wings of the nose
  d -= 0.1 * gauss(ax - EYE.x, 0.125) * gauss(y - EYE.y, 0.085); // eye sockets
  d += 0.035 * gauss(ax - 0.26, 0.17) * gauss(y - 0.185, 0.06); // brow
  d += 0.045 * gauss(ax - 0.4, 0.14) * gauss(y + 0.2, 0.12); // cheekbones
  d -= 0.018 * gauss(ax - 0.36, 0.1) * gauss(y + 0.5, 0.13); // hollow below them
  d += 0.055 * mouthW * gauss(y - (LIP_Y + 0.04 - 0.012 * gauss(x, 0.02)), 0.026);
  d += 0.068 * gauss(x, 0.11) * gauss(y - (LIP_Y - 0.05), 0.03);
  d -= 0.045 * gauss(x, 0.09) * gauss(y - LIP_Y, 0.011); // line between the lips
  d -= 0.022 * gauss(x, 0.12) * gauss(y - (LIP_Y - 0.13), 0.035);
  d += 0.075 * gauss(x, 0.15) * gauss(y + 0.88, 0.1); // chin
  z += d * front;

  // Tint: lips and brows
  const lip = front * smooth(0.21, 0.15, ax) * smooth(0.085, 0.06, Math.abs(y - (LIP_Y - 0.008)) + ax * 0.22);
  const browLine = 0.2 + 0.045 * Math.sin((ax - 0.1) * 5.2);
  const brow = front * smooth(0.1, 0.16, ax) * smooth(0.45, 0.38, ax) * gauss(y - browLine, 0.014 + 0.012 * smooth(0.42, 0.14, ax));
  const inner = front * gauss(y - LIP_Y, 0.011) * smooth(0.18, 0.12, ax);

  // Expressions
  if (shape.open) {
    const below = smooth(LIP_Y + 0.006, LIP_Y - 0.012, y);
    const width = gauss(x, 0.1);
    const gap = gauss(y - LIP_Y, 0.012) * gauss(x, 0.1);
    const jaw = smooth(LIP_Y + 0.12, LIP_Y - 0.25, y); // the jaw follows softly, without a crease in the cheeks
    y -= shape.open * front * (0.085 * below * width * smooth(-1.05, -0.7, y) + 0.04 * jaw);
    z -= shape.open * front * gap * 0.2;
  }
  if (shape.smile) {
    const corner = gauss(ax - 0.18, 0.075) * gauss(y - LIP_Y, 0.08) * front;
    y += shape.smile * corner * 0.035;
    x += shape.smile * corner * 0.03 * Math.sign(x);
    z += shape.smile * front * 0.02 * gauss(ax - 0.36, 0.1) * gauss(y + 0.3, 0.1);
  }
  if (shape.frown) {
    y -= shape.frown * front * 0.045 * gauss(ax - 0.12, 0.1) * gauss(y - 0.2, 0.07);
    y += shape.frown * front * 0.025 * gauss(ax - 0.4, 0.08) * gauss(y - 0.22, 0.05);
    z += shape.frown * front * 0.02 * gauss(ax - 0.1, 0.05) * gauss(y - 0.17, 0.05);
  }

  pos.push(x, y, z);
  if (tint) {
    const mix = (from, to, k) => from + (to - from) * k;
    const c = [0.8, 0.87, 0.95];
    const over = (r, g, b, k) => {
      c[0] = mix(c[0], r, k);
      c[1] = mix(c[1], g, k);
      c[2] = mix(c[2], b, k);
    };
    over(0.5, 0.13, 0.28, lip * 0.9);
    over(0.09, 0.09, 0.2, Math.min(1, brow * 1.1));
    over(0.02, 0.01, 0.03, inner);
    tint.push(...c);
  }
}

function surface(shape, withTint) {
  const pos = [];
  const tint = withTint ? [] : null;
  for (let r = 0; r <= ROWS; r++) {
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * Math.PI * 2 - Math.PI;
      sculpt(u - 0.55 * Math.sin(u), (r / ROWS) * Math.PI, shape, pos, tint); // more points towards the face
    }
  }
  return { pos, tint };
}

function headGeometry() {
  const index = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * (COLS + 1) + c;
      index.push(i, i + COLS + 1, i + 1, i + 1, i + COLS + 1, i + COLS + 2);
    }
  }
  const build = (shape, withTint) => {
    const g = new THREE.BufferGeometry();
    const { pos, tint } = surface(shape, withTint);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (tint) {
      g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    }
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const base = build({}, true);
  const minus = (a, b) => new THREE.Float32BufferAttribute(a.array.map((v, i) => v - b.array[i]), 3);
  base.morphTargetsRelative = true;
  base.morphAttributes = { position: [], normal: [] };
  for (const shape of [{ open: 1 }, { smile: 1 }, { frown: 1 }]) {
    const g = build(shape, false);
    base.morphAttributes.position.push(minus(g.attributes.position, base.attributes.position));
    base.morphAttributes.normal.push(minus(g.attributes.normal, base.attributes.normal));
    g.dispose();
  }
  return base;
}

/** Shared GLSL: smooth 3D noise. */
const NOISE = /* glsl */ `
  float nvHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float nvNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nvHash(i), nvHash(i + vec3(1,0,0)), f.x), mix(nvHash(i + vec3(0,1,0)), nvHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(nvHash(i + vec3(0,0,1)), nvHash(i + vec3(1,0,1)), f.x), mix(nvHash(i + vec3(0,1,1)), nvHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

/** A lit material whose shading is redrawn as light: two-colour gradient, fine raster, glowing rim, veins of energy. */
function hologram(uniforms, params = {}) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.4, transparent: true, ...params });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHead = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHead;\nuniform vec3 uA;\nuniform vec3 uB;\nuniform float uTime;\nuniform float uRaster;\nuniform float uWhole;\n${NOISE}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        float lum = dot(outgoingLight, vec3(0.3, 0.45, 0.25));
        float side = smoothstep(-0.3, 0.62, vHead.x + 0.4 * (nvNoise(vHead * 2.3 + uTime * 0.1) - 0.5));
        vec3 tone = mix(uA, uB, side);
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
        vec2 cell = fract(gl_FragCoord.xy / uRaster) - 0.5;
        float raster = 0.6 + 0.62 * smoothstep(0.5, 0.1, length(cell));
        vec3 q = vHead * vec3(3.2, 2.2, 3.2) + vec3(0.0, -uTime * 0.12, uTime * 0.05);
        q += 0.9 * vec3(nvNoise(q * 1.3), nvNoise(q * 1.3 + 7.0), nvNoise(q * 1.3 + 13.0));
        float vein = pow(1.0 - abs(2.0 * nvNoise(q * 1.5) - 1.0), 14.0) + 0.6 * pow(1.0 - abs(2.0 * nvNoise(q * 3.1 + 5.0) - 1.0), 16.0);
        float reach = smoothstep(0.15, 0.6, vHead.x) + smoothstep(0.45, 0.95, vHead.y) * 0.8; // energy gathers at the back and the crown
        float gone = smoothstep(0.5, 0.72, nvNoise(vHead * 4.5 + uTime * 0.08)) * smoothstep(0.3, 0.7, vHead.x - 0.25 * vHead.z) * (1.0 - uWhole); // she breaks up into light at the back
        outgoingLight = tone * (0.03 + 1.3 * pow(lum, 2.0)) * raster * (1.0 - 0.85 * gone)
          + mix(tone, vec3(1.0), 0.55) * pow(lum, 3.0) * 0.32
          + tone * rim * 0.8
          + mix(tone, vec3(1.0), 0.3) * vein * clamp(reach + 0.12, 0.0, 1.0) * (0.95 - 0.8 * uWhole)
          ;
        // The neck breaks up into grains of light above the projector
        float solid = max(uWhole, smoothstep(-1.32, -0.9, vHead.y)); // (the wig stays whole)
        if (nvHash(floor(vHead * 60.0)) > solid * 1.02) discard;
        outgoingLight *= 0.35 + 0.65 * solid;
        #include <opaque_fragment>`);
  };
  return m;
}

/** Additive points and lines that shimmer and drift. `drift`: how far they wander. */
function lightMaterial(uniforms, { drift = 0.03, size = 0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...uniforms, uDrift: { value: drift }, uSize: { value: size } },
    vertexShader: /* glsl */ `
      attribute float seed; attribute float glow;
      uniform float uTime, uDrift, uSize, uScale; uniform vec3 uA, uB; varying vec3 vCol;
      ${NOISE}
      void main() {
        vec3 p = position;
        vec3 n = vec3(nvNoise(p * 2.1 + uTime * 0.25), nvNoise(p * 2.1 + 9.0 + uTime * 0.22), nvNoise(p * 2.1 + 21.0 - uTime * 0.2)) - 0.5;
        p += n * uDrift * 2.0;
        vec4 w = modelMatrix * vec4(p, 1.0);
        float tw = 0.65 + 0.35 * sin(uTime * (1.0 + seed * 2.5) + seed * 40.0);
        vCol = mix(mix(uA, uB, smoothstep(-0.35, 0.6, w.x)), vec3(1.0), seed * seed * 0.45) * glow * tw * smoothstep(-1.75, -1.0, w.y);
        gl_Position = projectionMatrix * viewMatrix * w;
        gl_PointSize = max(1.0, uSize * uScale * (0.5 + seed));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uSize; varying vec3 vCol;
      void main() {
        float a = uSize > 0.0 ? smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) : 1.0;
        gl_FragColor = vec4(vCol * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Repeatable pseudo-random numbers, so she looks the same every time. */
function randoms(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function lightGeometry(pos, seed, glow) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1));
  return g;
}

/** A pink bob wig: a glossy shell around the head with a blunt fringe, open in front of the face. */
function wigGeometry() {
  const cols = 320;
  const rows = 110;
  const fringe = 0.425; // where the fringe is cut, just above the brows
  const opening = 0.84; // half the width of the opening for the face, in radians
  const pos = [];
  const tint = [];
  const index = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 at the crown, 1 at the tips
    const polar = Math.min(v / 0.52, 1) * Math.PI * 0.5;
    const drop = Math.max(0, (v - 0.52) / 0.48);
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const a = u * Math.PI; // 0 = the middle of the face
      const strand = Math.sin(a * 34 + v * 5) * 0.6 + Math.sin(a * 83 - v * 3) * 0.4;
      const ring = Math.pow(Math.sin(polar), 0.84);
      const flare = 1 + 0.07 * Math.sin(drop * Math.PI * 0.8) - 0.13 * smooth(0.6, 1, drop);
      const k = (1 + strand * 0.011) * flare;
      const tips = drop * (0.98 + 0.1 * Math.cos(a)); // a little longer towards the face
      const cos = Math.cos(a);
      pos.push(Math.sin(a) * ring * 0.83 * k, Math.cos(polar) * 1.09 - tips, cos * ring * (cos > 0 ? 0.9 : 1.17) * k);
      const shine = 0.62 + 0.24 * strand + 0.35 * gauss(v - 0.2, 0.05); // strands, and a band of gloss around the crown
      tint.push(shine, shine, shine);
      const acrossFace = v >= fringe && Math.abs(a) < opening && Math.abs(a + (2 * Math.PI) / cols) < opening;
      if (r < rows && c < cols && !acrossFace) {
        const i = r * (cols + 1) + c;
        index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Motes on the skin and a cloud of sparks coming off the back of the head. */
function motes(skinPos) {
  const rnd = randoms(4242);
  const pos = [];
  const seed = [];
  const glow = [];
  const count = skinPos.length / 3;
  for (let i = 0; i < 4200; i++) {
    const v = Math.floor(rnd() * count) * 3;
    const row = Math.floor(v / 3 / (COLS + 1)) / ROWS;
    if (rnd() > Math.sin(row * Math.PI)) continue; // the grid is crowded at the crown: even it out
    const [x, y, z] = [skinPos[v], skinPos[v + 1], skinPos[v + 2]];
    const face = z > 0.35 && Math.abs(x) < 0.5;
    const out = face ? 1.004 : 1.01 + (x > 0 ? rnd() * rnd() * 0.95 : rnd() * rnd() * 0.16);
    pos.push(x * out, y * (1 + (out - 1) * 0.5), z * out);
    seed.push(rnd());
    glow.push(face ? 0.14 : 0.6);
  }
  return lightGeometry(pos, seed, glow);
}

function earGeometry() {
  const curve = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([y, z, x]) => new THREE.Vector3(x, y, z))), 48, r, 10);
  return [
    curve([[-0.02, 0.05, 0.02], [0.1, 0.075, 0.03], [0.2, 0.01, 0.06], [0.2, -0.1, 0.085], [0.09, -0.16, 0.09], [-0.05, -0.12, 0.07], [-0.14, -0.05, 0.04]], 0.026),
    curve([[0.12, -0.03, 0.045], [0.07, -0.09, 0.06], [-0.03, -0.07, 0.05], [-0.08, -0.01, 0.03]], 0.02),
    new THREE.SphereGeometry(0.05, 20, 14).scale(0.55, 1, 0.8).translate(0.03, -0.17, -0.01),
    new THREE.SphereGeometry(0.15, 24, 18).scale(0.2, 1.05, 0.8).translate(0.012, 0.03, -0.04),
    new THREE.SphereGeometry(0.032, 14, 10).translate(0.03, -0.02, 0.05),
  ];
}

const white = (g) => {
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(0.7), 3));
  return g;
};

export class NovaHead {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 1); // black is transparent: the canvas is blended as light ("screen")
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(25, 1, 0.1, 20);
    this.camera.position.set(0, -0.16, 6.2);
    this.camera.lookAt(0, -0.22, 0);
    this.uniforms = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 }, uRaster: { value: 3 }, uWhole: { value: 0 }, uScale: { value: 1 } };

    // Cinematic light: one soft key from the upper left, a strong edge light from behind, little else
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(-3, 2, 3);
    const edge = new THREE.DirectionalLight(0xffffff, 1.9);
    edge.position.set(3.5, 0.6, -1.4);
    const under = new THREE.DirectionalLight(0xffffff, 0.45);
    under.position.set(0.3, -3, 2);
    this.scene.add(key, edge, under, new THREE.AmbientLight(0xffffff, 0.12));

    const skin = hologram(this.uniforms);
    const lidMat = hologram(this.uniforms, { side: THREE.DoubleSide });
    this.head = new THREE.Group();
    this.face = new THREE.Mesh(headGeometry(), skin);
    this.face.frustumCulled = false;
    this.head.add(this.face);

    this.iris = new THREE.MeshBasicMaterial();
    this.sclera = new THREE.MeshBasicMaterial();
    const dark = new THREE.MeshBasicMaterial({ color: 0x02030a });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.eyes = [-1, 1].map((side) => {
      const socket = new THREE.Group();
      socket.position.set(side * EYE.x, EYE.y, EYE.z);
      socket.rotation.z = side * 0.09; // outer corners a little higher
      const ball = new THREE.Group();
      const cap = (r, angle, mat) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 10, 0, Math.PI * 2, 0, angle), mat);
        m.rotation.x = Math.PI / 2; // the cap's pole points forward
        return m;
      };
      ball.add(
        new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 28, 20), this.sclera),
        cap(EYE.r + 0.002, 0.5, dark),
        cap(EYE.r + 0.004, 0.44, this.iris),
        cap(EYE.r + 0.006, 0.21, dark),
      );
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), glint);
      spot.position.set(-0.035, 0.045, EYE.r - 0.004);
      const lid = (r, from) => new THREE.Mesh(white(new THREE.SphereGeometry(r, 32, 14, 0, Math.PI * 2, from, Math.PI / 2)), lidMat);
      const upper = lid(EYE.r + 0.013, 0);
      const lower = lid(EYE.r + 0.01, Math.PI / 2);
      const lash = new THREE.Mesh(new THREE.TorusGeometry(EYE.r + 0.016, 0.009, 6, 40), dark);
      lash.rotation.x = Math.PI / 2;
      upper.add(lash);
      socket.add(ball, spot, upper, lower);
      this.head.add(socket);
      return { ball, upper, lower };
    });

    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      for (const g of earGeometry()) ear.add(new THREE.Mesh(white(g), lidMat));
      ear.position.set(side * 0.665, -0.07, -0.13);
      ear.scale.set(side * 1.15, 1.15, 1.15);
      ear.rotation.y = side * 0.25;
      this.head.add(ear);
    }
    const neck = new THREE.Mesh(white(new THREE.CylinderGeometry(0.34, 0.42, 1.3, 48, 12, true)), lidMat);
    neck.position.set(0, -1.2, -0.2);
    neck.rotation.x = 0.12;
    this.head.add(neck);

    // The wig keeps its own pink whatever her mood
    const pink = { ...this.uniforms, uA: { value: new THREE.Color(0xff4fa8) }, uB: { value: new THREE.Color(0xff2fc4) }, uWhole: { value: 1 } };
    this.head.add(new THREE.Mesh(wigGeometry(), hologram(pink, { side: THREE.DoubleSide, roughness: 0.3 })));
    this.head.add(new THREE.Points(motes(this.face.geometry.attributes.position.array), lightMaterial(this.uniforms, { drift: 0.06, size: 1.5 })));
    this.scene.add(this.head);
    this._projector();
    this.size = 0;
  }

  /** The base she is projected from: rings of light on the floor, a bright source and a beam. */
  _projector() {
    this.base = new THREE.Group();
    this.base.position.y = -1.5;
    this.baseMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.faintMat = this.baseMat.clone();
    this.faintMat.opacity = 0.28;
    for (const [r, w, mat] of [[0.3, 0.012, this.baseMat], [0.62, 0.008, this.faintMat], [0.86, 0.014, this.baseMat], [1.12, 0.007, this.faintMat]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 90), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -r * 0.03;
      this.base.add(ring);
    }
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform float uTime; varying vec2 vUv;
        void main() {
          float rays = 0.6 + 0.4 * sin(vUv.x * 95.0 + uTime) * sin(vUv.x * 41.0 - uTime * 0.7);
          gl_FragColor = vec4(mix(uA, vec3(1.0), 0.4) * pow(1.0 - vUv.y, 2.2) * rays * 0.4, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.04, 0.75, 64, 1, true), this.beamMat);
    beam.position.y = 0.37;
    const source = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 12).scale(1.6, 0.6, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.base.add(beam, source);
    this.scene.add(this.base);
  }

  /**
   * Draws one frame and returns the canvas holding it.
   * pose: { rgb, rgb2, time, open, smile, frown, lid (0 closed..1 wide), gaze, gazeY, yaw, pitch, roll, lean }
   */
  render(size, pose) {
    if (size !== this.size) {
      this.size = size;
      this.renderer.setSize(size, size, false);
      this.uniforms.uRaster.value = Math.max(2.5, size / 190);
      this.uniforms.uScale.value = Math.max(1, size / 330);
    }
    const { uA, uB, uTime } = this.uniforms;
    uA.value.setRGB(...pose.rgb.map((c) => c / 255), THREE.SRGBColorSpace);
    uB.value.setRGB(...pose.rgb2.map((c) => c / 255), THREE.SRGBColorSpace);
    uTime.value = pose.time;
    this.iris.color.copy(uA.value).multiplyScalar(0.75);
    this.sclera.color.copy(uA.value).lerp(new THREE.Color(1, 1, 1), 0.3).multiplyScalar(0.42);
    this.baseMat.color.copy(uA.value).multiplyScalar(1.3);
    this.faintMat.color.copy(uB.value);
    this.face.morphTargetInfluences[0] = pose.open;
    this.face.morphTargetInfluences[1] = pose.smile;
    this.face.morphTargetInfluences[2] = pose.frown;
    for (const { ball, upper, lower } of this.eyes) {
      ball.rotation.set(pose.gazeY, pose.gaze, 0);
      upper.rotation.x = 0.2 - 0.8 * pose.lid;
      lower.rotation.x = 0.13 + 0.13 * pose.lid;
    }
    this.head.rotation.set(pose.pitch, pose.yaw, pose.roll);
    this.head.position.z = pose.lean;
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }
}
