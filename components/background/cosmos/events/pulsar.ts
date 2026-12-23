// Pulsar (three.js). A tiny, white-hot spinning star with blazing magnetic poles fires two beams from them.
// The magnetic axis is tilted from the spin axis, so the beams sweep round in 3D like a lighthouse, with
// particles racing out along them. Glowing magnetic field loops turn with the star, sparks running along them;
// a disk of streaky, swirling gas blows outward round its middle (the same look as the black hole's disk), inside a churning blue-violet nebula. Each time a beam
// swings our way the star flares and a shock ring goes out. Halfway, a starquake: a big flare, a shockwave,
// a shudder, and the star spins faster after it (real pulsars "glitch" like this).
// Flares come at most once a second or so, well under the 3-a-second limit, so nothing strobes.
import type * as THREE from "three";
import { fade, lerp, phase } from "@/lib/cosmos";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 16000;
const SIZE = 0.17; // one unit, as a share of the shorter side of the screen
const STAR = 0.12; // the star's radius, in units
const BEAM = 7; // beam length, in units
const SPIN = 1.6; // rad / s at full speed (two beams: a flare about every 2 s)
const MAG_TILT = 0.6; // magnetic axis away from the spin axis
const QUAKE = 0.55; // when the starquake hits
const TAU = Math.PI * 2;
const INK = {
  dark: {
    beam: "#cfe0ff",
    core: "#9cc2ff",
    field: "#8fd3ff",
    wind: "#b48cff",
    disk: "#bfe0ff",
    jet: "#e6f0ff",
    neb: ["#3b5bff", "#9a4dff", "#2bb3ff"],
  },
  light: {
    beam: "#2f56c8",
    core: "#2a4fc0",
    field: "#1f6fb8",
    wind: "#6a35b8",
    disk: "#2a5fd0",
    jet: "#2f56c8",
    neb: ["#3552c4", "#7d3ac0", "#1f7fc0"],
  },
};

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

// A beam: an open cone from the pole. Brightest where the surface faces us (the middle of the cone on
// screen), fading along its length, with blobs of plasma streaming out along it.
const BEAM_VERTEX = /* glsl */ `
  uniform float uLen;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = vec3(position.x, position.y / uLen, position.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uPower;
  uniform float uSeed;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  ${NOISE}
  void main() {
    float face = pow(abs(dot(normalize(vN), normalize(vV))), uPower);
    float a = vP.y;
    float fall = smoothstep(0.0, 0.03, a) * pow(1.0 - a, 1.4) / (0.35 + a * 2.5);
    float ang = atan(vP.z, vP.x);
    float stream = 0.45 + 1.1 * noise(vec3(cos(ang) * 2.0, sin(ang) * 2.0, a * 16.0 - uTime * 7.0 + uSeed));
    float flick = 0.8 + 0.4 * noise(vec3(uTime * 6.0, uSeed, 0.0));
    gl_FragColor = vec4(uColor, clamp(face * fall * stream * flick * uAlpha, 0.0, 1.0));
  }
`;

// The star: white-hot, its magnetic poles (±y) blazing, the surface boiling.
const STAR_VERTEX = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vP = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uHot;
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  ${NOISE}
  void main() {
    vec3 p = normalize(vP);
    float cap = exp(-(1.0 - abs(p.y)) * 9.0);
    float boil = noise(p * 6.0 + vec3(0.0, uTime * 2.0, 0.0));
    float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    vec3 c = mix(uColor, vec3(1.0), 0.55 + 0.45 * uHot) * (0.75 + 0.35 * boil) + vec3(1.0) * cap * 1.5;
    c += uColor * rim * 0.8;
    gl_FragColor = vec4(c, uAlpha);
  }
`;

// A magnetic field line, with sparks running along it toward the poles.
const LINE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const LINE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uSeed;
  uniform float uFlare;
  varying vec2 vUv;
  void main() {
    float s = abs(vUv.x - 0.5) * 2.0; // 0 at the loop's top, 1 at the poles
    float spark = pow(fract(s * 1.5 - uTime * 0.9 + uSeed), 10.0);
    float b = (0.22 + 0.5 * uFlare) * (1.0 - 0.4 * s) + spark * (1.4 + uFlare);
    gl_FragColor = vec4(uColor, clamp(b * uAlpha, 0.0, 1.0));
  }
`;

