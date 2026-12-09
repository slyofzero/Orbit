import { STARS } from "@/components/companion/scenes/types";

/* Deep space (Nova the astronaut). Far off at the top, a black hole: a dark
   shadow with no outline ring, its accretion disk crossing in front and bent by
   its gravity up over the top and under the bottom, the left side brighter (it
   spins towards us). Faint nebula clouds and twinkling stars. Low down, Nova's space shuttle
   floats nose-right with its engines idling, nav lights blinking and a thruster
   puffing now and then; a tether runs from its airlock down to Nova. At the very
   bottom, the curved edge of Earth with its thin blue atmosphere. The shuttle and
   tether sit a fixed number of pixels above the bottom, like Nova, so they line
   up at any rail height. */

// stars behind the black hole, smeared into short arcs by its gravity: [radius, from deg, to deg]
const LENSED: [number, number, number][] = [
  [28, 200, 220],
  [31, 300, 316],
  [29, 35, 48],
  [33, 140, 151],
];

// hot knots of gas whipping round the lensed ring: [radius, seconds per turn, start deg]
const KNOTS: [number, number, number][] = [
  [20, 1.6, 0],
  [21.5, 2.3, 140],
  [19, 3.1, 250],
];

// debris streaking round the hole on wider orbits: [radius, seconds per turn, dash]
const DEBRIS: [number, number, number][] = [
  [25, 2.8, 4],
  [27.5, 4.2, 6],
  [30, 6, 3],
];

// flares that flash on the ring: [angle deg, delay s]
const FLARES: [number, number][] = [
  [-60, 0],
  [200, 1.7],
  [-130, 3.1],
  [20, 4.4],
];

// the lensed far side of the disk: thick crescents hugging the shadow (r 17) over the top and under the bottom
const LENS_TOP = "M26 41A24 23 0 0 1 74 41L67 41A17 17 0 0 0 33 41Z";
const LENS_LOW = "M28 39A22 21 0 0 0 72 39L67 39A17 17 0 0 1 33 39Z";

const arc = (r: number, from: number, to: number) => {
  const p = (d: number) => `${50 + r * Math.cos((d * Math.PI) / 180)} ${40 + r * Math.sin((d * Math.PI) / 180)}`;
  return `M${p(from)}A${r} ${r} 0 0 1 ${p(to)}`;
};

const at = (r: number, d: number) => ({
  cx: 50 + r * Math.cos((d * Math.PI) / 180),
  cy: 40 + r * Math.sin((d * Math.PI) / 180),
});

