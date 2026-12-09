// Saturn loses its rings (three.js). The planet drifts in, its rings break up into ice that spirals down and
// rains into it (inner rings first; Saturn's rings really are raining onto it), the bare planet's head starts
// to shine, a glint flashes on it, a comet flies over, and the scene fades out.
import type * as THREE from "three";
import { easeIn, easeInOut, envelope, lerp, phase } from "@/lib/cosmos";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 20000;
const N = 6000; // bits of ring ice
const SIZE = 0.13; // planet radius, as a share of the shorter side of the screen
const TILT = 0.38; // the ring plane's slant on screen
const VIEW = 0.32; // rings seen from a little above
const TAU = Math.PI * 2;
// ring bands, in planet radii: [inner, outer, brightness]
const BANDS: [number, number, number][] = [
  [1.24, 1.52, 0.35],
  [1.53, 1.94, 0.9],
  [2.02, 2.28, 0.65],
];
const STRIPES = ["#e9d6a8", "#d8b77c", "#e6cf9c", "#c99f62", "#e2c58e", "#d2ad72", "#e8d3a2", "#b8905a"];
const LIGHT: [number, number, number] = [-4, 3, 5];
const INK = {
  dark: { ice: "#e6d6b0", band: "#d8c39a", comet: "#cfe3ff", ting: "#fff6dc" },
  light: { ice: "#8a6c3a", band: "#a8875a", comet: "#2b5fb3", ting: "#b07a2a" },
};

const POINT_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
  }
`;
const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(uColor, vAlpha * uAlpha * exp(-r2 * 2.5) * (1.0 - r2));
  }
`;
// the solid-looking bands under the ice: lose their inside first (uInner), then go patchy (uKeep)
const BAND_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const BAND_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uInner;
  uniform float uKeep;
  uniform float uSpin;
  varying vec2 vP;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float band(float r, float a, float b) { return smoothstep(a, a + 0.03, r) * (1.0 - smoothstep(b - 0.03, b, r)); }
  void main() {
    float r = length(vP);
    float b = band(r, 1.24, 1.52) * 0.35 + band(r, 1.53, 1.94) * 0.9 + band(r, 2.02, 2.28) * 0.65;
    b *= 0.8 + 0.2 * sin(r * 90.0);
    b *= smoothstep(uInner, uInner + 0.08, r);
    float ang = uSpin / pow(r, 1.5);
    vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * vP;
    float thr = 1.15 - uKeep * 1.3;
    b *= smoothstep(thr - 0.1, thr + 0.1, noise(q * 3.0));
    gl_FragColor = vec4(uColor, b * uAlpha);
  }