// The wind disk round the star's middle, in the same streaky, swirling gas as the black hole's disk: long
// streaks going round (inner faster), blown outward, white-hot inside, through blue to violet, the side
// coming toward us brighter. Drawn twice (above and below) so its thickness shows.
const DISK_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const DISK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uEdge;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uFlare;
  uniform float uSeed;
  varying vec2 vP;
  ${NOISE}
  float fbm(vec3 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * noise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return s;
  }
  void main() {
    float r = length(vP);
    float edge = smoothstep(0.16, 0.4, r) * (1.0 - smoothstep(1.6, 3.2, r));
    if (edge <= 0.0) discard;
    float phi = atan(vP.y, vP.x);
    float spin = phi - uTime * 1.3 * pow(r, -1.5);
    vec3 sp = vec3(cos(spin) * 1.6, sin(spin) * 1.6, r * 2.4 - uTime * 0.5 + uSeed);
    float n = fbm(sp);
    float fine = fbm(sp * vec3(2.0, 2.0, 3.5) + 7.0);
    float dens = smoothstep(0.2, 0.75, n * 0.75 + fine * 0.4);
    float heat = pow(0.4 / max(r, 0.2), 0.9);
    float dop = 0.65 + 0.55 * (0.5 + 0.5 * sin(phi + 0.6));
    float flick = 0.85 + 0.3 * noise(vec3(uTime * 4.0, r, uSeed));
    float b = (heat * 1.4 + 0.25) * (0.25 + dens) * dop * flick * (1.0 + uFlare);
    vec3 c = mix(uEdge, uColor, smoothstep(0.2, 1.0, heat));
    c = mix(c, vec3(1.0), smoothstep(0.9, 1.6, b) * 0.8);
    gl_FragColor = vec4(c, clamp(b * edge * uAlpha, 0.0, 1.0));
  }
`;

// Particles, moved entirely on the GPU. Wind: blown outward round the spin equator, turning as they go.
// Jets: racing out along the beams.
const WIND_VERTEX = /* glsl */ `
  attribute vec4 aSeed; // start radius share, angle, speed, height
  uniform float uTime;
  uniform float uScale;
  varying float vA;
  void main() {
    float life = fract(aSeed.x + uTime * 0.07 * aSeed.z);
    float r = 0.35 + life * 3.2;
    float ang = aSeed.y + uTime * 0.9 / r;
    vec3 p = vec3(cos(ang) * r, aSeed.w * (0.05 + r * 0.06), sin(ang) * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.0 + aSeed.z) * uScale / -mv.z;
    vA = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.5, 1.0, life));
  }
`;
const JET_VERTEX = /* glsl */ `
  attribute vec4 aSeed; // start share, cone radius share, speed, angle
  uniform float uTime;
  uniform float uScale;
  uniform float uLen;
  uniform float uHalf;
  varying float vA;
  void main() {
    float life = fract(aSeed.x + uTime * 0.35 * aSeed.z);
    float along = life * uLen;
    float side = aSeed.w > 3.14159 ? -1.0 : 1.0;
    float rr = aSeed.y * along * uHalf;
    vec3 p = vec3(cos(aSeed.w) * rr, side * (0.12 + along), sin(aSeed.w) * rr);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.2 + aSeed.z) * uScale / -mv.z;
    vA = (1.0 - life) * smoothstep(0.0, 0.05, life);
  }
`;
const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(uColor, vA * uAlpha * exp(-r2 * 2.5) * (1.0 - r2));
  }
`;

type Mat = THREE.ShaderMaterial;
type State = {
  root: THREE.Group; // placed on screen, shaken by the quake
  spin: THREE.Group; // the spin axis, leaning a little toward us
  mag: THREE.Group; // turns with the star; its y is the magnetic axis
  beams: Mat[];
  star: Mat;
  lines: Mat[];
  wind: Mat;
  disks: Mat[];
  jets: Mat;
  core: THREE.Sprite;
  halo: THREE.Sprite;
  ring: THREE.Sprite;
  quakeRing: THREE.Sprite;
  clouds: { sprite: THREE.Sprite; x: number; y: number; r: number; spin: number; tint: number }[];
  /** the spin angle where a beam points most our way (each half turn) */
  facing0: number;
  dark: boolean | null;
};

function canvasTexture(T: Space["THREE"], size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  // kept in normal memory: browsers hold on to the graphics copy of a painted canvas, and every play paints new ones
  paint(el.getContext("2d", { willReadFrequently: true })!);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

const glowTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

const ringTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.72, "rgba(255,255,255,0)");
    g.addColorStop(0.86, "rgba(255,255,255,0.9)");
    g.addColorStop(0.92, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });

/** A soft, lumpy cloud of gas, for the nebula. */
const cloudTexture = (T: Space["THREE"], rand: () => number) =>
  canvasTexture(T, 256, (ctx) => {
    for (let i = 0; i < 26; i++) {
      const a = rand() * TAU;
      const d = rand() ** 0.7 * 80;
      const x = 128 + Math.cos(a) * d;
      const y = 128 + Math.sin(a) * d;
      const r = 20 + rand() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.12 + rand() * 0.18})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
  });

/** Field line points: r = L sin²θ round the magnetic axis (y), at azimuth phi, from the star out and back. */
function fieldLine(T: Space["THREE"], L: number, phi: number) {
  const th0 = Math.asin(Math.min(1, Math.sqrt(STAR / L)));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const th = lerp(th0, Math.PI - th0, i / 40);
    const r = L * Math.sin(th) ** 2;
    pts.push(new T.Vector3(r * Math.sin(th) * Math.cos(phi), r * Math.cos(th), r * Math.sin(th) * Math.sin(phi)));
  }
  return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 64, 0.008 + L * 0.004, 5, false);
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const shader = (vertexShader: string, fragmentShader: string, extra: Record<string, { value: unknown }> = {}) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uColor: { value: new T.Color() }, uAlpha: { value: 0 }, uTime: { value: 0 }, ...extra },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });

  const root = new T.Group();
  const spin = new T.Group();
  const mag = new T.Group();
  spin.rotation.set(0.28, 0, -0.32); // the spin axis leans toward us and to the side
  root.add(spin);
  const magHolder = new T.Group(); // turns round the spin axis; inside it, mag is tipped off-axis
  magHolder.add(mag);
  mag.rotation.z = MAG_TILT;
  spin.add(magHolder);

  // the beams: three nested cones each way, from soft and wide to a hot thin core
  const beams: Mat[] = [];
  for (const dir of [1, -1]) {
    for (const [radius, power, seed] of [
      [0.95, 1.2, 1],
      [0.5, 2, 4],
      [0.2, 3, 9],
    ]) {
      const geo = new T.ConeGeometry(radius, BEAM, 32, 1, true).rotateX(Math.PI).translate(0, BEAM / 2, 0);
      if (dir < 0) geo.rotateZ(Math.PI);
      const m = shader(BEAM_VERTEX, BEAM_FRAGMENT, {
        uLen: { value: BEAM },
        uPower: { value: power },
        uSeed: { value: seed + (dir < 0 ? 20 : 0) },
      });
      // the cone's own y runs 0..BEAM from the pole; flipped cones measure from the other pole
      if (dir < 0) m.uniforms.uLen.value = -BEAM;
      beams.push(m);
      const mesh = new T.Mesh(geo, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      mag.add(mesh);
    }
  }

  const star = shader(STAR_VERTEX, STAR_FRAGMENT, { uHot: { value: 0 } });
  star.transparent = true;
  const starMesh = new T.Mesh(new T.SphereGeometry(STAR, 32, 24), star);
  starMesh.renderOrder = 5;
  mag.add(starMesh);

  // magnetic field loops in six planes round the magnetic axis
  const lines: Mat[] = [];
  for (const L of [0.55, 1, 1.7]) {
    for (let k = 0; k < 6; k++) {
      const m = shader(LINE_VERTEX, LINE_FRAGMENT, { uSeed: { value: rand() }, uFlare: { value: 0 } });
      lines.push(m);
      const mesh = new T.Mesh(fieldLine(T, L, (k / 6) * TAU + L), m);
      mesh.renderOrder = 2;
      mag.add(mesh);
    }
  }

  // the wind disk: a few thin layers so it has some depth
  const disks: Mat[] = [];
  for (const [y, seed] of [
    [0, 0],
    [0.025, 3],
    [-0.025, 6],
  ]) {
    const m = shader(DISK_VERTEX, DISK_FRAGMENT, {
      uEdge: { value: new T.Color() },
      uFlare: { value: 0 },
      uSeed: { value: seed },
    });
    disks.push(m);
    const mesh = new T.Mesh(new T.RingGeometry(0.12, 3.3, 128, 1).rotateX(-Math.PI / 2).translate(0, y, 0), m);
    mesh.renderOrder = 1;
    spin.add(mesh);
  }

  const points = (count: number, vertex: string, seed: () => [number, number, number, number], extra = {}) => {
    const geo = new T.BufferGeometry();
    const arr = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) arr.set(seed(), i * 4);
    geo.setAttribute("aSeed", new T.BufferAttribute(arr, 4));
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(count * 3), 3));
    const m = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: POINT_FRAGMENT,
      uniforms: {
        uColor: { value: new T.Color() },
        uAlpha: { value: 0 },
        uTime: { value: 0 },
        uScale: { value: 1 },
        ...extra,
      },
      transparent: true,
      depthWrite: false,
    });
    const p = new T.Points(geo, m);
    p.frustumCulled = false;
    p.renderOrder = 1;
    return { m, p };
  };
  const wind = points(3500, WIND_VERTEX, () => [rand(), rand() * TAU, 0.6 + rand() * 0.8, rand() * 2 - 1]);
  spin.add(wind.p);
  const jets = points(1600, JET_VERTEX, () => [rand(), rand() ** 0.6, 0.6 + rand() * 0.9, rand() * TAU], {
    uLen: { value: BEAM * 0.85 },
    uHalf: { value: 0.11 },
  });
  mag.add(jets.p);

  const glow = glowTexture(T);
  const sprite = (map: THREE.Texture, order: number) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.frustumCulled = false;
    s.renderOrder = order;
    return s;
  };
  const core = sprite(glow, 6);
  const halo = sprite(glow, 0);
  const ringTex = ringTexture(T);
  const ring = sprite(ringTex, 4);
  const quakeRing = sprite(ringTex, 4);
  root.add(core, halo, ring, quakeRing);

  const clouds = Array.from({ length: 7 }, (_, i) => {
    const s = sprite(cloudTexture(T, rand), -1);
    root.add(s);
    return {
      sprite: s,
      x: (rand() - 0.5) * 5,
      y: (rand() - 0.5) * 3.2,
      r: 2.4 + rand() * 2.6,
      spin: (rand() - 0.5) * 0.15,
      tint: i % 3,
    };
  });

  scene.add(root);

  // find the spin angle where a beam points most our way
  root.updateMatrixWorld(true);
  const axis = new T.Vector3();
  const q = new T.Quaternion();
  let best = -1;
  let facing0 = 0;
  for (let i = 0; i < 360; i++) {
    const s = (i / 360) * TAU;
    magHolder.rotation.y = s;
    magHolder.updateMatrixWorld(true);
    axis.set(0, 1, 0).applyQuaternion(mag.getWorldQuaternion(q));
    if (Math.abs(axis.z) > best) {
      best = Math.abs(axis.z);
      facing0 = s;
    }
  }

  return {
    root,
    spin,
    mag,
    beams,
    star,
    lines,
    wind: wind.m,
    disks,
    jets: jets.m,
    core,
    halo,
    ring,
    quakeRing,
    clouds,
    facing0,
    dark: null,
  };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const blending = dark ? T.AdditiveBlending : T.NormalBlending;
  const all: THREE.Material[] = [
    ...s.beams,
    ...s.lines,
    s.wind,
    ...s.disks,
    s.jets,
    s.core.material,
    s.halo.material,
    s.ring.material,
    s.quakeRing.material,
    ...s.clouds.map((c) => c.sprite.material),
  ];
  for (const m of all) {
    m.blending = blending;
    m.needsUpdate = true;
  }
  for (const m of s.beams) m.uniforms.uColor.value.set(ink.beam);
  for (const m of s.lines) m.uniforms.uColor.value.set(ink.field);
  s.star.uniforms.uColor.value.set(ink.core);
  s.wind.uniforms.uColor.value.set(ink.wind);
  for (const m of s.disks) {
    m.uniforms.uColor.value.set(ink.disk);
    m.uniforms.uEdge.value.set(ink.wind);
  }
  s.jets.uniforms.uColor.value.set(ink.jet);
  s.core.material.color.set(dark ? "#ffffff" : ink.core);
  s.halo.material.color.set(ink.core);
  s.ring.material.color.set(ink.field);
  s.quakeRing.material.color.set(dark ? "#e6f0ff" : ink.beam);
  for (const c of s.clouds) c.sprite.material.color.set(ink.neb[c.tint]);
}

