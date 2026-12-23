// A black hole drifting past (three.js). The hole and its accretion disk are ray traced in a shader: every
// pixel's light ray is bent by gravity on its way past the hole, so the far side of the disk shows up over the
// top AND under the bottom of the shadow, with the near side crossing in front, like Interstellar's Gargantua.
// The gas streams round (inner gas faster), drifts inward, flickers, hot knots whip round, and the whole thing
// shudders now and then. The stars behind it bend into arcs as it passes: small quads placed and shaped in a shader
// (they used to be a full-screen 2D picture sent to the graphics chip every frame, which held about 200 MB).
import type * as THREE from "three";
import { fade, lerp } from "@/lib/cosmos";
import { starInk } from "@/components/background/cosmos/paint";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const ASPECT = 1.9; // the traced patch, width / height
const HEIGHT = 0.5; // its height, as a share of the shorter side of the screen
const SHADOW = 0.155; // the shadow's radius as a share of the patch height (from the shader's camera)
const TILT = 0.1;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Units: the event horizon has radius 1. Light bends by the usual trick for Schwarzschild paths,
// a = -1.5 h² p / r⁵ (h = the ray's angular momentum), stepped forward from the camera.
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform float uLight;
  uniform float uSurge;
  varying vec2 vUv;

  #define DIST 28.0
  #define INC 0.2
  #define R_IN 2.6
  #define R_OUT 12.5
  #define ASPECT ${ASPECT.toFixed(2)}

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

  // dark red, through orange, to white-hot
  vec3 ramp(float x) {
    vec3 c = mix(vec3(0.5, 0.1, 0.03), vec3(1.0, 0.5, 0.16), smoothstep(0.0, 0.55, x));
    c = mix(c, vec3(1.0, 0.92, 0.78), smoothstep(0.55, 1.4, x));
    return c * min(x, 1.6);
  }

  // the gas where the ray crosses the disk plane at q, the ray travelling along v
  vec4 disk(vec3 q, vec3 v) {
    float r = length(q.xz);
    float edge = smoothstep(R_IN, R_IN + 0.6, r) * (1.0 - smoothstep(R_OUT - 5.0, R_OUT, r));
    if (edge <= 0.0) return vec4(0.0);
    float phi = atan(q.z, q.x);
    float spin = phi - uTime * 2.6 * pow(r, -1.5); // inner gas goes round faster
    // long streaks round the hole, slowly drifting inward
    vec3 sp = vec3(cos(spin) * 1.6, sin(spin) * 1.6, r * 1.3 + uTime * 0.3);
    float n = fbm(sp);
    float fine = fbm(sp * vec3(2.0, 2.0, 3.5) + 7.0);
    float dens = edge * smoothstep(0.15, 0.7, n * 0.75 + fine * 0.4);
    // hot knots whipping round near the inside
    float knots = 0.0;
    for (int k = 0; k < 3; k++) {
      float kr = 3.4 + float(k) * 1.3;
      float ka = float(k) * 2.1 - uTime * 2.6 * pow(kr, -1.5) * 1.4;
      vec2 kp = vec2(cos(ka), sin(ka)) * kr;
      vec2 d = q.xz - kp;
      knots += exp(-dot(d, d) * 2.2);
    }
    // the side spinning towards us is brighter (Doppler beaming)
    vec3 orbit = normalize(vec3(q.z, 0.0, -q.x));
    float dop = pow(max(0.25, 1.0 + 0.28 * dot(orbit, -normalize(v))), 2.5);
    float flick = 0.85 + 0.3 * noise(vec3(uTime * 5.0, r * 0.7, phi));
    float heat = pow(R_IN / r, 0.9) * 2.2 * (1.0 + uSurge * 0.6);
    float x = (heat * (0.35 + 0.8 * dens) + knots * 1.3) * dop * flick;
    float a = clamp(0.35 * edge + dens * 1.2 + knots * 0.5, 0.0, 0.97) * edge;
    return vec4(ramp(x), a);
  }

  void main() {
    vec2 uv = (vUv - 0.5) * vec2(ASPECT, 1.0) * 0.6;
    vec3 cp = vec3(0.0, sin(INC), cos(INC)) * DIST;
    vec3 fwd = normalize(-cp);
    vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, fwd);
    vec3 v = normalize(fwd + uv.x * right + uv.y * up);

    vec3 p = cp;
    vec3 hv = cross(p, v);
    float h2 = dot(hv, hv);
    vec3 col = vec3(0.0);
    float A = 0.0;
    float minR = 1e3;
    bool caught = false;
    for (int i = 0; i < 110; i++) {
      float r = length(p);
      minR = min(minR, r);
      if (r < 1.0) { caught = true; break; }
      if (A > 0.97 || (r > DIST * 1.25 && dot(p, v) > 0.0)) break;
      float dt = clamp(0.12 * (r - 0.8), 0.03, 2.5);
      v += -1.5 * h2 * p / pow(r, 5.0) * dt;
      vec3 pn = p + v * dt;
      if (p.y * pn.y < 0.0) {
        vec3 q = mix(p, pn, p.y / (p.y - pn.y));
        vec4 g = disk(q, v);
        col += (1.0 - A) * g.rgb * g.a;
        A += (1.0 - A) * g.a;
      }
      p = pn;
    }
    if (caught) {
      A = 1.0; // the shadow: nothing comes back
    } else {
      // the thin photon ring right at the shadow's edge, and a warm haze round it all
      float ring = exp(-pow((minR - 1.55) * 7.0, 2.0)) * (0.7 + 0.5 * uSurge);
      float haze = 0.22 * exp(-(minR - 1.5) / 2.2) * (1.0 + uSurge);
      vec3 add = vec3(1.0, 0.85, 0.65) * ring + vec3(1.0, 0.45, 0.15) * haze;
      float aa = clamp(ring + haze, 0.0, 1.0);
      col += (1.0 - A) * add;
      A += (1.0 - A) * aa;
    }
    // on the light page, white-hot would vanish: deepen it to amber
    col = mix(col, col * vec3(0.85, 0.5, 0.25), uLight);
    // fade at the patch's edges so it never shows a border
    vec2 e = smoothstep(vec2(0.5), vec2(0.38), abs(vUv - 0.5));
    float fade = e.x * e.y * uAlpha;
    gl_FragColor = vec4(col * fade, A * fade);
  }