const BlackHole = () => (
  <svg className="bh" viewBox="0 0 100 80" aria-hidden="true">
    <defs>
      <radialGradient id="spc-halo">
        <stop offset="0.3" stopColor="var(--spc-disk-hot)" stopOpacity="0.6" />
        <stop offset="0.6" stopColor="var(--spc-disk-warm)" stopOpacity="0.2" />
        <stop offset="1" stopColor="var(--spc-disk-warm)" stopOpacity="0" />
      </radialGradient>
      {/* the lensed ring: white-hot on top, deep red underneath */}
      <linearGradient id="spc-ring" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--spc-disk-white)" />
        <stop offset="0.35" stopColor="var(--spc-disk-hot)" />
        <stop offset="0.75" stopColor="var(--spc-disk-warm)" />
        <stop offset="1" stopColor="var(--spc-disk-cool)" />
      </linearGradient>
      {/* the lensed arc under the shadow: hot next to it, deep red further out */}
      <linearGradient id="spc-ring-low" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--spc-disk-hot)" />
        <stop offset="0.6" stopColor="var(--spc-disk-warm)" />
        <stop offset="1" stopColor="var(--spc-disk-cool)" />
      </linearGradient>
      {/* the disk fades out at both ends and is brighter on the left */}
      <linearGradient id="spc-disk" x1="0" x2="1">
        <stop offset="0" stopColor="var(--spc-disk-warm)" stopOpacity="0" />
        <stop offset="0.2" stopColor="var(--spc-disk-hot)" />
        <stop offset="0.4" stopColor="var(--spc-disk-white)" />
        <stop offset="0.7" stopColor="var(--spc-disk-hot)" />
        <stop offset="0.88" stopColor="var(--spc-disk-cool)" />
        <stop offset="1" stopColor="var(--spc-disk-cool)" stopOpacity="0" />
      </linearGradient>
      {/* the jets: bright at the hole, fading out into space */}
      <linearGradient id="spc-jet-up" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="var(--spc-jet)" />
        <stop offset="1" stopColor="var(--spc-jet)" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="spc-jet-down" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--spc-jet)" />
        <stop offset="1" stopColor="var(--spc-jet)" stopOpacity="0" />
      </linearGradient>
      <filter id="spc-blur" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.4" />
      </filter>
      <filter id="spc-blur-s" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="0.6" />
      </filter>
    </defs>
    <circle className="bh-halo" cx="50" cy="40" r="44" fill="url(#spc-halo)" />
    {/* jets of plasma blasting out of both poles */}
    <g className="bh-jets" filter="url(#spc-blur-s)">
      <path d="M48.6 40L50 -18L51.4 40Z" fill="url(#spc-jet-up)" />
      <path d="M48.6 40L50 98L51.4 40Z" fill="url(#spc-jet-down)" />
    </g>
    {LENSED.map(([r, f, t], i) => (
      <path key={i} className="bh-lensed" d={arc(r, f, t)} style={{ animationDelay: `${-i * 1.3}s` }} />
    ))}
    {DEBRIS.map(([r, s, d], i) => (
      <circle
        key={i}
        className="bh-debris"
        cx="50"
        cy="40"
        r={r}
        style={{ animationDuration: `${s}s`, strokeDasharray: `${d} ${2 * Math.PI * r - d}` }}
      />
    ))}
    {/* the far side of the disk, bent by gravity up over the top of the shadow and under the bottom;
        no outline ring: the shadow's edge is just where the light stops */}
    <path className="bh-glow" d={LENS_TOP} fill="url(#spc-ring)" filter="url(#spc-blur)" />
    <path className="bh-glow" d={LENS_LOW} fill="url(#spc-ring-low)" filter="url(#spc-blur)" />
    <path d={LENS_TOP} fill="url(#spc-ring)" filter="url(#spc-blur-s)" />
    <path d={LENS_LOW} fill="url(#spc-ring-low)" filter="url(#spc-blur-s)" />
    {KNOTS.map(([r, s, d], i) => (
      <circle
        key={i}
        className="bh-spin"
        cx="50"
        cy="40"
        r={r}
        style={{
          animationDuration: `${s}s`,
          strokeDasharray: `5 ${2 * Math.PI * r - 5}`,
          animationDelay: `${(-s * d) / 360}s`,
        }}
      />
    ))}
    {FLARES.map(([d, t], i) => (
      <circle key={i} className="bh-flare" {...at(20.5, d)} r="2.4" style={{ animationDelay: `${t}s` }} />
    ))}
    {/* the event horizon's shadow */}
    <circle cx="50" cy="40" r="17" fill="var(--spc-hole)" />
    {/* the near side of the disk: a band, fat in the middle, crossing in front of the shadow */}
    <path
      className="bh-disk-glow"
      d="M6 41C26 36.2 74 36.2 94 41C74 46.4 26 46.4 6 41Z"
      fill="url(#spc-disk)"
      filter="url(#spc-blur)"
    />
    <path className="bh-disk" d="M6 41C26 37.4 74 37.4 94 41C74 45.2 26 45.2 6 41Z" fill="url(#spc-disk)" />
    <path className="bh-swirl" d="M8 41C28 39.8 72 39.8 92 41" />
    <path className="bh-swirl s2" d="M10 41.6C30 43 70 43 90 41.6" />
  </svg>
);

// one copy of the continents, x 0 to 100; drawn twice side by side so it can turn forever
const LAND = [
  "M2 40c6-4 14-3 17 1s-1 9 3 14-2 12-9 11-6-9-10-12-5-11-1-14z",
  "M34 33c7-3 16 0 18 5s-4 6-2 10 9 6 7 11-13 5-18-1-3-9-7-12 0-9 2-13z",
  "M66 42c5-4 13-3 15 2s7 4 6 9-10 6-15 4-9-4-9-9 1-4 3-6z",
  "M88 30c3-1 6 0 7 2s-2 4-4 4-5-3-3-6z",
];
const CLOUDS = [
  "M0 35c4-2 9-2 14 0s4 3-1 3-9 0-13-3z",
  "M20 46c5-3 13-2 19 0s2 4-4 3-13 1-15-3z",
  "M44 29c3-1 9-1 13 0s1 3-4 3-10 0-9-3z",
  "M56 57c6-3 14-2 21 0s1 4-6 3-15 1-15-3z",
  "M78 38c4-2 10-2 15 0s2 3-3 3-11 1-12-3z",
  "M8 62c4-2 8-1 11 1s-1 3-5 2-7 0-6-3z",
  "M64 33c2-1 5-1 7 0s0 2-3 2-5 0-4-2z",
];