/** How far the star has turned by progress t: spins up at the start, down at the end, faster after the quake. */
function turnAt(t: number) {
  const up = Math.min(t, 0.15);
  const mid = Math.max(0, Math.min(t, 0.85) - 0.15);
  const down = Math.max(0, t - 0.85);
  const base = (up * up) / 0.3 + mid + down - (down * down) / 0.3;
  const glitch = Math.max(0, Math.min(t, 0.85) - QUAKE) * 0.35; // a third faster after the quake
  return (base + glitch) * (MS / 1000) * SPIN;
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS, 4.5); // a slow fade in (4.5 s)

  const dist = camera.position.length();
  const perPx = (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h;
  const unit = Math.min(w, h) * SIZE * perPx;

  // the starquake: a sharp hit, then a ringing shudder
  const qk = phase(t, QUAKE, QUAKE + 0.1);
  const quake = qk > 0 && qk < 1 ? Math.exp(-qk * 5) : 0;
  const shake = quake * unit * 0.06;
  s.root.position.set(
    (0.7 - 0.5) * w * perPx + shake * Math.sin(sec * 73),
    (0.5 - 0.36) * h * perPx + shake * Math.cos(sec * 59),
    0,
  );
  s.root.scale.setScalar(unit);

  const turn = turnAt(t);
  s.mag.parent!.rotation.y = turn;
  // half turns since a beam last pointed our way: 0 = right now
  const since = (((turn - s.facing0) % Math.PI) + Math.PI) % Math.PI;
  const toward = Math.min(since, Math.PI - since);
  const flare = Math.exp(-toward * toward * 9); // brightest as a beam swings past us

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = dpr * dist * (Math.min(w, h) / 800);

  for (const m of s.beams) {
    m.uniforms.uTime.value = sec;
    m.uniforms.uAlpha.value = a * (dark ? 0.9 : 0.75) * (0.75 + 0.5 * flare + 1.2 * quake);
  }
  s.star.uniforms.uTime.value = sec;
  s.star.uniforms.uAlpha.value = a;
  s.star.uniforms.uHot.value = Math.min(1, flare + quake);
  for (const m of s.lines) {
    m.uniforms.uTime.value = sec * (1 + quake * 2);
    m.uniforms.uAlpha.value = a * (dark ? 0.8 : 0.7);
    m.uniforms.uFlare.value = 0.6 * flare + 1.5 * quake;
  }
  s.wind.uniforms.uTime.value = sec;
  s.wind.uniforms.uScale.value = scale * 0.9;
  s.wind.uniforms.uAlpha.value = a * (dark ? 0.55 : 0.5) * (1 + 0.6 * quake);
  for (const m of s.disks) {
    m.uniforms.uTime.value = sec;
    m.uniforms.uAlpha.value = a * (dark ? 0.75 : 0.7);
    m.uniforms.uFlare.value = 0.35 * flare + 1.2 * quake;
  }
  s.jets.uniforms.uTime.value = sec;
  s.jets.uniforms.uScale.value = scale;
  s.jets.uniforms.uAlpha.value = a * (dark ? 0.8 : 0.65);

  // the star's glare, pulsing as the beams pass; a wide halo
  s.core.scale.setScalar(lerp(0.7, 1.5, flare) + quake * 2.5);
  s.core.material.opacity = a * (0.8 + 0.2 * flare);
  s.halo.scale.setScalar(4.5 + quake * 2);
  s.halo.material.opacity = a * (dark ? 0.22 : 0.14) * (0.8 + 0.6 * flare + quake);

  // a shock ring rolls out each time a beam passes us
  const age = since / Math.PI;
  s.ring.scale.setScalar(lerp(0.4, 5, age ** 0.7));
  s.ring.material.opacity = a * (dark ? 0.35 : 0.3) * (1 - age) ** 2;
  // the quake's big shockwave
  s.quakeRing.visible = qk > 0 && qk < 1;
  s.quakeRing.scale.setScalar(lerp(0.5, 16, qk ** 0.6));
  s.quakeRing.material.opacity = a * (dark ? 0.7 : 0.55) * (1 - qk) ** 1.5;

  // the nebula churns slowly and lights up with each flare
  for (const c of s.clouds) {
    c.sprite.position.set(c.x, c.y, -0.5);
    c.sprite.scale.setScalar(c.r * (1 + 0.04 * Math.sin(sec * 0.7 + c.x)));
    c.sprite.material.rotation = sec * c.spin;
    c.sprite.material.opacity = a * (dark ? 0.5 : 0.35) * (0.75 + 0.35 * flare + 0.8 * quake);
  }
}

export const pulsar = cosmicEvent<State>({
  id: "pulsar",
  name: "Pulsar",
  about: "A spinning dead star sweeps two violent beams round like a lighthouse, until a starquake hits.",
  ms: MS,
  moments: [{ id: "starquake", about: "A starquake hits the pulsar and it spins faster", at: QUAKE }],
  setup,
  frame,
});