`;

type State = {
  group: THREE.Group;
  planet: THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhongMaterial>;
  bandMat: THREE.ShaderMaterial;
  iceMat: THREE.ShaderMaterial;
  pos: THREE.BufferAttribute;
  alpha: THREE.BufferAttribute;
  comet: THREE.Sprite;
  tail: THREE.Sprite;
  ting: THREE.Sprite;
  // per bit of ice
  r: Float32Array;
  a0: Float32Array;
  y0: Float32Array;
  shade: Float32Array;
  /** when it starts to fall, and how long that takes, as shares of the event */
  fall: Float32Array;
  span: Float32Array;
  dark: boolean | null;
};

function canvasTexture(T: Space["THREE"], w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  paint(el.getContext("2d")!);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/** Tan bands from pole to pole, and a pale storm so the spin shows. */
const planetTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 512, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    STRIPES.forEach((c, i) => g.addColorStop(i / (STRIPES.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = `rgba(120,80,30,${0.04 + 0.05 * Math.abs(Math.sin(y * 0.37))})`;
      ctx.fillRect(0, y, 512, 3);
    }
    ctx.fillStyle = "rgba(250,240,215,0.75)";
    ctx.beginPath();
    ctx.ellipse(150, 165, 26, 11, 0, 0, TAU);
    ctx.fill();
  });

const glowTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

/** A four-pointed glint, for the shine on the bare planet. */
const tingTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 128, 128, (ctx) => {
    ctx.translate(64, 64);
    for (const turn of [0, Math.PI / 2]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.scale(1, 0.07);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 64, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, 40, 40);
  });

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const r = new Float32Array(N);
  const a0 = new Float32Array(N);
  const y0 = new Float32Array(N);
  const shade = new Float32Array(N);
  const fall = new Float32Array(N);
  const span = new Float32Array(N);
  const size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const band = BANDS[rand() < 0.2 ? 0 : rand() < 0.65 ? 1 : 2];
    r[i] = lerp(band[0], band[1], rand());
    a0[i] = rand() * TAU;
    y0[i] = (rand() - 0.5) * 0.02;
    shade[i] = rand();
    size[i] = 1 + rand() * 1.6;
    fall[i] = 0.22 + ((r[i] - 1.24) / 1.04) * 0.2 + rand() * 0.06; // inner ice goes first
    span[i] = 0.06 + rand() * 0.05;
  }

  const planet = new T.Mesh(
    new T.SphereGeometry(1, 64, 48),
    new T.MeshPhongMaterial({ map: planetTexture(T), shininess: 6, transparent: true }),
  );
  planet.renderOrder = 0;

  const bandMat = new T.ShaderMaterial({
    vertexShader: BAND_VERTEX,
    fragmentShader: BAND_FRAGMENT,
    uniforms: {
      uColor: { value: new T.Color() },
      uAlpha: { value: 0 },
      uInner: { value: 1.2 },
      uKeep: { value: 1 },
      uSpin: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const bandMesh = new T.Mesh(new T.RingGeometry(1.2, 2.32, 160, 1).rotateX(-Math.PI / 2), bandMat);
  bandMesh.renderOrder = 1;

  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(N * 3), 3).setUsage(T.DynamicDrawUsage);
  const alpha = new T.BufferAttribute(new Float32Array(N), 1).setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position", pos);
  geo.setAttribute("aAlpha", alpha);
  geo.setAttribute("aSize", new T.BufferAttribute(size, 1));
  const iceMat = new T.ShaderMaterial({
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    uniforms: { uScale: { value: 1 }, uColor: { value: new T.Color() }, uAlpha: { value: 0 } },
    transparent: true,
    depthWrite: false,
  });
  const ice = new T.Points(geo, iceMat);
  ice.frustumCulled = false;
  ice.renderOrder = 2;

  const glow = glowTexture(T);
  const sprite = (map: THREE.Texture, order: number) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.frustumCulled = false;
    s.renderOrder = order;
    s.visible = false;
    return s;
  };
  const comet = sprite(glow, 3);
  const tail = sprite(glow, 3);
  const ting = sprite(tingTexture(T), 4);

  const group = new T.Group();
  group.add(planet, bandMesh, ice);
  const sun = new T.DirectionalLight(0xffffff, 3.2);
  sun.position.set(...LIGHT);
  scene.add(group, comet, tail, ting, new T.AmbientLight(0xffffff, 1), sun);

  return { group, planet, bandMat, iceMat, pos, alpha, comet, tail, ting, r, a0, y0, shade, fall, span, dark: null };
}

/** Colours and blending that depend on the theme; redone only when the theme changes. */
function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const blending = dark ? T.AdditiveBlending : T.NormalBlending;
  for (const m of [s.iceMat, s.bandMat, s.comet.material, s.tail.material, s.ting.material]) {
    m.blending = blending;
    m.needsUpdate = true;
  }
  s.iceMat.uniforms.uColor.value.set(ink.ice);
  s.bandMat.uniforms.uColor.value.set(ink.band);
  s.comet.material.color.set(ink.comet);
  s.tail.material.color.set(ink.comet);
  s.ting.material.color.set(ink.ting);
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = envelope(t, 0.08, 0.14); // fades out after the comet has passed

  const dist = camera.position.length();
  const perPx = (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h; // world units per CSS pixel at z = 0
  const unit = Math.min(w, h) * SIZE * perPx; // the planet's radius in world units

  // the planet drifts slowly across, turning, its rings tipped toward us
  const x = lerp(0.76, 0.58, easeInOut(t));
  s.group.position.set((x - 0.5) * w * perPx, (0.5 - 0.4) * h * perPx, 0);
  s.group.scale.setScalar(unit);
  s.group.rotation.set(VIEW, 0, TILT);
  s.planet.rotation.y = sec * 0.3;

  // the falling ice warms its middle for a while; once bare, its head gets shiny
  const pm = s.planet.material;
  const rain = phase(t, 0.3, 0.45) * (1 - phase(t, 0.55, 0.7));
  const shine = phase(t, 0.48, 0.68);
  pm.opacity = a;
  pm.emissive.setRGB(0.18 * rain, 0.1 * rain, 0.03 * rain);
  pm.shininess = lerp(6, 140, shine);
  pm.specular.setScalar(lerp(0.07, 0.75, shine));

  // the ice spirals down into the planet
  const p = s.pos.array as Float32Array;
  const al = s.alpha.array as Float32Array;
  let ringed = 0;
  for (let i = 0; i < N; i++) {
    const f = phase(t, s.fall[i], s.fall[i] + s.span[i]);
    if (f === 0) ringed++;
    const r = lerp(s.r[i], 0.96, easeIn(f));
    const ang = s.a0[i] + (0.35 / s.r[i] ** 1.5) * sec + 2.5 * f * f; // inner ice goes round faster
    p[i * 3] = r * Math.cos(ang);
    p[i * 3 + 1] = s.y0[i] * (1 - f);
    p[i * 3 + 2] = r * Math.sin(ang);
    al[i] = f >= 1 ? 0 : (0.55 + 0.45 * s.shade[i]) * (1 - 0.3 * f) * (dark ? 0.75 : 0.8);
  }
  s.pos.needsUpdate = true;
  s.alpha.needsUpdate = true;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  s.iceMat.uniforms.uScale.value = dpr * dist * (Math.min(w, h) / 800);
  s.iceMat.uniforms.uAlpha.value = a;

  const bu = s.bandMat.uniforms;
  bu.uAlpha.value = a * (dark ? 0.45 : 0.35);
  bu.uInner.value = lerp(1.2, 1.56, phase(t, 0.22, 0.34));
  bu.uKeep.value = ringed / N;
  bu.uSpin.value = 0.35 * sec;

  const cx = s.group.position.x;
  const cy = s.group.position.y;

  // a glint on the bare planet, where the light bounces toward us
  const tw = phase(t, 0.66, 0.73);
  s.ting.visible = tw > 0 && tw < 1;
  if (s.ting.visible) {
    const centre = new T.Vector3(cx, cy, 0);
    const half = new T.Vector3(...LIGHT).normalize().add(camera.position.clone().sub(centre).normalize()).normalize();
    s.ting.position.copy(centre).addScaledVector(half, unit * 1.02);
    s.ting.scale.setScalar(unit * 1.3 * Math.sin(Math.PI * tw));
    s.ting.material.rotation = tw * 1.5;
    s.ting.material.opacity = a;
  }

  // a comet flies over the top of the planet, right to left
  const gc = phase(t, 0.72, 0.84);
  const flying = gc > 0 && gc < 1;
  s.comet.visible = s.tail.visible = flying;
  if (flying) {
    const hx = cx + unit * lerp(5, -5, gc);
    const hy = cy + unit * lerp(1.7, 1.1, gc);
    const dir = Math.atan2(-0.6, -10);
    const show = Math.sin(Math.PI * gc) * a;
    s.comet.position.set(hx, hy, unit * 1.5);
    s.comet.scale.setScalar(unit * 0.45);
    s.comet.material.opacity = show;
    s.tail.position.set(hx - Math.cos(dir) * unit * 1.2, hy - Math.sin(dir) * unit * 1.2, unit * 1.5);
    s.tail.scale.set(unit * 2.6, unit * 0.2, 1);
    s.tail.material.rotation = dir;
    s.tail.material.opacity = 0.7 * show;
  }
}

export const saturn = cosmicEvent<State>({
  id: "saturn",
  name: "Saturn loses its rings",
  about: "The rings break into ice that spirals down into the planet, its bare head shines, and a comet flies over.",
  ms: MS,
  setup,
  frame,
});