const Earth = () => (
  <svg className="earth" viewBox="0 0 100 80" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <clipPath id="spc-globe">
        <circle cx="50" cy="150" r="125" />
      </clipPath>
      <radialGradient id="spc-ocean" cx="0.3" cy="0.02" r="0.6">
        <stop offset="0" stopColor="#5fb8ff" />
        <stop offset="0.25" stopColor="#1f6fd1" />
        <stop offset="1" stopColor="#082052" />
      </radialGradient>
      {/* sunlight from the upper left, night falling on the right */}
      <linearGradient id="spc-night" x1="0" x2="1" y1="0" y2="0.4">
        <stop offset="0.35" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#020617" stopOpacity="0.7" />
      </linearGradient>
      <filter id="spc-cloud-blur" x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="0.5" />
      </filter>
      <filter id="spc-air-blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.8" />
      </filter>
    </defs>
    {/* atmosphere glow above the horizon */}
    <circle
      cx="50"
      cy="150"
      r="129"
      fill="none"
      stroke="var(--spc-air-far)"
      strokeWidth="9"
      filter="url(#spc-air-blur)"
    />
    <circle
      cx="50"
      cy="150"
      r="126.5"
      fill="none"
      stroke="var(--spc-air)"
      strokeWidth="3.5"
      filter="url(#spc-air-blur)"
    />
    <g clipPath="url(#spc-globe)">
      <rect x="0" y="0" width="100" height="80" fill="url(#spc-ocean)" />
      <g className="earth-land">
        {[0, 100].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            {LAND.map((d, i) => (
              <path key={i} d={d} className={i % 2 ? "land dry" : "land"} />
            ))}
          </g>
        ))}
      </g>
      <g className="earth-clouds">
        {[0, 100].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            {CLOUDS.map((d, i) => (
              <path key={i} d={d} filter="url(#spc-cloud-blur)" />
            ))}
          </g>
        ))}
      </g>
      <rect x="0" y="0" width="100" height="80" fill="url(#spc-night)" />
    </g>
    {/* the thin bright rim of air right on the horizon */}
    <circle cx="50" cy="150" r="125.2" fill="none" stroke="#bfe8ff" strokeWidth="0.7" opacity="0.9" />
  </svg>
);

const Shuttle = () => (
  <svg className="shuttle" viewBox="0 0 100 40" aria-hidden="true">
    <defs>
      <clipPath id="spc-hull">
        <path d="M10 15H70C80 15 88 17 94 21C96.5 22.6 96.5 24.4 94 26C88 28.5 80 29 70 29H10Z" />
      </clipPath>
      <radialGradient id="spc-flame" cx="1" cy="0.5" r="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.35" stopColor="#8fd3ff" />
        <stop offset="1" stopColor="#3a86ff" stopOpacity="0" />
      </radialGradient>
    </defs>
    {/* engine glow */}
    <ellipse className="flame f1" cx="1" cy="19" rx="6" ry="2.2" fill="url(#spc-flame)" />
    <ellipse className="flame f2" cx="1" cy="23.5" rx="6" ry="2.2" fill="url(#spc-flame)" />
    <ellipse className="flame f3" cx="2" cy="27" rx="5" ry="1.8" fill="url(#spc-flame)" />
    {/* far wing, seen a little from above */}
    <path className="wing" d="M24 27H54L64 28.5L44 36H22Z" />
    <path d="M54 27L64 28.5L44 36" fill="none" stroke="var(--spc-tile)" strokeWidth="1.4" strokeLinejoin="round" />
    {/* tail fin */}
    <path className="hull" d="M10 15L4 2.5H9.5L24 15Z" />
    <path d="M4 2.5H9.5L11 5.5H5.5Z" fill="var(--spc-tile)" />
    {/* main engines */}
    <path
      d="M7 17H10V21H7L5 20.5V17.5Z M7 21.5H10V25.5H7L5 25V22Z M8 25.5H10V28.5H8L6.5 28V26Z"
      fill="var(--spc-engine)"
    />
    {/* fuselage */}
    <path className="hull" d="M10 15H70C80 15 88 17 94 21C96.5 22.6 96.5 24.4 94 26C88 28.5 80 29 70 29H10Z" />
    <g clipPath="url(#spc-hull)">
      <rect x="0" y="25.6" width="100" height="5" fill="var(--spc-tile)" />
      <path d="M86 15C94 18 98 22 96 30H88C91 25 90 20 86 15Z" fill="var(--spc-tile)" />
    </g>
    {/* OMS pod */}
    <path className="hull" d="M8 14.5C8 12 12 11 20 11.5C24 11.8 26 13.5 26 15H8Z" />
    {/* payload bay doors and seams */}
    <path d="M26 15.6H70M38 15.6V18M50 15.6V18M62 15.6V18" stroke="var(--spc-line)" strokeWidth="0.5" fill="none" />
    {/* airlock hatch, the tether is clipped on here */}
    <circle cx="42" cy="22" r="2" fill="var(--spc-line)" />
    <circle cx="42" cy="22" r="1.2" className="hull" />
    {/* cockpit windows */}
    <path className="window" d="M80 18L84.5 18.6L86 20.6L81 20.4Z M85.5 18.9L88.5 19.9L89.4 21.4L86.8 21Z" />
    {/* nav lights */}
    <circle className="nav red" cx="6.5" cy="3" r="1" />
    <circle className="nav green" cx="44" cy="35.4" r="1" />
    {/* thruster puff at the nose */}
    <circle className="puff" cx="95" cy="19" r="2.4" />
  </svg>
);

export const SpaceScene = () => (
  <>
    <em className="nebula n1" />
    <em className="nebula n2" />
    {STARS.map(([l, t, d], i) => (
      <i
        key={i}
        style={{
          left: `${l}%`,
          top: `${t}%`,
          animationDelay: `${-d * 4}s`,
          animationDuration: `${12 + (i % 5) * 4}s`,
        }}
      />
    ))}
    <u />
    <BlackHole />
    <Earth />
    <span className="dock">
      <svg className="tether" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M42 0C20 30 72 58 50 100" vectorEffect="non-scaling-stroke" />
      </svg>
      <Shuttle />
    </span>
  </>
);