`;

// The stars behind the hole, each drawn where gravity bends its light: two images, one pushed out and one tucked
// inside, stretched into arcs near the edge. Stars that land on the bright disk are left out. Works in CSS pixels, y down.
const STAR_VERTEX = /* glsl */ `
  attribute vec4 aStar; // place (shares of the screen), radius, twinkle phase
  attribute float aSide; // 1 = the image pushed out, -1 = the one tucked inside
  uniform vec2 uSize;
  uniform vec2 uHole;
  uniform vec2 uDisk; // the bright disk's half width and height
  uniform float uBend; // how strongly it bends light
  uniform float uTime;
  uniform float uAlpha;
  varying vec2 vP; // for an arc: from the hole, x pointing out through the star; for a dot: from its middle
  varying vec4 vShape; // arc: distance, line width, half angle, 1; dot: 0, radius, 0, 0
  varying float vA;

  void main() {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); // off screen unless it shows
    vP = vec2(0.0);
    vShape = vec4(0.0);
    vA = 0.0;
    vec2 d = aStar.xy * uSize - uHole;
    float b = max(length(d), 0.001);
    float u = b / uBend;
    float root = sqrt(u * u + 4.0);
    float theta = (u + aSide * root) * 0.5 * uBend; // signed distance from the hole
    float mag = abs((u * u + 2.0) / (2.0 * u * root) + aSide * 0.5);
    if (mag < 0.02) return;
    float dist = abs(theta);
    vec2 dir = d / b * sign(theta);
    vec2 at = dir * dist;
    vec2 q = at / uDisk;
    if (dot(q, q) < 1.0) return;
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + aStar.w);
    vA = min(1.0, uAlpha * twinkle * min(1.6, mag) * (aSide > 0.0 ? 0.85 : 0.6));
    vec2 across = vec2(-dir.y, dir.x);
    vec2 c = position.xy * 2.0; // -1..1
    if (mag > 1.3) {
      float span = min(1.8, aStar.z * mag * 2.6 / dist) * 0.5;
      float wide = aStar.z * (0.9 + 0.12 * min(mag, 6.0));
      float near = dist * cos(span) - wide * 0.5 - 1.0;
      float far = dist + wide * 0.5 + 1.0;
      vP = vec2(mix(near, far, c.x * 0.5 + 0.5), c.y * (far * sin(span) + 1.0));
      vShape = vec4(dist, wide, span, 1.0);
      at = dir * vP.x + across * vP.y;
    } else {
      float r = aStar.z * sqrt(min(mag, 4.0));
      vP = c * (r + 1.0);
      vShape = vec4(0.0, r, 0.0, 0.0);
      at += dir * vP.x + across * vP.y;
    }
    vec2 px = (uHole + at) / uSize;
    gl_Position = vec4(px.x * 2.0 - 1.0, 1.0 - px.y * 2.0, 0.0, 1.0);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uInk;
  varying vec2 vP;
  varying vec4 vShape;
  varying float vA;

  // how much of a pixel at distance d from the middle of a band is inside it (all in screen pixels)
  float cover(float d, float wide) {
    return clamp(min(d + 0.5, wide * 0.5) - max(d - 0.5, -wide * 0.5), 0.0, 1.0);
  }

  void main() {
    float px = length(vec2(dFdx(vP.x), dFdx(vP.y))); // CSS pixels per screen pixel
    float d = length(vP);
    float a;
    if (vShape.w > 0.5) {
      a = cover(abs(d - vShape.x) / px, vShape.y / px);
      a *= cover(abs(atan(vP.y, vP.x)) * vShape.x / px, 2.0 * vShape.z * vShape.x / px);
    } else {
      float r = vShape.y / px;
      a = cover(d / px, 2.0 * r) * min(1.0, 1.5708 * r);
    }
    a *= vA;
    gl_FragColor = vec4(uInk * a, a);
  }
