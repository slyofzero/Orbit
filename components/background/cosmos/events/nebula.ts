// Pillars of creation (three.js): Hubble's 2014 photo of the Eagle Nebula's pillars, brought to life in a
// fragment shader. The gas round the pillars drifts and shimmers, wisps boil off their lit tops, stars twinkle,
// it fades in and out where it is (no zoom), and a newborn star flares at the middle pillar's tip, shooting
// jets out both ways.
// Photo: NASA, ESA/Hubble and the Hubble Heritage Team (heic1501a, CC BY 4.0), resized to public/cosmos/pillars.jpg.
import type * as THREE from "three";
import { fade, lerp, phase, smooth } from "@/lib/cosmos";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const PHOTO = "/cosmos/pillars.jpg";
const ASPECT = 2100 / 2190; // the photo, width / height
const BIRTH = 0.58; // when the newborn star flares

// The photo is fetched once and kept, so a replay starts at once.
let photo: Promise<HTMLImageElement> | null = null;
function loadPhoto() {
  photo ??= new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => {
      photo = null; // try again next play
      fail(new Error(`could not load ${PHOTO}`));
    };
    img.src = PHOTO;
  });
  return photo;
}

const MIN_SIZE = 0.7; // how tall it shows, as a share of the screen's height: between these two
const MAX_SIZE = 0.95;

/** How tall it shows on a w × h screen, for a size from 0 to 1. */
const shownHeight = (w: number, h: number, size: number) =>
  Math.min(h * lerp(MIN_SIZE, MAX_SIZE, size), (w * 0.85) / ASPECT);

// The photo at the most pixels this screen can show, kept for the next play. Sending the full photo to the graphics
// chip on every play left a little more memory behind each time (issue #218).
let sized: HTMLCanvasElement | null = null;
async function photoForScreen() {
  const img = await loadPhoto();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const height = Math.min(img.naturalHeight, Math.ceil(shownHeight(window.innerWidth, window.innerHeight, 1) * dpr));
  if (sized?.height === height) return sized;
  const el = document.createElement("canvas");
  el.height = height;
  el.width = Math.round(height * ASPECT);
  const ctx = el.getContext("2d", { willReadFrequently: true })!; // in normal memory, like the textures in textures.ts
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, el.width, el.height);
  return (sized = el);
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Positions are in the photo's uv (0..1, y up); P = uv scaled to square units for distances.
const FRAGMENT = /* glsl */ `
  uniform sampler2D uPhoto;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uJet;
  uniform float uBirth;
  varying vec2 vUv;

  #define ASPECT ${ASPECT.toFixed(4)}
  #define STAR vec2(0.598, 0.716)

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 x) {
    vec2 i = floor(x);
    vec2 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return s;
  }

  // how much of a pillar is here: the dust is red-brown, the gas round it blue and teal
  float dust(vec2 uv) {
    vec3 c = texture2D(uPhoto, uv).rgb;
    return smoothstep(0.02, 0.15, c.r - c.b);
  }

  // a jet from c along d, both ways: knots race out, a glowing blob where each side ends
  float jet(vec2 P, vec2 c, vec2 d, float len, float w) {
    vec2 r = P - c;
    float ja = dot(r, d);
    float jb = dot(r, vec2(-d.y, d.x));
    float al = abs(ja);
    len *= uJet;
    float beam = exp(-jb * jb / (w * w + al * al * 0.003)) * smoothstep(len, len * 0.6, al) * smoothstep(0.004, 0.012, al);
    float knots = pow(0.5 + 0.5 * sin((al - uTime * 0.02) * 260.0), 6.0);
    vec2 e = vec2(al - len, jb * 0.6);
    float bow = exp(-dot(e, e) / 0.00002) * step(0.001, uJet);
    return (beam * (0.5 + knots * 1.5) + bow * 0.7) * (ja > 0.0 ? 1.0 : 0.75);
  }

  void main() {
    // soft, cloudy edge so the patch never shows a border
    vec2 c2 = (vUv - 0.5) * 2.0;
    float fade = smoothstep(1.0, 0.6, length(c2) + (fbm(vUv * 5.0) - 0.5) * 0.3) * uAlpha;
    if (fade <= 0.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
    float t = uTime;
    vec2 uv = vUv;
    vec2 P = uv * vec2(ASPECT, 1.0);

    // the gas drifts and shimmers round the pillars, which stay put
    float still = dust(uv);
    vec2 flow = vec2(noise(P * 7.0 + vec2(t * 0.06, 0.0)), noise(P * 7.0 + vec2(7.0, -t * 0.05))) - 0.5;
    uv += flow * 0.004 * (1.0 - still);
    vec3 col = texture2D(uPhoto, uv).rgb;
    col *= 1.0 + (fbm(P * 4.0 + vec2(t * 0.03, -t * 0.02)) - 0.5) * 0.35 * (1.0 - still);

    // wisps boiling off the lit tops: where there is dust just below but not here
    float below = dust(uv - vec2(0.0, 0.018));
    float top = clamp(below - still, 0.0, 1.0);
    float wisp = fbm(vec2(P.x * 45.0, P.y * 12.0 - t * 0.2));
    float breathe = 0.75 + 0.25 * sin(t * 0.9);
    col += vec3(0.55, 0.95, 0.85) * top * smoothstep(0.4, 0.8, wisp) * 0.45 * breathe;
    col += vec3(0.4, 0.75, 0.8) * top * 0.12 * breathe;

    // stars twinkle
    float lum = dot(col, vec3(0.3, 0.5, 0.2));
    col *= 1.0 + smoothstep(0.65, 0.95, lum) * (noise(P * 90.0 + t * 1.5) - 0.5) * 0.9;

    // the newborn star at the middle pillar's tip: it lights the dust round it, then jets shoot out
    vec2 S = STAR * vec2(ASPECT, 1.0);
    float hs = length(P - S);
    col += vec3(1.0, 0.6, 0.3) * exp(-hs / 0.025) * still * uBirth * 0.9;
    col += vec3(1.0, 0.92, 0.8) * (exp(-hs * hs / 0.000006) * 2.0 + exp(-hs / 0.012) * 0.45) * uBirth;
    col += vec3(0.75, 0.95, 1.0) * jet(P, S, normalize(vec2(1.0, -0.35)), 0.11, 0.0012) * (0.6 + uBirth);

    gl_FragColor = vec4(col * fade, fade);
  }
`;

