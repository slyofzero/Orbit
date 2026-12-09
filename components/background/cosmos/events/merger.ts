// Two dead stars merge (three.js), in the same shader style as the black hole and the pulsar.
// A pair of white-hot neutron stars circle each other faster and closer. They tear gas off each other into a
// streaky, swirling disk with two spiral arms, and send out ripples in space (gravitational waves): a two-armed
// spiral of light rolling out across the orbit and the stars around them wobbling as each ripple passes. At the
// end they stretch and touch: a white flash, a shake, two jets punching out along the spin axis, a shockwave,
// and an orange fireball (a kilonova) that cools to red. Then the blast blows out a butterfly-shaped nebula
// along the jets' axis, like Hubble's photo of NGC 6302: blue-white gas inside, cream and tan through the
// middle, torn red and pink filaments at the edges, and a dark lane of dust pinched across the waist, with the
// tiny remnant shining in the middle. The last ripple rolls out after the merge.
import type * as THREE from "three";
import { easeOut, fade, lerp, phase } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { glintTexture, glowTexture, pixelScale, ringTexture } from "@/components/background/cosmos/textures";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 24000;
const MERGE = 0.4; // when they touch
const TURNS = 64; // radians turned on the way in
const RING = 0.4 / (MS / 1000); // how fast the last ripple dies away, in t
const SIZE = 0.13; // one unit, as a share of the shorter side of the screen
const SEP = 1; // how far apart they start, in units
const STAR = 0.07; // each star's radius, in units
const REACH = 3.4; // how far each wing of the nebula reaches, in units
const TAU = Math.PI * 2;

const INK = {
  dark: {
    star: "#bcd6ff",
    disk: "#cfe4ff",
    diskEdge: "#9a6cff",
    wave: "#8fb8ff",
    sky: "#e8efff",
    jet: "#e6f0ff",
    blue: "#4aa8ff",
    white: "#eaf5ff",
    tan: "#e9b483",
    red: "#ff4b5c",
    pink: "#ff6ad0",
    dust: "#000000",
    nova: "#ff8a3d",
  },
  light: {
    star: "#2a4fc0",
    disk: "#2a5fd0",
    diskEdge: "#6a35b8",
    wave: "#3a5fc8",
    sky: "#2c3d9e",
    jet: "#2f56c8",
    blue: "#1f5fd0",
    white: "#1d2c86",
    tan: "#a5642e",
    red: "#b3263f",
    pink: "#a82f8a",
    dust: "#2a1a12",
    nova: "#c2541a",
  },
};

// The pair's orbit, in GLSL, so the ripples far away can show what the pair was doing when they left.
const ORBIT = /* glsl */ `
  uniform float uT;
  uniform float uMerge;
  uniform float uTurns;
  uniform float uRing;
  float sepAt(float tt) { return pow(1.0 - clamp(tt / uMerge, 0.0, 1.0), 0.25); }
  float angAt(float tt) { return uTurns * (1.0 - pow(1.0 - clamp(tt / uMerge, 0.0, 1.0), 0.625)); }
  // strength (0..1) of the waves that left at time tt: stronger as they close in, ringing down after the merge
  float strengthAt(float tt) {
    if (tt < 0.0) return 0.0;
    if (tt <= uMerge) return 0.04 + 0.96 * pow(0.12 / max(0.12, sepAt(tt)), 2.0);
    return exp(-(tt - uMerge) / uRing);
  }
`;

