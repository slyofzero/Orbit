import { STARS } from "@/components/companion/scenes/types";

/* Retro-futurist Paris (Rexy the T-rex): a synthwave evening. Every piece stands
   on one ground line, `bottom: 18%` in paris.css: the striped sun sinking behind
   a far skyline of needles, domes and an arch, the Eiffel Tower in front (lattice,
   neon edge, two holographic rings, a sweeping beacon), and a maglev track.
   Hover cars cross the sky. Below the line: a neon grid floor running forward. */

// the tower's outline, viewBox 0 0 60 196, centre x = 30, ground y = 196. Drawn on
// the real tower's lines: four legs flaring out in concave curves, one wide arch
// between them, the first platform low down, the legs meeting at the second
// platform (with a pointed gap between them), then a long slender spire, the top
// platform, the lantern and the antenna.
const TOWER =
  "M0 196Q9 186 12 169H11V164H14.5Q19 152 20.5 141H19V138H22.5Q27 96 28.5 32H28V28H29V18H29.7V0H30.3V18H31V28H32V32H31.5Q33 96 37.5 138H41V141H39.5Q41 152 45.5 164H49V169H48Q51 186 60 196H47C47 182 38 174 30 174C22 174 13 182 13 196zM23 164Q26 150 30 144Q34 150 37 164z";

// deck lights on the two platforms: [x, y, delay]
const DECK: [number, number, number][] = [
  [21.5, 139.5, 0],
  [25.8, 139.5, 0.6],
  [30, 139.5, 1.2],
  [34.2, 139.5, 0.3],
  [38.5, 139.5, 0.9],
  [13, 166.5, 0.3],
  [19, 166.5, 0.9],
  [25, 166.5, 1.5],
  [30, 166.5, 0.4],
  [35, 166.5, 1.1],
  [41, 166.5, 0.7],
  [47, 166.5, 1.3],
];

// lit windows in the far skyline: [x, y, delay]
const WINDOWS: [number, number, number][] = [
  [1.5, 25, 0.4],
  [21.3, 18, 1.6],
  [21.3, 23, 2.8],
  [29, 26, 0.9],
  [35, 26, 2.2],
  [61.5, 16, 1.3],
  [61.5, 22, 3.1],
  [84, 23, 0.7],
  [88.5, 19, 2.5],
  [92, 25, 1.8],
];

const Car = ({ className }: { className: string }) => (
  <span className={`car ${className}`}>
    <svg viewBox="0 0 24 9" aria-hidden="true">
      <ellipse className="under" cx="12" cy="8" rx="9" ry="1" />
      <path className="hull" d="M2 6.5C2 4.5 5 4 8 4l2-2.5h5L18 4c3 0 4.5 1 4 2.5L20.5 7h-17z" />
      <path className="glass" d="M10.6 2.3h3.9L16.4 4H9z" />
      <rect className="lamp" x="20.4" y="4.6" width="1.6" height="1" rx="0.5" />
    </svg>
  </span>
);

export const ParisScene = () => (
  <>
    {STARS.slice(0, 11).map(([l, t, d], i) => (
      <i key={i} style={{ left: `${l}%`, top: `${t * 0.55}%`, animationDelay: `${d}s` }} />
    ))}
    <em className="planet" />
    <em className="sun" />
    <em className="halo" />

    <svg className="far" viewBox="0 0 100 30" aria-hidden="true">
      <path d="M0 30v-4h100v4zM0 30v-7h4v7zM3.5 19.5V18h13v1.5zM4 30V19.5h12V30h-3.5v-4.5a2.5 2.5 0 0 0-5 0V30zM16 30v-5h4v5zM20 30V14l2-10 2 10v16zM26 30v-6h14v6zM27 24a6 6 0 0 1 12 0zM40 30v-8h6v8zM46 30v-5h14v5zM60 30V12h2V9h2v3h2v18zM72 30V16h2v14zM67 15a6 2 0 0 1 12 0a6 2 0 0 1-12 0zM82 30V20h4v-4h6v4h4v10zM96.5 30V10L98 6l1.5 4v20z" />
      {WINDOWS.map(([x, y, d], i) => (
        <rect key={i} className="win" x={x} y={y} width="1.4" height="0.9" style={{ animationDelay: `${d}s` }} />
      ))}
      <circle className="tip" cx="22" cy="4" r="0.9" />
      <circle className="tip" cx="98" cy="6" r="0.9" style={{ animationDelay: "1.1s" }} />
      <circle className="tip" cx="63" cy="9" r="0.8" style={{ animationDelay: "0.5s" }} />
    </svg>

    <Car className="c1" />
    <Car className="c2" />

    <svg className="eif" viewBox="0 0 60 196" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <defs>
        <pattern id="paris-lattice" width="2.5" height="2.5" patternUnits="userSpaceOnUse">
          <path className="lat" d="M0 0L2.5 2.5M2.5 0L0 2.5" />
        </pattern>
        <linearGradient id="paris-beam">
          <stop offset="0" stopColor="#fff7c0" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff7c0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="ring back r1" d="M21 75A9 2 0 0 1 39 75" />
      <path className="ring back r2" d="M10 152A20 3.6 0 0 1 50 152" />
      <path className="beam" d="M30 1.2L110 -5V7.4z" fill="url(#paris-beam)" />
      <path fillRule="evenodd" className="body" d={TOWER} />
      <path fillRule="evenodd" d={TOWER} fill="url(#paris-lattice)" />
      <path fillRule="evenodd" className="edge" d={TOWER} />
      {DECK.map(([x, y, d], i) => (
        <circle key={i} className="deck" cx={x} cy={y} r="0.55" style={{ animationDelay: `${d}s` }} />
      ))}
      <path className="ring r1" d="M21 75A9 2 0 0 0 39 75" />
      <path className="ring r2" d="M10 152A20 3.6 0 0 0 50 152" />
      <circle className="beacon" cx="30" cy="0.6" r="1" />
    </svg>

    <Car className="c3" />

    <div className="floor" />
    <div className="track" />
    <span className="train" />
    <div className="scan" />
  </>
);