`;

const STARS = 650;

type State = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  stars: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** the stars' colour on the dark and the light page */
  ink: { dark: THREE.Color; light: THREE.Color };
};

/** Where the hole is at progress t, in CSS pixels, and its sizes; shared by the hole and the stars. */
function place(t: number, { w, h, sec }: Stage) {
  const ph = Math.min(w, h) * HEIGHT;
  // a hard shudder every few seconds
  const surge = Math.max(0, Math.sin(sec * 1.3 - 1)) ** 24;
  const jx = surge * 4 * Math.sin(sec * 61);
  const jy = surge * 3 * Math.cos(sec * 47);
  return {
    bx: lerp(-0.05, 1.05, t) * w + jx,
    by: lerp(0.38, 0.5, t) * h + jy,
    ph,
    pw: ph * ASPECT,
    shadow: ph * SHADOW,
    surge,
  };
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const mat = new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uLight: { value: 0 }, uSurge: { value: 0 } },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // every star twice: its two images, one after the other
  const at = new Float32Array(STARS * 8);
  const side = new Float32Array(STARS * 2);
  for (let i = 0; i < STARS; i++) {
    const star = [rand(), rand(), 0.6 + rand() ** 2 * 1.6, rand() * 10];
    at.set(star, i * 8);
    at.set(star, i * 8 + 4);
    side.set([1, -1], i * 2);
  }
  const plane = new T.PlaneGeometry(1, 1);
  const geo = new T.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  geo.setAttribute("position", plane.getAttribute("position"));
  geo.setAttribute("aStar", new T.InstancedBufferAttribute(at, 4));
  geo.setAttribute("aSide", new T.InstancedBufferAttribute(side, 1));
  geo.instanceCount = STARS * 2;
  const starMat = new T.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: {
      uSize: { value: new T.Vector2() },
      uHole: { value: new T.Vector2() },
      uDisk: { value: new T.Vector2() },
      uBend: { value: 1 },
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uInk: { value: new T.Color() },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  });
  const stars = new T.Mesh(geo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = 1; // over the hole
  scene.add(stars);
  // the shader writes screen colours, so undo three.js's change to linear light
  const ink = (dark: boolean) => new T.Color(starInk(dark)).convertLinearToSRGB();
  return { mesh, stars, ink: { dark: ink(true), light: ink(false) } };
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  const { bx, by, ph, pw, shadow, surge } = place(t, st);
  const dist = camera.position.length();
  const perPx = (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h; // world units per CSS pixel at z = 0
  s.mesh.position.set((bx - w / 2) * perPx, (h / 2 - by) * perPx, 0);
  s.mesh.scale.set(pw * perPx, ph * perPx, 1);
  s.mesh.rotation.z = TILT;
  const u = s.mesh.material.uniforms;
  u.uTime.value = sec;
  u.uAlpha.value = fade(t, 20000);
  u.uLight.value = dark ? 0 : 1;
  u.uSurge.value = surge;

  const m = s.stars.material;
  m.uniforms.uSize.value.set(w, h);
  m.uniforms.uHole.value.set(bx, by);
  m.uniforms.uDisk.value.set(pw * 0.36, shadow * 1.9);
  m.uniforms.uBend.value = shadow * 3.4;
  m.uniforms.uTime.value = sec;
  m.uniforms.uAlpha.value = fade(t, 20000);
  m.uniforms.uInk.value = dark ? s.ink.dark : s.ink.light;
  // light adds up on a dark page; on the light page it would vanish, so the stars are painted normally
  m.blendDst = dark ? T.OneFactor : T.OneMinusSrcAlphaFactor;
}

export const blackHole = cosmicEvent<State>({
  id: "blackHole",
  name: "Black hole passing",
  about:
    "A black hole drifts across, its swirling disk bent over and under it, bending the starlight behind into arcs.",
  ms: 20000,
  moments: [{ id: "overhead", about: "A black hole passes across the middle of the sky", at: 0.5 }],
  setup,
  frame,
});