// The ripples: a two-armed spiral of light across the orbit plane, rolling outward.
const PLANE_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const WAVE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uSpeed;
  varying vec2 vP;
  ${ORBIT}
  ${NOISE3}
  void main() {
    float r = length(vP);
    float back = uT - r / uSpeed;
    float str = strengthAt(back);
    if (str <= 0.001) discard;
    float ph = 2.0 * (atan(vP.y, vP.x) - angAt(back));
    float wash = 0.5 + 0.5 * cos(ph);
    float arm = pow(wash, 10.0);
    float fall = smoothstep(0.2, 0.7, r) / (0.5 + r * 0.45);
    float shimmer = 0.6 + 0.7 * fbm(vec3(vP * 1.3, uSec * 0.3));
    float b = str * fall * (arm + wash * 0.18) * shimmer;
    vec3 c = mix(uColor, vec3(1.0), clamp(str * arm * 0.6, 0.0, 1.0));
    float a = clamp(b * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// The gas torn off the pair: long streaks going round (inner faster), white-hot inside through blue to violet,
// two spiral arms turning with the pair, the side coming toward us brighter.
const DISK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uEdge;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uAng;
  uniform float uArms;
  uniform float uHot;
  uniform float uSeed;
  varying vec2 vP;
  ${NOISE3}
  void main() {
    float r = length(vP);
    float edge = smoothstep(0.04, 0.16, r) * (1.0 - smoothstep(0.7, 2.0, r));
    if (edge <= 0.0) discard;
    float phi = atan(vP.y, vP.x);
    float spin = phi - uSec * 1.4 * pow(r, -1.5);
    vec3 sp = vec3(cos(spin) * 1.6, sin(spin) * 1.6, r * 3.0 - uSec * 0.4 + uSeed);
    float dens = smoothstep(0.2, 0.75, fbm(sp) * 0.75 + fbm(sp * vec3(2.0, 2.0, 3.5) + 7.0) * 0.4);
    float arms = pow(0.5 + 0.5 * cos(2.0 * (phi - uAng) + log(r) * 5.0), 3.0);
    float heat = pow(0.25 / max(r, 0.1), 0.9);
    float dop = 0.65 + 0.55 * (0.5 + 0.5 * sin(phi + 0.6));
    float flick = 0.85 + 0.3 * noise(vec3(uSec * 4.0, r * 3.0, uSeed));
    float b = (heat * 1.3 + 0.2) * (0.2 + dens) * mix(1.0, 0.3 + 1.4 * arms, uArms) * dop * flick * (1.0 + uHot);
    vec3 c = mix(uEdge, uColor, smoothstep(0.2, 1.0, heat));
    c = mix(c, vec3(1.0), smoothstep(0.9, 1.6, b) * 0.8);
    float a = clamp(b * edge * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// A neutron star: white-hot, its surface boiling. Also the kilonova's fireball, cooling from white to red.
const SPHERE_VERTEX = /* glsl */ `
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
  uniform float uSec;
  uniform float uHot;
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  ${NOISE3}
  void main() {
    float boil = noise(normalize(vP) * 6.0 + vec3(0.0, uSec * 2.0, 0.0));
    float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    vec3 c = mix(uColor, vec3(1.0), 0.55 + 0.45 * uHot) * (0.75 + 0.35 * boil) + uColor * rim * 0.8;
    gl_FragColor = vec4(c * uAlpha, uAlpha);
  }
`;
const NOVA_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uHeat;
  varying vec3 vP;
  varying vec3 vN;
  varying vec3 vV;
  ${NOISE3}
  void main() {
    float face = abs(dot(normalize(vN), normalize(vV)));
    vec3 p = normalize(vP);
    float n = fbm(p * 3.0 + vec3(0.0, 0.0, uSec * 0.6));
    float cells = fbm(p * 7.0 - vec3(uSec * 0.4, 0.0, 0.0));
    float b = (0.45 + 0.9 * n * (0.6 + 0.6 * cells)) * smoothstep(0.0, 0.6, face);
    float x = uHeat * (0.6 + 0.6 * n);
    vec3 c = mix(uColor * 0.55, uColor, smoothstep(0.0, 0.45, x));
    c = mix(c, vec3(1.0, 0.9, 0.6), smoothstep(0.45, 0.8, x));
    c = mix(c, vec3(1.0), smoothstep(0.8, 1.1, x));
    float a = clamp(b * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// A jet: an open cone along the spin axis, brightest where the surface faces us, with knots streaming out.
const JET_VERTEX = /* glsl */ `
  uniform float uLen;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = vec3(position.x, abs(position.y) / uLen, position.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const JET_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uSec;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  ${NOISE3}
  void main() {
    float face = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
    float y = vP.y;
    float fall = smoothstep(0.0, 0.03, y) * pow(1.0 - y, 1.3) / (0.35 + y * 2.0);
    float ang = atan(vP.z, vP.x);
    float knots = 0.4 + 1.2 * noise(vec3(cos(ang) * 2.0, sin(ang) * 2.0, y * 14.0 - uSec * 9.0));
    float a = clamp(face * fall * knots * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.4) * a, a);
  }
`;

// The butterfly nebula, on a flat sheet facing us. Two wings of gas fan out along the axis, bent into a
// slight S, one wider than the other, with ragged ends. Inside: clumps and radial filaments streaming outward.
// The sheet is a 2 × 2 square stretched to uHalf each way, only as big as the wings so far, so it costs
// little while they are small.
const NEBULA_VERTEX = /* glsl */ `
  uniform float uHalf;
  varying vec2 vP;
  void main() {
    vP = position.xy * uHalf;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0);
  }
`;
const NEBULA_FRAGMENT = /* glsl */ `
  uniform vec3 uBlue;
  uniform vec3 uWhite;
  uniform vec3 uTan;
  uniform vec3 uRed;
  uniform vec3 uPink;
  uniform vec3 uDust;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uGrow;
  uniform float uReach;
  uniform float uAxis;
  uniform float uHeat;
  varying vec2 vP;
  ${NOISE3}
  void main() {
    vec2 ax = vec2(cos(uAxis), sin(uAxis));
    vec2 q = vec2(dot(vP, ax), dot(vP, vec2(-ax.y, ax.x))); // x along the axis, y across it
    float R = uReach * uGrow;
    // the gas billows: warp the sheet by slow noise
    vec3 wp = vec3(q * 0.8, uSec * 0.035);
    q += (vec2(fbm(wp), fbm(wp + vec3(7.3, 2.1, 0.0))) - 0.5) * 0.9 * uGrow;
    float r = length(q);
    float side = q.x >= 0.0 ? 1.0 : -1.0;
    // angle from the axis on this wing, twisted with distance so the wings bend into an S
    float th = atan(q.y, abs(q.x)) + side * 0.3 * r / uReach;
    float open = mix(0.6, 0.78, side * 0.5 + 0.5) + 0.36 * (noise(vec3(r * 1.4, side * 4.0, uSec * 0.03)) - 0.5);
    float reach = R * (0.72 + 0.3 * cos(th * 1.7) + 0.4 * (noise(vec3(th * 3.0, side * 2.0, 0.5)) - 0.5));
    reach *= side > 0.0 ? 1.0 : 0.92;
    float cone = 1.0 - smoothstep(open - 0.22, open + 0.05, abs(th));
    float cap = 1.0 - smoothstep(reach * 0.65, reach * 1.02, r);
    float shape = cone * cap;
    // outside the wings and away from the waist there is nothing to draw: skip the costly part
    if (shape < 0.002 && r > 1.5) discard;
    // filaments streaming outward, and clumps
    vec3 sp = vec3(th * 7.0 + side * 11.0, log(r + 0.05) * 2.6 - uSec * 0.05, side);
    float n = fbm(sp);
    float fil = pow(1.0 - abs(2.0 * fbm(sp * vec3(2.3, 1.4, 1.0) + 3.0) - 1.0), 4.0);
    float clump = fbm(vec3(q * 2.4, 2.0 + uSec * 0.02));
    // how near the wing's edge or its end
    float rim = max(smoothstep(open - 0.4, open, abs(th)), smoothstep(reach * 0.4, reach * 0.95, r));
    float dens = shape * (0.3 + 0.8 * clump + 0.9 * fil * (0.4 + rim)) * (0.55 + 0.6 * n);
    // blue-white inside, cream and tan through the middle, red and pink at the torn edges
    vec3 c = mix(uBlue, uWhite, smoothstep(0.5, 0.85, clump) * (1.0 - rim));
    c = mix(c, uTan, smoothstep(0.3, 0.8, rim + (n - 0.5) * 0.6));
    c = mix(c, uRed, smoothstep(0.7, 1.05, rim + fil * 0.3));
    c = mix(c, uPink, clamp(fil * (1.0 - abs(rim - 0.6) * 2.5), 0.0, 1.0) * 0.6);
    // a hot glow at the waist, crossed by a dark lane of dust
    float waist = exp(-r / 0.3) * (0.5 + 0.5 * uGrow);
    float dust = exp(-q.x * q.x / 0.0049) * exp(-q.y * q.y / 0.49) * smoothstep(0.1, 0.4, uGrow);
    float b = (dens * 0.8 + waist) * (1.0 - 0.7 * dust);
    c = mix(c, uWhite, clamp(waist * 0.8 + uHeat * 0.5, 0.0, 1.0));
    c = mix(c, uWhite, smoothstep(1.1, 1.8, b) * 0.6);
    c = mix(c, uDust, dust * 0.85);
    float a = clamp(b * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// The stars round them, wobbling as each ripple passes.
const SKY_VERTEX = /* glsl */ `
  attribute vec4 aStar; // x, y (shares of the screen), size, phase
  uniform vec2 uView; // half the screen, in world units
  uniform vec2 uC; // the pair, in world units
  uniform float uUnit;
  uniform float uSpeed;
  uniform float uSec;
  uniform float uDpr;
  varying float vA;
  ${ORBIT}
  void main() {
    vec2 p = (aStar.xy * 2.0 - 1.0) * uView * vec2(1.0, -1.0);
    vec2 dd = (p - uC) / uUnit;
    float d = max(length(dd), 0.001);
    float back = uT - d / uSpeed;
    float push = strengthAt(back) * 0.12 * sqrt(min(1.0, 1.0 / d)) * cos(2.0 * atan(dd.y, dd.x) - 2.0 * angAt(back));
    p += dd / d * push * uUnit;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
    gl_PointSize = aStar.z * 3.0 * uDpr;
    vA = 0.55 + 0.35 * sin(uSec * 1.7 + aStar.w);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float a = clamp(vA * uAlpha * exp(-r2 * 2.5) * (1.0 - r2), 0.0, 1.0);
    gl_FragColor = vec4(uColor * a, a);
  }
`;

type Mat = THREE.ShaderMaterial;
type State = {
  root: THREE.Group; // placed on screen, shaken by the merge
  plane: THREE.Group; // the orbit plane, tilted; its y is the spin axis
  pair: THREE.Group; // turns with the pair
  stars: THREE.Group[]; // each star and its glow
  starMat: Mat;
  starGlows: THREE.Sprite[];
  disks: Mat[];
  wave: Mat;
  jets: THREE.Mesh[];
  jetMat: Mat;
  nova: THREE.Mesh;
  novaMat: Mat;
  nebula: Mat;
  sky: Mat;
  core: THREE.Sprite;
  halo: THREE.Sprite;
  glint: THREE.Sprite;
  shock: THREE.Sprite;
  dark: boolean | null;
};

/** How far apart (0..1 of the start) and how far round they are at progress t. */
function orbit(t: number) {
  const left = 1 - Math.min(t / MERGE, 1);
  return { sep: left ** 0.25, angle: TURNS * (1 - left ** 0.625) };
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const orbitUniforms = () => ({
    uT: { value: 0 },
    uMerge: { value: MERGE },
    uTurns: { value: TURNS },
    uRing: { value: RING },
  });
  const shader = (vertexShader: string, fragmentShader: string, extra: Record<string, { value: unknown }> = {}) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uColor: { value: new T.Color() }, uAlpha: { value: 0 }, uSec: { value: 0 }, ...extra },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
    });
  const mesh = (geo: THREE.BufferGeometry, m: Mat, order: number) => {
    const o = new T.Mesh(geo, m);
    o.frustumCulled = false;
    o.renderOrder = order;
    return o;
  };
  const col = () => ({ value: new T.Color() });

  const root = new T.Group();
  const plane = new T.Group();
  plane.rotation.set(1.05, 0, -0.95); // the orbit seen at about 60°, its axis leaning up to the right
  root.add(plane);
  const pair = new T.Group();
  plane.add(pair);

  const sky = shader(SKY_VERTEX, SKY_FRAGMENT, {
    ...orbitUniforms(),
    uView: { value: new T.Vector2() },
    uC: { value: new T.Vector2() },
    uUnit: { value: 1 },
    uSpeed: { value: 1 },
    uDpr: { value: 1 },
  });
  const skyGeo = new T.BufferGeometry();
  const skyCount = 260;
  const seeds = new Float32Array(skyCount * 4);
  for (let i = 0; i < skyCount; i++) seeds.set([rand(), rand(), 0.5 + rand() * 1.3, rand() * 10], i * 4);
  skyGeo.setAttribute("aStar", new T.BufferAttribute(seeds, 4));
  skyGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(skyCount * 3), 3));
  const skyPoints = new T.Points(skyGeo, sky);
  skyPoints.frustumCulled = false;
  skyPoints.renderOrder = 0;
  scene.add(skyPoints);

  const wave = shader(PLANE_VERTEX, WAVE_FRAGMENT, { ...orbitUniforms(), uSpeed: { value: 1 } });
  plane.add(mesh(new T.RingGeometry(0.15, 18, 256, 1).rotateX(-Math.PI / 2), wave, 1));

  const nebula = shader(NEBULA_VERTEX, NEBULA_FRAGMENT, {
    uBlue: col(),
    uWhite: col(),
    uTan: col(),
    uRed: col(),
    uPink: col(),
    uDust: col(),
    uGrow: { value: 0 },
    uReach: { value: REACH },
    uAxis: { value: 0 },
    uHeat: { value: 0 },
    uHalf: { value: 1 },
  });
  root.add(mesh(new T.PlaneGeometry(2, 2), nebula, 2));

  const disks: Mat[] = [];
  for (const [y, seed] of [
    [0, 0],
    [0.02, 3],
    [-0.02, 6],
  ]) {
    const m = shader(PLANE_VERTEX, DISK_FRAGMENT, {
      uEdge: col(),
      uAng: { value: 0 },
      uArms: { value: 1 },
      uHot: { value: 0 },
      uSeed: { value: seed },
    });
    disks.push(m);
    plane.add(mesh(new T.RingGeometry(0.03, 2.1, 128, 1).rotateX(-Math.PI / 2).translate(0, y, 0), m, 3));
  }

  const glow = glowTexture(T);
  const sprite = (map: THREE.Texture, order: number) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.frustumCulled = false;
    s.renderOrder = order;
    return s;
  };

  const starMat = shader(SPHERE_VERTEX, STAR_FRAGMENT, { uHot: { value: 0 } });
  const starGlows: THREE.Sprite[] = [];
  const stars = [0, 1].map(() => {
    const g = new T.Group();
    g.add(mesh(new T.SphereGeometry(STAR, 24, 16), starMat, 5));
    const s = sprite(glow, 6);
    starGlows.push(s);
    g.add(s);
    pair.add(g);
    return g;
  });

  const jetMat = shader(JET_VERTEX, JET_FRAGMENT, { uLen: { value: 7 } });
  const jets = [1, -1].map((dir) => {
    const geo = new T.ConeGeometry(0.35, 7, 32, 1, true).rotateX(Math.PI).translate(0, 3.5, 0);
    if (dir < 0) geo.rotateZ(Math.PI);
    const o = mesh(geo, jetMat, 4);
    plane.add(o);
    return o;
  });

  const novaMat = shader(SPHERE_VERTEX, NOVA_FRAGMENT, { uHeat: { value: 1 } });
  novaMat.side = T.FrontSide;
  starMat.side = T.FrontSide;
  const nova = mesh(new T.SphereGeometry(1, 48, 32), novaMat, 4);
  root.add(nova);

  const core = sprite(glow, 7);
  const halo = sprite(glow, 1);
  const glint = sprite(glintTexture(T), 8);
  const shock = sprite(ringTexture(T), 6);
  root.add(core, halo, glint, shock);
  scene.add(root);

  // the spin axis as seen on screen: the nebula's wings open along it
  root.updateMatrixWorld(true);
  const axis = new T.Vector3(0, 1, 0).applyQuaternion(plane.getWorldQuaternion(new T.Quaternion()));
  nebula.uniforms.uAxis.value = Math.atan2(axis.y, axis.x);

  return {
    root,
    plane,
    pair,
    stars,
    starMat,
    starGlows,
    disks,
    wave,
    jets,
    jetMat,
    nova,
    novaMat,
    nebula,
    sky,
    core,
    halo,
    glint,
    shock,
    dark: null,
  };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const blending = dark ? T.AdditiveBlending : T.NormalBlending;
  const sprites = [...s.starGlows, s.core, s.halo, s.glint, s.shock];
  for (const m of [
    s.starMat,
    ...s.disks,
    s.wave,
    s.jetMat,
    s.novaMat,
    s.nebula,
    s.sky,
    ...sprites.map((x) => x.material),
  ]) {
    m.blending = blending;
    m.needsUpdate = true;
  }
  s.starMat.uniforms.uColor.value.set(ink.star);
  for (const m of s.disks) {
    m.uniforms.uColor.value.set(ink.disk);
    m.uniforms.uEdge.value.set(ink.diskEdge);
  }
  s.wave.uniforms.uColor.value.set(ink.wave);
  s.sky.uniforms.uColor.value.set(ink.sky);
  s.jetMat.uniforms.uColor.value.set(ink.jet);
  s.novaMat.uniforms.uColor.value.set(ink.nova);
  const n = s.nebula.uniforms;
  n.uBlue.value.set(ink.blue);
  n.uWhite.value.set(ink.white);
  n.uTan.value.set(ink.tan);
  n.uRed.value.set(ink.red);
  n.uPink.value.set(ink.pink);
  n.uDust.value.set(ink.dust);
  for (const g of s.starGlows) g.material.color.set(ink.star);
  s.core.material.color.set(dark ? "#ffffff" : ink.white);
  s.halo.material.color.set(ink.star);
  s.glint.material.color.set(dark ? "#ffffff" : ink.white);
  s.shock.material.color.set(dark ? "#e6f0ff" : ink.wave);
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS);
  const { perPx } = pixelScale(camera, h);
  const unit = Math.min(w, h) * SIZE * perPx;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const secs = MS / 1000;
  const after = Math.max(0, t - MERGE) * secs; // seconds since the merge

  // a hard shake for a second after the merge
  const shake = t >= MERGE ? Math.exp(-after * 4) * unit * 0.05 : 0;
  const cx = (0.6 - 0.5) * w * perPx;
  const cy = (0.5 - 0.45) * h * perPx;
  s.root.position.set(cx + shake * Math.sin(sec * 71), cy + shake * Math.cos(sec * 57), 0);
  s.root.scale.setScalar(unit);

  // ripples cross the screen in about 2.4 s
  const speed = Math.hypot(w, h) / (Math.min(w, h) * SIZE) / (2.4 / secs);
  const now = orbit(t);
  const close = Math.max(0, (0.4 - now.sep) / 0.4); // 0 far apart .. 1 touching
  const before = t < MERGE;

  s.sky.uniforms.uT.value = t;
  s.sky.uniforms.uSec.value = sec;
  s.sky.uniforms.uView.value.set((w / 2) * perPx, (h / 2) * perPx);
  s.sky.uniforms.uC.value.set(cx, cy);
  s.sky.uniforms.uUnit.value = unit;
  s.sky.uniforms.uSpeed.value = speed;
  s.sky.uniforms.uDpr.value = dpr;
  s.sky.uniforms.uAlpha.value = a * (dark ? 0.8 : 0.55);

  s.wave.uniforms.uT.value = t;
  s.wave.uniforms.uSec.value = sec;
  s.wave.uniforms.uSpeed.value = speed;
  s.wave.uniforms.uAlpha.value = a * (dark ? 0.5 : 0.4);

  // the pair, stretching toward each other as they touch
  s.pair.rotation.y = -now.angle;
  s.pair.visible = before;
  s.stars.forEach((g, i) => {
    g.position.set((i ? -1 : 1) * now.sep * SEP * 0.5, 0, 0);
    const body = g.children[0];
    body.scale.set(1 + 0.9 * close ** 2, 1 - 0.2 * close, 1 - 0.2 * close);
  });
  s.starMat.uniforms.uSec.value = sec;
  s.starMat.uniforms.uHot.value = close;
  s.starMat.uniforms.uAlpha.value = a;
  for (const g of s.starGlows) {
    g.scale.setScalar(0.5 + 0.5 * close);
    g.material.opacity = a * (dark ? 0.9 : 0.7);
  }

  // the torn-off gas: thin at first, thick and hot as they close, a hot torus after the merge, then fading
  const feed = before ? 0.08 + 0.92 * close ** 1.5 : Math.max(0.25 * (1 - phase(t, 0.6, 0.9)), 1 - after / 3);
  for (const m of s.disks) {
    m.uniforms.uSec.value = sec;
    m.uniforms.uAng.value = now.angle;
    m.uniforms.uArms.value = 1 - phase(t, MERGE, MERGE + 0.06);
    m.uniforms.uHot.value = before ? close * 0.6 : Math.exp(-after * 0.8);
    m.uniforms.uAlpha.value = a * feed * (dark ? 0.75 : 0.65);
  }

  // the glare in the middle: a halo that grows as they close, a white flash at the merge, then the remnant
  const flash = before ? 0 : Math.exp(-after / 0.5);
  s.halo.scale.setScalar(2.5 + 2 * close + 6 * flash);
  s.halo.material.opacity = a * (dark ? 0.25 : 0.16) * (0.4 + 0.6 * close + 2 * flash);
  s.core.scale.setScalar(before ? 0.3 + 0.5 * close : 0.5 + 4 * flash + 0.06 * Math.sin(sec * 5));
  s.core.material.opacity = a * (before ? 0.6 * close : Math.min(1, 0.85 + flash));
  s.glint.visible = !before;
  s.glint.scale.setScalar(1.2 + 7 * flash);
  s.glint.material.rotation = 0.3 + after * 0.05;
  s.glint.material.opacity = a * (0.35 + 0.65 * flash);

  // two jets punch out along the spin axis
  const jet = phase(t, MERGE, MERGE + 0.006) * (1 - phase(t, MERGE + 0.02, MERGE + 0.1));
  const reach = lerp(0.15, 1, easeOut(phase(t, MERGE, MERGE + 0.04)));
  for (const j of s.jets) j.scale.set(1, reach, 1);
  s.jetMat.uniforms.uSec.value = sec;
  s.jetMat.uniforms.uAlpha.value = a * jet * (dark ? 1 : 0.8);

  // the shockwave
  const sp = phase(t, MERGE, MERGE + 0.18);
  s.shock.visible = sp > 0 && sp < 1;
  s.shock.scale.setScalar(lerp(0.3, 14, sp ** 0.6));
  s.shock.material.opacity = a * (dark ? 0.75 : 0.55) * (1 - sp) ** 1.5;

  // the kilonova: an orange fireball that swells and cools to red
  const kp = phase(t, MERGE, MERGE + 0.25);
  // drawn (tiny and clear) from the start, so its shader is ready before the merge instead of compiling at it
  s.nova.visible = t < MERGE + 0.32;
  s.nova.scale.setScalar(0.1 + 1.5 * easeOut(kp));
  s.novaMat.uniforms.uSec.value = sec;
  s.novaMat.uniforms.uHeat.value = 1 - kp;
  s.novaMat.uniforms.uAlpha.value =
    a * phase(t, MERGE, MERGE + 0.01) * (1 - phase(t, MERGE + 0.08, MERGE + 0.32)) * (dark ? 0.9 : 0.75);

  // the butterfly blows out along the jets' axis
  const n = s.nebula.uniforms;
  n.uSec.value = sec;
  const grow = 0.08 + 0.92 * easeOut(phase(t, MERGE + 0.01, 0.97));
  n.uGrow.value = grow;
  n.uHalf.value = Math.min(REACH * 1.3, REACH * grow * 1.3 + 1.6); // the wings, their billowing and the waist glow
  n.uHeat.value = 1 - phase(t, MERGE, MERGE + 0.25);
  n.uAlpha.value = a * phase(t, MERGE + 0.005, MERGE + 0.08) * (dark ? 0.85 : 0.7);
}

export const merger = cosmicEvent<State>({
  id: "merger",
  name: "Stars merge",
  about:
    "Two dead stars spiral together, rippling space, then merge in a blast that blows out a butterfly-shaped nebula.",
  ms: MS,
  moments: [
    { id: "merge", about: "Two dead stars merge in a flash", at: MERGE },
    { id: "nebula", about: "The blast blows out a butterfly-shaped nebula", at: MERGE + 0.08 },
  ],
  setup,
  frame,
});