type State = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  ready: boolean;
  /** where it shows this play, as shares (0..1) of the room it has to move in, and how big */
  at: { x: number; y: number; size: number };
};

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const tex = new T.Texture<HTMLCanvasElement>();
  const mat = new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uPhoto: { value: tex },
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uJet: { value: 0 },
      uBirth: { value: 0 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const s: State = { mesh, ready: false, at: { x: rand(), y: rand(), size: rand() } };
  photoForScreen()
    .then((el) => {
      tex.image = el;
      tex.needsUpdate = true;
      s.ready = true;
    })
    .catch(() => {}); // nothing shows without the photo
  return s;
}

function frame(t: number, { w, h, sec }: Stage, s: State, { camera }: Space) {
  // a random size and place each play; it may hang a little off the edge (the soft rim hides that)
  const ph = shownHeight(w, h, s.at.size);
  const pw = ph * ASPECT;
  const cx = lerp(pw * 0.38, w - pw * 0.38, s.at.x);
  const cy = lerp(ph * 0.42, h - ph * 0.42, s.at.y);
  const dist = camera.position.length();
  const perPx = (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h; // world units per CSS pixel at z = 0
  s.mesh.position.set((cx - w / 2) * perPx, (h / 2 - cy) * perPx, 0);
  s.mesh.scale.set(pw * perPx, ph * perPx, 1);
  const u = s.mesh.material.uniforms;
  u.uTime.value = sec;
  u.uAlpha.value = s.ready ? fade(t, 24000, 6, 3.6) : 0;
  u.uJet.value = smooth(phase(t, BIRTH, BIRTH + 0.25));
  // the newborn star: a quick flare that settles into a steady glow
  const b = phase(t, BIRTH, BIRTH + 0.04);
  u.uBirth.value = b > 0 ? smooth(b) * (0.55 + 0.45 * Math.exp(-(t - BIRTH) * 18)) : 0;
}

export const nebula = cosmicEvent<State>({
  id: "nebula",
  name: "Pillars of creation",
  about:
    "Hubble's pillars of creation come alive: gas drifts, wisps boil off the tops, and a star is born at a tip. Photo: NASA, ESA/Hubble and the Hubble Heritage Team.",
  ms: 24000,
  moments: [{ id: "star-born", about: "A star is born at the tip of a pillar", at: BIRTH }],
  setup,
  frame,
});
