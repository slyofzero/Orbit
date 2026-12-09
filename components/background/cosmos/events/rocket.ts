// Rocket to orbit (three.js), in the same shader style as the black hole and the pulsar. The curve of the
// Earth fills the bottom of the screen: clouds, seas and land on the day side, a glowing orange terminator,
// city lights on the night side and a thin blue rim of air. A rocket lights up on the limb in a flash and a
// billowing launch cloud lit orange from below, rises straight up and slowly leans over. Its flame is
// white-hot with shock diamonds low down (pressed flat against the ground for the moment the rocket is held
// down); as the air thins the exhaust spreads into a huge ghostly bell lit by
// the Sun (a "space jellyfish"), and its smoke trail billows, drifts and thins behind it. The first stage
// drops away in a flash and tumbles back; the second lights with a pale blue flame, the nose fairing splits
// in two and spins off, revealing a gold-foiled satellite; the engine cuts, the spent stage drifts away and
// the satellite unfolds its solar panels (a glint runs across them) as its orbit draws itself ahead of it.
// Everything is drawn by one full-screen shader from progress t.
import type * as THREE from "three";
import { fade, lerp, phase, smooth } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 24000;
const IGN = 0.12; // the engines light
const LIFT = 0.15; // the clamps let go
const SEP = 0.42; // first stage drops
const FAIR = 0.5; // the nose fairing splits
const CUT = 0.64; // engine off, the satellite goes free
const N = 40; // smoke trail samples
const STEPS = 480; // the flight is worked out in this many steps

const INK = {
  dark: {
    hull: "#eef2f7",
    band: "#1d2129",
    metal: "#5d6675",
    gold: "#e0b04a",
    panel: "#22408f",
    core: "#fff6e0",
    mid: "#ffab45",
    end: "#ff4a1a",
    core2: "#eef4ff",
    mid2: "#8fb0ff",
    end2: "#6a4cff",
    jelly: "#8fd6ff",
    smoke: "#c9ced8",
    smokeHigh: "#a9c6ff",
    air: "#6fa8ff",
    duskAir: "#ff8a5c",
    orbit: "#9ec4ff",
    star: "#e8efff",
  },
  light: {
    hull: "#3b4656",
    band: "#151820",
    metal: "#2c323c",
    gold: "#a87a12",
    panel: "#1d3478",
    core: "#e07a00",
    mid: "#d4571a",
    end: "#b8261a",
    core2: "#3d5fd0",
    mid2: "#3a52c8",
    end2: "#5b2bc4",
    jelly: "#2a78b8",
    smoke: "#8a93a3",
    smokeHigh: "#6d86b8",
    air: "#2f62c8",
    duskAir: "#c2561a",
    orbit: "#3a5fc8",
    star: "#2c3d9e",
  },
};
type Ink = typeof INK.dark;

const VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uSec;
  uniform float uAlpha;
  uniform float uLight; // 1 in the light theme
  uniform vec2 uC; // the Earth's centre, px
  uniform float uR; // its radius, px
  uniform vec3 uSunDir; // towards the Sun, for the Earth (x right, y up, z towards us)
  uniform vec4 uPath[${N}]; // the smoke trail: x, y, age (s), height (0 ground .. 1 orbit)
  uniform float uN; // how many samples are in use
  uniform vec4 uRk; // the rocket: x, y, heading, length (px)
  uniform vec4 uBurn; // first stage flame, second stage flame, height, first stage attached
  uniform vec4 uParts; // fairing on, satellite free, panels open, panel glint
  uniform vec4 uDrop1; // the spent first stage: x, y, angle, alpha (its centre)
  uniform vec4 uFairA; // the fairing halves: x, y, angle, alpha (their centre)
  uniform vec4 uFairB;
  uniform vec4 uDrop2; // the spent second stage
  uniform vec4 uFlash; // x, y, strength, size (px)
  uniform vec4 uPad; // x, y, how far the launch cloud has spread, how thick it is
  uniform vec2 uUp; // up at the launch pad
  uniform vec4 uOrbit; // radius (px), the satellite's angle on it, how far it has drawn, shown
  uniform vec3 uHull;
  uniform vec3 uBand;
  uniform vec3 uMetal;
  uniform vec3 uGold;
  uniform vec3 uPanel;
  uniform vec3 uCore;
  uniform vec3 uMid;
  uniform vec3 uEnd;
  uniform vec3 uCore2;
  uniform vec3 uMid2;
  uniform vec3 uEnd2;
  uniform vec3 uJelly;
  uniform vec3 uSmoke;
  uniform vec3 uSmokeHigh;
  uniform vec3 uAir;
  uniform vec3 uDuskAir;
  uniform vec3 uOrbitCol;
  uniform vec3 uStar;
  ${NOISE3}

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  // light: added in the dark theme, laid over the page (darker ink) in the light theme
  void shine(vec3 c, float I) {
    col += c * I * (1.0 - uLight);
    float k = clamp(I, 0.0, 1.0) * uLight * 0.85;
    col = col * (1.0 - k) + c * k;
    alpha = alpha * (1.0 - k) + k;
  }
  // something solid (or smoke) laid over what is behind it
  void over(vec3 c, float a) {
    a = clamp(a, 0.0, 1.0);
    col = c * a + col * (1.0 - a);
    alpha = a + alpha * (1.0 - a);
  }
  // px into an object's own frame, in rocket lengths: x forward, y to its side
  vec2 toLocal(vec2 px, vec2 at, float ang, float L) {
    vec2 d = (px - at) / L;
    float c = cos(ang);
    float s = sin(ang);
    return vec2(d.x * c + d.y * s, -d.x * s + d.y * c);
  }
  float box(vec2 p, vec2 lo, vec2 hi, float aa) {
    vec2 a = p - lo;
    vec2 b = hi - p;
    return smoothstep(-aa, aa, min(min(a.x, a.y), min(b.x, b.y)));
  }
  // a round hull lit from the Sun's side (side: how much the object's +y faces the Sun)
  vec3 hull(vec3 base, float y, float hw, float side) {
    float n = clamp(y / hw, -1.0, 1.0);
    float b = clamp(0.5 + 0.55 * n * side + 0.25 * sqrt(1.0 - n * n), 0.0, 1.0);
    return base * (0.32 + 0.78 * b);
  }
  float sideLight(float ang) {
    return dot(vec2(-sin(ang), cos(ang)), normalize(vec2(-0.8, -0.6)));
  }
  float noseHW(float x) {
    float k = clamp((x - 0.32) / 0.2, 0.0, 1.0);
    return 0.085 * sqrt(max(0.0, 1.0 - k * k));
  }

  void stage1(vec2 p, float aa, float side, float a) {
    float body = box(p, vec2(-0.5, -0.1), vec2(-0.06, 0.1), aa);
    vec3 c = hull(uHull, p.y, 0.1, side);
    float band = step(-0.12, p.x) + step(p.x, -0.44) * step(-0.47, p.x);
    c = mix(c, hull(uBand, p.y, 0.1, side), clamp(band, 0.0, 1.0));
    over(hull(uMetal, p.y, 0.07, side), box(p, vec2(-0.56, -0.07), vec2(-0.5, 0.07), aa) * a);
    over(c, body * a);
  }
  void stage2(vec2 p, float aa, float side, float a, float bell) {
    if (bell > 0.0) {
      float hw = 0.03 + max(0.0, -0.06 - p.x) * 0.6;
      float in1 = smoothstep(-aa, aa, hw - abs(p.y)) * box(p, vec2(-0.11, -0.1), vec2(-0.06, 0.1), aa);
      over(hull(uMetal, p.y, hw, side), in1 * a * bell);
    }
    over(hull(uHull, p.y, 0.085, side), box(p, vec2(-0.06, -0.085), vec2(0.16, 0.085), aa) * a);
  }
  void payload(vec2 p, float aa, float side, float a) {
    float crinkle = 0.75 + 0.5 * noise(vec3(p * 90.0, 1.0));
    over(hull(uGold, p.y, 0.06, side) * crinkle, box(p, vec2(0.17, -0.06), vec2(0.33, 0.06), aa) * a);
  }
  // one half of the nose fairing (sg: which side), or both when sg is 0
  void fairing(vec2 p, float aa, float side, float a, float sg) {
    float hw = noseHW(p.x);
    float yy = sg == 0.0 ? abs(p.y) : p.y * sg;
    float inside = smoothstep(-aa, aa, hw - yy) * smoothstep(-aa, aa, p.x - 0.16) * smoothstep(-aa, aa, 0.52 - p.x);
    if (sg != 0.0) inside *= smoothstep(-aa, aa, yy);
    over(hull(uHull, p.y, 0.085, side), inside * a);
  }

  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    float sec = uSec;
    float L = uRk.w;
    float aa = 0.9 / L;

    // stars
    vec2 cell = floor(px / 8.0);
    float hs = hash(vec3(cell, 3.0));
    if (hs > 0.965) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 8.0;
      float size = 0.5 + 1.1 * pow(hash(vec3(cell, 4.0)), 3.0);
      float ds = length(px - at);
      shine(uStar, exp(-ds * ds / (size * size)) * (0.55 + 0.45 * sin(sec * (1.0 + 3.0 * hs) + hs * 60.0)) * 0.5);
    }

    // the Earth: a thin rim of air outside, then the globe
    vec2 e = (px - uC) / uR;
    float r = length(e);
    float aaE = 1.5 / uR;
    if (r > 1.0 - aaE) {
      float hpx = max((r - 1.0) * uR, 0.0);
      vec3 nl = vec3(e.x / r, -e.y / r, 0.0);
      float dl = dot(nl, uSunDir);
      float g = (exp(-hpx / 9.0) * 0.9 + exp(-hpx / 45.0) * 0.25) * smoothstep(-0.4, 0.15, dl);
      vec3 ac = mix(uAir, uDuskAir, exp(-dl * dl / 0.03));
      shine(ac, g * smoothstep(1.0 - aaE, 1.0 + aaE, r));
    }
    if (r < 1.0 + aaE) {
      vec3 n = vec3(e.x, -e.y, sqrt(max(0.0, 1.0 - r * r)));
      vec3 tp = n * 3.2 + vec3(sec * 0.006, 0.0, 0.0);
      float landN = fbm(tp + vec3(3.0, 1.0, 7.0));
      float land = smoothstep(0.52, 0.56, landN);
      vec3 sea = mix(vec3(0.02, 0.08, 0.2), vec3(0.04, 0.2, 0.38), fbm(tp * 2.0));
      vec3 ground = mix(vec3(0.16, 0.3, 0.12), vec3(0.45, 0.38, 0.22), smoothstep(0.55, 0.68, landN));
      vec3 surf = mix(sea, ground, land);
      float cl = smoothstep(0.48, 0.78, fbm(n * 7.0 + vec3(sec * 0.02, 0.0, 4.0)));
      surf = mix(surf, vec3(0.95), cl * 0.85);
      float dif = dot(n, uSunDir);
      float day = smoothstep(-0.08, 0.3, dif);
      vec3 c = surf * (0.07 + day);
      c += vec3(1.0, 0.45, 0.15) * exp(-dif * dif / 0.005) * 0.25 * (1.0 - cl * 0.5);
      float city = land * (1.0 - day) * (1.0 - cl) * pow(noise(n * 90.0), 6.0) * 4.0;
      c += vec3(1.0, 0.72, 0.35) * city;
      float limb = exp(-(1.0 - r) * uR / 22.0);
      c = mix(c, uAir * (0.2 + 1.1 * day), limb * 0.6);
      over(c, smoothstep(1.0 + aaE, 1.0 - aaE, r));
    }

    // the orbit drawing itself ahead of the satellite
    if (uOrbit.w > 0.0) {
      vec2 d = px - uC;
      float dr = abs(length(d) - uOrbit.x);
      if (dr < 40.0) {
        float ah = atan(d.x, -d.y) - uOrbit.y;
        float ahead = ah > 0.0 ? exp(-ah / (0.12 + 0.5 * uOrbit.z)) * smoothstep(1.6 * uOrbit.z + 0.02, 1.6 * uOrbit.z - 0.05, ah) : exp(ah / 0.1);
        float dash = 0.5 + 0.5 * smoothstep(0.2, 0.6, abs(fract(ah * uOrbit.x / 18.0 - sec * 0.8) - 0.5) * 2.0);
        shine(uOrbitCol, (exp(-dr * dr / 1.2) * 0.7 + exp(-dr / 9.0) * 0.12) * ahead * dash * uOrbit.w);
      }
    }

    // the launch cloud, lit orange from below at first
    if (uPad.w > 0.0) {
      vec2 d = (px - uPad.xy) / L;
      vec2 tg = vec2(-uUp.y, uUp.x);
      float tx = dot(d, tg);
      float hy = dot(d, uUp); // height above the ground
      float rx = 0.9 + 6.0 * uPad.z;
      float ry = 0.5 + 2.2 * uPad.z;
      float ee = (tx / rx) * (tx / rx) + ((hy - ry * 0.45) / ry) * ((hy - ry * 0.45) / ry);
      float bil = fbm(vec3(tx * 0.8, hy * 0.8 - sec * 0.3, sec * 0.15));
      ee += (bil - 0.5) * 0.9;
      float den = smoothstep(1.0, 0.25, ee) * uPad.w * smoothstep(-0.06, 0.12, hy);
      float warm = exp(-max(hy, 0.0) / 0.9) * (1.0 - uPad.z);
      over(mix(uSmoke * (0.75 + 0.4 * bil), uMid, warm * 0.65), den * 0.85);
      shine(uMid, den * warm * 0.35);
      // while the rocket is still low its flame hits the ground and splashes out along it
      float low = uBurn.x * (1.0 - smoothstep(0.0, 0.06, uBurn.z));
      if (low > 0.0) {
        float onGround = smoothstep(-0.05, 0.02, hy);
        shine(uCore, exp(-tx * tx / 1.2) * exp(-max(hy, 0.0) / 0.12) * onGround * low * 1.1);
        shine(uMid, exp(-tx * tx / 7.0) * exp(-max(hy, 0.0) / 0.5) * onGround * low * 0.45);
      }
    }

    // the smoke trail
    if (uN > 1.0) {
      float best = 1e9;
      float bk = 0.0;
      float bAge = 0.0;
      float bClimb = 0.0;
      for (int k = 0; k < ${N - 1}; k++) {
        if (float(k) >= uN - 1.0) break;
        vec4 P0 = uPath[k];
        vec4 P1 = uPath[k + 1];
        vec2 ab = P1.xy - P0.xy;
        float f = clamp(dot(px - P0.xy, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
        float dd = length(px - P0.xy - ab * f);
        if (dd < best) {
          best = dd;
          bk = float(k) + f;
          bAge = mix(P0.z, P1.z, f);
          bClimb = mix(P0.w, P1.w, f);
        }
      }
      float low = (1.0 - bClimb) * (1.0 - bClimb);
      float wid = L * (0.1 + (0.2 + 0.4 * bAge) * low + 0.035 * bAge);
      float rr = best / wid;
      if (rr < 3.0) {
        float bil = fbm(vec3(bk * 0.9 - sec * 0.05, rr * 1.3, sec * 0.25 + bAge * 0.1));
        float den = exp(-rr * rr * (0.8 + 0.6 * bil)) * (0.45 + 0.9 * bil);
        den *= exp(-bAge / 11.0) * mix(0.85, 0.3, bClimb) * smoothstep(0.0, 0.35, bAge);
        over(mix(uSmoke, uSmokeHigh, bClimb) * (0.7 + 0.45 * bil), den * 0.8);
        // high up, the trail is sunlit and glows
        shine(uSmokeHigh, den * bClimb * 0.25);
        // just behind the engine it is still hot
        shine(uMid, exp(-bAge / 0.45) * exp(-rr * rr * 2.0) * 0.45);
      }
    }

    // the flame, and high up its huge sunlit bell
    float burn = uBurn.x + uBurn.y;
    if (burn > 0.0) {
      vec2 p = toLocal(px, uRk.xy, uRk.z, L);
      float above = smoothstep(-1.0, 2.0, length(px - uC) - uR); // no flame inside the planet
      float tail = uBurn.w > 0.5 ? -0.56 : -0.11;
      float b = tail - p.x;
      float alt = uBurn.z;
      float s2 = uBurn.y / max(burn, 1e-4);
      vec3 cCore = mix(uCore, uCore2, s2);
      vec3 cMid = mix(uMid, uMid2, s2);
      vec3 cEnd = mix(uEnd, uEnd2, s2);
      if (b > -0.1 && b < 9.0) {
        float bb = max(b, 0.0);
        float len = mix(1.3, 3.2, alt) * mix(1.0, 0.7, s2);
        float hw = 0.06 + bb * mix(0.08, 0.5, alt * alt);
        float ac = p.y / hw;
        float fl = 0.75 + 0.5 * noise(vec3(b * 7.0 - sec * 24.0, p.y * 9.0, sec * 3.0));
        float body = exp(-ac * ac * 1.6) * exp(-bb / len) * smoothstep(-0.05, 0.02, b) * fl;
        float core = exp(-bb / 0.22) * exp(-ac * ac * 5.0) * smoothstep(-0.04, 0.0, b);
        float diamonds = (1.0 - smoothstep(0.15, 0.45, alt)) * pow(0.5 + 0.5 * cos(b * 30.0), 6.0) * exp(-bb / 0.7) * exp(-ac * ac * 6.0) * step(0.0, b);
        float tt = clamp(bb / len, 0.0, 1.0);
        vec3 c = mix(mix(cCore, cMid, smoothstep(0.0, 0.25, tt)), cEnd, smoothstep(0.25, 0.85, tt));
        shine(c, body * burn * 1.1 * above);
        shine(cCore, (core * 1.6 + diamonds * 0.9) * burn * above);
        float jel = alt * alt * burn;
        if (jel > 0.01) {
          float jw = 0.2 + bb * 1.2;
          float ja = p.y / jw;
          float sh = 0.6 + 0.6 * fbm(vec3(bb * 1.5 - sec * 0.8, p.y * 1.5, sec * 0.2));
          float J = exp(-ja * ja * 1.2) * exp(-bb / (4.0 * alt + 0.5)) * smoothstep(0.0, 0.8, b) * sh;
          float edge = (abs(ja) - 0.95) / 0.14;
          J += exp(-edge * edge) * exp(-bb / 3.0) * 0.5 * smoothstep(0.0, 0.8, b);
          shine(uJelly, J * 0.32 * jel * above);
        }
      }
      float dn = length(p - vec2(tail, 0.0));
      shine(cMid, exp(-dn / 0.35) * 0.35 * burn * above);
    }

    // the spent parts, behind the rocket
    if (uDrop1.w > 0.0) {
      vec2 p = toLocal(px, uDrop1.xy, uDrop1.z, L) + vec2(-0.28, 0.0);
      stage1(p, aa, sideLight(uDrop1.z), uDrop1.w);
    }
    if (uFairA.w > 0.0) {
      fairing(toLocal(px, uFairA.xy, uFairA.z, L) + vec2(0.34, 0.0), aa, sideLight(uFairA.z), uFairA.w, 1.0);
      fairing(toLocal(px, uFairB.xy, uFairB.z, L) + vec2(0.34, 0.0), aa, sideLight(uFairB.z), uFairB.w, -1.0);
    }
    if (uDrop2.w > 0.0) {
      vec2 p = toLocal(px, uDrop2.xy, uDrop2.z, L);
      stage2(p, aa, sideLight(uDrop2.z), uDrop2.w, 1.0);
    }

    // the rocket, or once free, the satellite
    {
      vec2 p = toLocal(px, uRk.xy, uRk.z, L);
      float side = sideLight(uRk.z);
      if (dot(p, p) < 2.0) {
        if (uParts.y < 0.5) {
          stage2(p, aa, side, 1.0, 1.0 - uBurn.w);
          if (uBurn.w > 0.5) stage1(p, aa, side, 1.0);
          payload(p, aa, side, 1.0);
          if (uParts.x > 0.5) fairing(p, aa, side, 1.0, 0.0);
        } else {
          float open = uParts.z;
          for (int i = 0; i < 2; i++) {
            float sg = i == 0 ? 1.0 : -1.0;
            float yy = p.y * sg;
            float reach = 0.075 + 0.85 * open;
            float pan = box(vec2(p.x, yy), vec2(0.19, 0.075), vec2(0.31, reach), aa) * step(0.01, open);
            vec2 gcell = fract(vec2(p.x, yy) * L / vec2(4.0, 5.0));
            float grid = step(0.82, max(gcell.x, gcell.y));
            vec3 pc = mix(uPanel, uMetal, grid * 0.7);
            float gx = (yy - 0.075) / (0.85 * open + 1e-3) - uParts.w;
            float gl = exp(-gx * gx / 0.01) * step(0.01, open);
            over(pc * (0.8 + 0.5 * max(side * sg, 0.0)), pan);
            shine(vec3(1.0), gl * pan * 0.9);
          }
          payload(p, aa, side, 1.0);
          float blink = step(0.85, 0.5 + 0.5 * sin(sec * 3.0));
          float db = length(p - vec2(0.35, 0.0)) * L;
          shine(vec3(1.0, 0.35, 0.3), blink * exp(-db * db / 2.0) * 1.2);
        }
      }
    }

    if (uFlash.z > 0.0) {
      float d = length(px - uFlash.xy);
      float s = uFlash.w;
      shine(uCore, uFlash.z * (exp(-d * d / (s * s)) * 2.0 + exp(-d / (s * 3.0)) * 0.6));
    }

    alpha *= uAlpha;
    col *= uAlpha;
    if (max(alpha, max(col.r, max(col.g, col.b))) < 0.002) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

type Flight = { key: string; r: Float64Array; a: Float64Array };
type State = { mat: THREE.ShaderMaterial; dark: boolean | null; flight: Flight | null };

const COLOURS: [string, keyof Ink][] = [
  ["uHull", "hull"],
  ["uBand", "band"],
  ["uMetal", "metal"],
  ["uGold", "gold"],
  ["uPanel", "panel"],
  ["uCore", "core"],
  ["uMid", "mid"],
  ["uEnd", "end"],
  ["uCore2", "core2"],
  ["uMid2", "mid2"],
  ["uEnd2", "end2"],
  ["uJelly", "jelly"],
  ["uSmoke", "smoke"],
  ["uSmokeHigh", "smokeHigh"],
  ["uAir", "air"],
  ["uDuskAir", "duskAir"],
  ["uOrbitCol", "orbit"],
  ["uStar", "star"],
];

function setup(_rand: () => number, { THREE: T, scene }: Space): State {
  const v4 = () => ({ value: new T.Vector4() });
  const uniforms: Record<string, { value: unknown }> = {
    uRes: { value: new T.Vector2(1, 1) },
    uDpr: { value: 1 },
    uSec: { value: 0 },
    uAlpha: { value: 0 },
    uLight: { value: 0 },
    uC: { value: new T.Vector2() },
    uR: { value: 1 },
    uSunDir: { value: new T.Vector3(-0.75, 0.3, 0.6).normalize() },
    uPath: { value: Array.from({ length: N }, () => new T.Vector4()) },
    uN: { value: 0 },
    uRk: v4(),
    uBurn: v4(),
    uParts: v4(),
    uDrop1: v4(),
    uFairA: v4(),
    uFairB: v4(),
    uDrop2: v4(),
    uFlash: v4(),
    uPad: v4(),
    uUp: { value: new T.Vector2(0, -1) },
    uOrbit: v4(),
  };
  for (const [name] of COLOURS) uniforms[name] = { value: new T.Color() };
  const mat = new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    premultipliedAlpha: true,
    blending: T.NormalBlending,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return { mat, dark: null, flight: null };
}

function paintTheme(s: State, dark: boolean) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  s.mat.uniforms.uLight.value = dark ? 0 : 1;
  for (const [name, key] of COLOURS) s.mat.uniforms[name].value.set(ink[key]);
}

// how hard the engines push: each stage harder as it empties, with a moment's coast between them
const thrust = (x: number) => 0.55 * phase(x, LIFT, SEP) ** 0.45 + 0.45 * phase(x, SEP + 0.015, CUT) ** 0.8;

// Fly the rocket step by step from the pad (radius base, angle a0 round the Earth): straight up at first,
// then pitching over (a gravity turn) until it flies level at the cut, then round its orbit at the speed it
// had. Speed only ever grows. The pitch program is picked so it reaches orbit height (top) right at the cut
// and angle aEnd by the end. Returns its radius and angle at each step.
function fly(key: string, base: number, top: number, a0: number, aEnd: number): Flight {
  const dt = MS / 1000 / STEPS;
  const r = new Float64Array(STEPS + 1);
  const a = new Float64Array(STEPS + 1);
  const run = (m: number) => {
    const climb = (x: number) => (x >= CUT ? 0 : (Math.PI / 2) * (1 - phase(x, LIFT, CUT)) ** m);
    let up = 0;
    for (let i = 0; i < STEPS; i++) {
      const x = (i + 0.5) / STEPS;
      up += thrust(x) * Math.sin(climb(x)) * dt;
    }
    const V = top / up;
    r[0] = base;
    a[0] = a0;
    for (let i = 0; i < STEPS; i++) {
      const x = (i + 0.5) / STEPS;
      const v = V * thrust(x);
      const g = climb(x);
      r[i + 1] = r[i] + v * Math.sin(g) * dt;
      a[i + 1] = a[i] + (v * Math.cos(g) * dt) / r[i + 1];
    }
    return a[STEPS];
  };
  let lo = 0.05;
  let hi = 6;
  for (let k = 0; k < 24; k++) {
    const m = (lo + hi) / 2;
    if (run(m) > aEnd) hi = m;
    else lo = m;
  }
  run((lo + hi) / 2);
  return { key, r, a };
}

const bump = (t: number, a: number, b: number) =>
  smooth(phase(t, a, (a + b) / 2)) * (1 - smooth(phase(t, (a + b) / 2, b)));

function frame(t: number, st: Stage, s: State) {
  const { w, h } = st;
  if (s.dark !== st.dark) paintTheme(s, st.dark);
  const u = s.mat.uniforms;
  const secOf = (x: number) => (x * MS) / 1000;
  u.uRes.value.set(w, h);
  u.uDpr.value = Math.min(2, window.devicePixelRatio || 1);
  u.uSec.value = secOf(t);
  u.uAlpha.value = fade(t, MS);

  const R = Math.max(w, h) * 0.75;
  const C = { x: w * 0.5, y: h + R * 0.9 };
  const top = Math.min(h * 0.5, w * 0.55); // the orbit's height above the ground
  const L = Math.max(22, Math.min(54, Math.min(w, h) * 0.045));
  const lift = 0.56 * L; // the rocket stands on its engines
  const a0 = Math.asin((-0.2 * w) / R); // the pad's angle round the Earth: 30% of the way across
  const aEnd = Math.asin(Math.min(0.95, (0.6 * w) / (R + lift + top))); // off the right edge by the end
  u.uC.value.set(C.x, C.y);
  u.uR.value = R;

  // where the rocket is at progress x
  const key = `${w}x${h}`;
  if (s.flight?.key !== key) s.flight = fly(key, R + lift, top, a0, aEnd);
  const fl = s.flight;
  const look = (arr: Float64Array, x: number) => {
    const f = Math.max(0, Math.min(1, x)) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(f));
    return lerp(arr[i], arr[i + 1], f - i);
  };
  const where = (x: number) => {
    const r = look(fl.r, x);
    const ang = look(fl.a, x);
    return { x: C.x + r * Math.sin(ang), y: C.y - r * Math.cos(ang), climb: (r - R - lift) / top, ang };
  };
  const dx = 1 / STEPS;
  const upAng = Math.atan2(-Math.cos(a0), Math.sin(a0));
  const heading = (x: number) => {
    if (x < LIFT + dx) return upAng;
    const p = where(x - dx);
    const q = where(x + dx);
    return Math.atan2(q.y - p.y, q.x - p.x);
  };
  // speed in px a second at x
  const vel = (x: number) => {
    const p = where(x - dx);
    const q = where(x + dx);
    const dt = secOf(2 * dx);
    return { x: (q.x - p.x) / dt, y: (q.y - p.y) / dt };
  };

  const now = where(t);
  const hd = heading(t);
  u.uRk.value.set(now.x, now.y, hd, L);
  const fx = Math.cos(hd);
  const fy = Math.sin(hd);

  // flames
  const burn1 = t > IGN && t < SEP ? smooth(phase(t, IGN, IGN + 0.015)) : 0;
  const burn2 = smooth(phase(t, SEP + 0.015, SEP + 0.025)) * (1 - smooth(phase(t, CUT - 0.006, CUT)));
  u.uBurn.value.set(burn1, burn2, now.climb, t < SEP ? 1 : 0);
  // panels open from just after the cut; a glint runs across them once open
  const open = smooth(phase(t, CUT + 0.03, CUT + 0.14));
  u.uParts.value.set(t < FAIR ? 1 : 0, t >= CUT ? 1 : 0, open, lerp(-0.3, 1.3, phase(t, CUT + 0.16, CUT + 0.24)));

  // the smoke trail, from lift-off to the rocket (or to the cut); old smoke drifts and rises
  if (t > LIFT) {
    const end = Math.min(t, CUT);
    const path = u.uPath.value as THREE.Vector4[];
    for (let k = 0; k < N; k++) {
      const x = lerp(LIFT, end, k / (N - 1));
      const p = where(x);
      const age = secOf(t - x);
      const low = (1 - p.climb) ** 2;
      path[k].set(p.x + age * 7 * low, p.y - age * 2.5 * low, age, p.climb);
    }
    u.uN.value = N;
  } else u.uN.value = 0;

  // the spent first stage: keeps its speed for a moment, falls back and tumbles
  if (t > SEP) {
    const tau = secOf(t - SEP);
    const at = where(SEP);
    const v = vel(SEP);
    const h0 = heading(SEP);
    const back = 0.28 * L;
    const down = {
      x: (C.x - at.x) / Math.hypot(C.x - at.x, C.y - at.y),
      y: (C.y - at.y) / Math.hypot(C.x - at.x, C.y - at.y),
    };
    const fall = 0.5 * 0.06 * L * tau * tau;
    u.uDrop1.value.set(
      at.x - Math.cos(h0) * back + v.x * tau * 0.55 + down.x * fall,
      at.y - Math.sin(h0) * back + v.y * tau * 0.55 + down.y * fall,
      h0 + tau * 0.55,
      1 - smooth(phase(tau, 2.5, 6)),
    );
  } else u.uDrop1.value.set(0, 0, 0, 0);

  // the fairing halves spin off to either side
  if (t > FAIR) {
    const tau = secOf(t - FAIR);
    const at = where(FAIR);
    const v = vel(FAIR);
    const h0 = heading(FAIR);
    const sx = -Math.sin(h0);
    const sy = Math.cos(h0);
    const fade2 = 1 - smooth(phase(tau, 1.5, 4.5));
    const half = (sg: number, vec: THREE.Vector4) =>
      vec.set(
        at.x + Math.cos(h0) * 0.34 * L + v.x * tau * 0.85 + sx * sg * tau * 0.45 * L,
        at.y + Math.sin(h0) * 0.34 * L + v.y * tau * 0.85 + sy * sg * tau * 0.45 * L,
        h0 + sg * tau * 0.9,
        fade2,
      );
    half(1, u.uFairA.value);
    half(-1, u.uFairB.value);
  } else {
    u.uFairA.value.set(0, 0, 0, 0);
    u.uFairB.value.set(0, 0, 0, 0);
  }

  // the spent second stage drifts back from the satellite, turning slowly
  if (t > CUT) {
    const tau = secOf(t - CUT);
    const back = (0.1 + tau * 0.12) * L;
    u.uDrop2.value.set(now.x - fx * back, now.y - fy * back, hd + tau * 0.22, 1 - smooth(phase(tau, 3, 7)));
  } else u.uDrop2.value.set(0, 0, 0, 0);

  // flashes: ignition on the pad, the stage dropping, the fairing splitting
  const pad = { x: C.x + R * Math.sin(a0), y: C.y - R * Math.cos(a0) }; // on the ground
  const f1 = bump(t, IGN - 0.004, IGN + 0.03);
  const f2 = bump(t, SEP - 0.002, SEP + 0.02);
  const f3 = bump(t, FAIR - 0.002, FAIR + 0.012);
  const fs = where(SEP);
  const ff = where(FAIR);
  if (f1 > 0) u.uFlash.value.set(pad.x, pad.y, f1 * 1.2, L * 0.5);
  else if (f2 > 0)
    u.uFlash.value.set(
      fs.x - Math.cos(heading(SEP)) * 0.06 * L,
      fs.y - Math.sin(heading(SEP)) * 0.06 * L,
      f2,
      L * 0.25,
    );
  else if (f3 > 0)
    u.uFlash.value.set(
      ff.x + Math.cos(heading(FAIR)) * 0.3 * L,
      ff.y + Math.sin(heading(FAIR)) * 0.3 * L,
      f3 * 0.6,
      L * 0.2,
    );
  else u.uFlash.value.set(0, 0, 0, 1);

  // the launch cloud
  const cloud = smooth(phase(t, IGN - 0.004, IGN + 0.03)) * (1 - smooth(phase(t, IGN + 0.15, IGN + 0.42)));
  u.uPad.value.set(pad.x, pad.y, phase(t, IGN, IGN + 0.35), cloud);
  u.uUp.value.set(Math.sin(a0), -Math.cos(a0));

  // the orbit draws itself ahead of the satellite once it is there
  u.uOrbit.value.set(
    R + lift + top,
    now.ang,
    smooth(phase(t, CUT, CUT + 0.18)),
    smooth(phase(t, CUT - 0.02, CUT + 0.06)),
  );
}

export const rocket = cosmicEvent<State>({
  id: "rocket",
  name: "Rocket to orbit",
  about:
    "A rocket climbs off the curve of the Earth: stage and fairing fall away, its exhaust blooms into a sunlit bell, and a satellite opens its panels in orbit.",
  ms: MS,
  moments: [
    { id: "ignition", about: "The rocket's engines light", at: IGN },
    { id: "liftoff", about: "The rocket lifts off", at: LIFT },
    { id: "staging", about: "The rocket's first stage drops away", at: SEP },
    { id: "fairing", about: "The rocket's nose splits open", at: FAIR },
    { id: "orbit", about: "The satellite reaches orbit", at: CUT },
    { id: "panels", about: "The satellite's solar panels are open", at: CUT + 0.14 },
  ],
  setup,
  frame,
});
