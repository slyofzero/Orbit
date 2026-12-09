// The small simulation behind the "Galaxies collide" event (events/galaxies.ts).
// Two heavy cores on a close parabolic pass, stars that only feel the cores, and some drag so the cores merge.
// It runs once when the event starts and saves every frame in 3D, so the event can be paused and scrubbed.
import { TAU } from "@/components/background/cosmos/paint";

export const GALAXY_FRAMES = 400;
const T_END = 30; // simulated time units: long enough for the cores to merge by about the middle
const STEPS_PER_FRAME = 6;
const EPS2 = 0.04; // softening, so close passes don't fling stars away
const DRAG = 0.2;

export type GalaxySim = {
  /** stars in all */
  n: number;
  /** stars in the first galaxy (the rest are the second) */
  per: number;
  /** star positions, frame by frame: [frame][star][x, y, z] */
  pos: Float32Array;
  /** the two cores, frame by frame: [frame][core][x, y, z] */
  cores: Float32Array;
  /** 1 near a core (older, warmer stars) to 0 at the rim */
  warm: Float32Array;
};

export function simulateGalaxies(rand: () => number, per: number): GalaxySim {
  const n = per * 2;
  // the cores on a parabola that passes close (q = 0.9)
  const q = 0.9;
  const p = 2 * q;
  const f0 = -0.7 * Math.PI;
  const r0 = p / (1 + Math.cos(f0));
  const k = Math.sqrt(2 / p);
  const vr = k * Math.sin(f0);
  const vt = k * (1 + Math.cos(f0));
  const rel = [r0 * Math.cos(f0), r0 * Math.sin(f0), 0];
  const vrel = [vr * Math.cos(f0) - vt * Math.sin(f0), vr * Math.sin(f0) + vt * Math.cos(f0), 0];
  const cp = [rel.map((x) => -x / 2), rel.map((x) => x / 2)];
  const cv = [vrel.map((x) => -x / 2), vrel.map((x) => x / 2)];

  const pos = new Float64Array(n * 3);
  const vel = new Float64Array(n * 3);
  const warm = new Float32Array(n);
  // disk tilts: [inclination, node, spin]: one turning with the orbit (long tails), one steeply tilted
  const disks: [number, number, number][] = [
    [0.35, 0.3, 1],
    [1.05, 1.9, 1],
  ];
  for (let i = 0; i < n; i++) {
    const g = i < per ? 0 : 1;
    const [inc, node, spin] = disks[g];
    const r = 0.12 + 0.95 * Math.sqrt(rand());
    const th = rand() * TAU;
    const vc = Math.sqrt((r * r) / (r * r + EPS2) ** 1.5);
    let x = r * Math.cos(th);
    let y = r * Math.sin(th);
    let z = (rand() - 0.5) * 0.04;
    let vx = -spin * vc * Math.sin(th);
    let vy = spin * vc * Math.cos(th);
    let vz = 0;
    // tilt about x, then turn about z
    [y, z] = [y * Math.cos(inc) - z * Math.sin(inc), y * Math.sin(inc) + z * Math.cos(inc)];
    [vy, vz] = [vy * Math.cos(inc) - vz * Math.sin(inc), vy * Math.sin(inc) + vz * Math.cos(inc)];
    [x, y] = [x * Math.cos(node) - y * Math.sin(node), x * Math.sin(node) + y * Math.cos(node)];
    [vx, vy] = [vx * Math.cos(node) - vy * Math.sin(node), vx * Math.sin(node) + vy * Math.cos(node)];
    pos.set([cp[g][0] + x, cp[g][1] + y, cp[g][2] + z], i * 3);
    vel.set([cv[g][0] + vx, cv[g][1] + vy, cv[g][2] + vz], i * 3);
    warm[i] = 1 - (r - 0.12) / 0.95; // inner stars are older and warmer
  }

  const out = new Float32Array(GALAXY_FRAMES * n * 3);
  const cores = new Float32Array(GALAXY_FRAMES * 6);
  const dt = T_END / (GALAXY_FRAMES * STEPS_PER_FRAME);
  for (let f = 0; f < GALAXY_FRAMES; f++) {
    out.set(pos, f * n * 3);
    cores.set([...cp[0], ...cp[1]], f * 6);
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      // cores pull on each other, with drag once they are close
      const d = [0, 1, 2].map((j) => cp[1][j] - cp[0][j]);
      const r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      const inv = 1 / (r2 + EPS2) ** 1.5;
      const drag = DRAG * Math.exp(-Math.sqrt(r2) / 1.5);
      for (let j = 0; j < 3; j++) {
        const dv = cv[1][j] - cv[0][j];
        cv[0][j] += (d[j] * inv + drag * dv * 0.5) * dt;
        cv[1][j] += (-d[j] * inv - drag * dv * 0.5) * dt;
      }
      for (let c = 0; c < 2; c++) for (let j = 0; j < 3; j++) cp[c][j] += cv[c][j] * dt;
      // stars feel both cores
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        let ax = 0;
        let ay = 0;
        let az = 0;
        for (let c = 0; c < 2; c++) {
          const dx = cp[c][0] - pos[o];
          const dy = cp[c][1] - pos[o + 1];
          const dz = cp[c][2] - pos[o + 2];
          const q2 = dx * dx + dy * dy + dz * dz + EPS2;
          const iv = 1 / (q2 * Math.sqrt(q2));
          ax += dx * iv;
          ay += dy * iv;
          az += dz * iv;
        }
        vel[o] += ax * dt;
        vel[o + 1] += ay * dt;
        vel[o + 2] += az * dt;
        pos[o] += vel[o] * dt;
        pos[o + 1] += vel[o + 1] * dt;
        pos[o + 2] += vel[o + 2] * dt;
      }
    }
  }
  return { n, per, pos: out, cores, warm };
}

/** Where frame-progress t (0..1) falls between two saved frames. */
export function galaxyFrame(t: number) {
  const ff = Math.min(1, Math.max(0, t)) * (GALAXY_FRAMES - 1);
  const f0 = Math.floor(ff);
  return { f0, f1: Math.min(GALAXY_FRAMES - 1, f0 + 1), k: ff - f0 };
}
