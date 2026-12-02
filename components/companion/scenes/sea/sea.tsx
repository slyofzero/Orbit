import { STARS } from "@/components/companion/scenes/types";

/* A coral reef with a shipwreck (Blob the jellyfish). At the top, the water's
   surface seen from below, the sun (or moon) shimmering through it and rays of
   light fanning down. Far off, a manta ray glides past; a school of fish crosses
   the other way; tiny comb jellies drift, flashing rainbow lines. Everything on
   the seabed stands on one ground line at `bottom: 18%`: a far reef ridge, a
   sunken sailing ship on the right (broken mast, torn sail, portholes, a hole in
   the hull), kelp swaying at the edges, a treasure chest leaking bubbles, and a
   coral cluster on each side (sea fan, staghorn, tube sponges; brain coral, an
   anemone). Below the line, rippled sand with sunlight dancing on it, a starfish
   and a crab. At night (dark theme) the coral tips, plankton and portholes glow.
   The scene is a size container, so pieces are sized in cqh / cqw. */

// kelp strands: [left %, height cqh, sway s, front?]
const KELP: [number, number, number, boolean][] = [
  [16, 38, 7, false],
  [70, 34, 8.5, false],
  [-3, 56, 6, true],
  [86, 48, 6.8, true],
];

// rising bubbles: [left %, bottom %, size px, delay s, duration s]
const BUBBLES: [number, number, number, number, number][] = [
  [40, 21, 5, 0, 7],
  [42, 21, 3, 1.4, 6],
  [39, 21, 4, 3.1, 7.5],
  [88, 26, 4, 0.6, 8],
  [90, 26, 3, 2.8, 7],
  [64, 30, 6, 1.9, 9],
  [66, 30, 3, 4.6, 8],
  [12, 10, 4, 3.7, 8.5],
  [55, 6, 3, 5.2, 9],
];

const KELP_LEAVES = [108, 96, 84, 72, 60, 48, 36, 24, 12];

const Kelp = () => (
  <svg viewBox="0 0 20 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <path className="kelp-stalk" d="M10 120C5 100 15 82 9 62C4 44 15 26 10 2" />
    {KELP_LEAVES.map((y, i) => (
      <path
        key={y}
        className="kelp-leaf"
        d={
          i % 2
            ? `M${10 + Math.sin(y / 9) * 2} ${y}c6-2 9-8 8.5-13c-4 2-7.5 7-8.5 13z`
            : `M${10 + Math.sin(y / 9) * 2} ${y}c-6-2-9-8-8.5-13c4 2 7.5 7 8.5 13z`
        }
      />
    ))}
    <circle className="kelp-float" cx="10" cy="3" r="2" />
  </svg>
);

const Wreck = () => (
  <svg className="wreck" viewBox="0 0 100 80" aria-hidden="true">
    <g transform="rotate(-6 60 80)">
      {/* rigging, snapped and drifting */}
      <path className="rope" d="M38.6 8L14 46M39.2 8C52 20 62 30 66 38M41 12C48 18 50 24 49 30" />
      {/* main mast, snapped at the top, with the crow's nest */}
      <path className="mast" d="M50 46L38 6" />
      <path className="wood" d="M37.2 3.6L39.8 6.4L38.6 7.6L36.4 6.2Z" />
      <path className="wood" d="M37.8 12.4H44.8L44 15.6H38.6Z" />
      {/* yard and the torn sail hanging off it */}
      <path className="mast thin" d="M28 21.4L56 15" />
      <path
        className="sail"
        d="M30 21.6L55 15.8C55.5 22 56 27 54.4 32.6L51.6 29.6L49.6 34.6L46 30.4L43 36.4L40.2 31.6L36.6 35.4L34.6 30.6C32.4 28 31 25 30 21.6Z"
      />
      <path className="sail-hole" d="M41 24.6L44 23.4L44.6 26.6L42 27.4Z M48.6 21.4L50.4 21L50.6 23.2Z" />
      {/* the stern mast, a broken stump */}
      <path className="mast" d="M83 43.6L84.8 27" />
      <path className="wood" d="M83.6 27.6L84.4 24.4L85.6 26.6L86.4 24.8L86 28Z" />
      {/* bowsprit */}
      <path className="mast thin" d="M15 46.4L1 37.6" />
      {/* hull */}
      <path className="hull" d="M12 47C20 47.5 34 47.4 48 46.4L100 42.6V80H30C21 75 14 63 12 47Z" />
      {[6, 13, 20, 27].map((k) => (
        <path
          key={k}
          className="plank"
          d={`M${12.4 + k * 0.3} ${47 + k}C22 ${47.5 + k} 36 ${47.4 + k} 48 ${46.4 + k}L100 ${42.6 + k}`}
        />
      ))}
      {/* deck rail, broken in the middle */}
      <path className="rail" d="M13.4 43.6C24 44 34 44 44 43.2M58 42.2L100 39.2" />
      {[16, 22, 28, 34, 40, 62, 70, 78, 86, 94].map((x) => (
        <path key={x} className="rail" d={`M${x} ${x < 50 ? 44 - (x - 13) * 0.02 : 42 - (x - 58) * 0.07}v3.4`} />
      ))}
      {/* the hole in the hull */}
      <path className="hole" d="M58 52L63 50L66 54L71 52L73 58L69 63L72 68L64 69L60 64L56 66L57 59Z" />
      {/* portholes (lit at night) */}
      {[
        [28, 54],
        [40, 53.4],
        [82, 50],
        [93, 49.2],
      ].map(([x, y]) => (
        <g key={x}>
          <circle className="port-rim" cx={x} cy={y} r="2.6" />
          <circle className="port" cx={x} cy={y} r="1.7" />
        </g>
      ))}
      {/* weed hanging off the rail and barnacles */}
      <path className="weed" d="M20 44C19 48 21 50 20 54M30 44C31 47 29 49 30.5 52M76 41.6C75 45 77 47 76 50" />
      {[
        [24, 62],
        [26, 64],
        [36, 70],
        [52, 60],
        [80, 64],
        [88, 58],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} className="barnacle" cx={x} cy={y} r="0.9" />
      ))}
    </g>
  </svg>
);

const Manta = () => (
  <span className="manta">
    <svg viewBox="0 0 56 40" aria-hidden="true">
      <path d="M14 20L0 21.4" className="manta-tail" />
      <path d="M50 20C50 16 46 14 40 15C34 8 28 3 20 0C24 8 24 13 22 16C18 17 15 19 14 20C15 21 18 23 22 24C24 27 24 32 20 40C28 37 34 32 40 25C46 26 50 24 50 20Z" />
      <path d="M49 17C53 15 55 16 56 18C54 18 52 18 50 19Z M49 23C53 25 55 24 56 22C54 22 52 22 50 21Z" />
    </svg>
  </span>
);

// a school of small fish, all facing right: [x, y, scale]
const SCHOOL: [number, number, number][] = [
  [4, 12, 0.9],
  [14, 6, 1],
  [16, 17, 0.85],
  [26, 11, 1.1],
  [30, 22, 0.9],
  [38, 4, 0.8],
  [40, 15, 1],
  [50, 9, 0.9],
];

const School = () => (
  <span className="school">
    <svg viewBox="0 0 60 28" aria-hidden="true">
      {SCHOOL.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <g className="fishy" style={{ animationDelay: `${-i * 0.37}s` }}>
            <path className="fish-body" d="M0 0C3-2.4 7.5-2.4 10 0C7.5 2.4 3 2.4 0 0Z M0.6 0L-3 -2.4V2.4Z" />
            <path className="fish-shine" d="M2.4 -0.4C4 -1.2 6 -1.2 8 -0.4" />
            <circle className="fish-eye" cx="8" cy="-0.4" r="0.5" />
          </g>
        </g>
      ))}
    </svg>
  </span>
);

const ReefFish = ({ kind }: { kind: "stripe" | "yellow" }) => (
  <span className={`reef-fish ${kind}`}>
    <svg viewBox="-4 -6 20 12" aria-hidden="true">
      {kind === "stripe" ? (
        <>
          <path className="rf-body" d="M0 0C3-4.6 9-4.6 13 0C9 4.6 3 4.6 0 0Z M0.8 0L-3.6 -3.4V3.4Z" />
          <path className="rf-band" d="M5 -3.4C5.8 -1 5.8 1 5 3.4M9 -2.8C9.6 -1 9.6 1 9 2.8" />
        </>
      ) : (
        <>
          <path className="rf-body" d="M0 0C2-5.6 9-5.6 13 0C9 5.6 2 5.6 0 0Z M0.8 0L-3.4 -3V3Z" />
          <path className="rf-band" d="M9.4 -3.6C10.2 -1.2 10.2 1.2 9.4 3.6" />
          <path className="rf-fin" d="M3 -3.6C5 -6 8 -6 9 -4.4" />
        </>
      )}
      <circle cx="10.8" cy="-0.6" r="0.9" fill="#111" />
    </svg>
  </span>
);

const Chest = () => (
  <svg className="chest" viewBox="0 0 30 24" aria-hidden="true">
    <path className="chest-gold-glow" d="M5 11.6H25" />
    {/* gold peeking out under the lid */}
    <ellipse className="coin" cx="9" cy="11.4" rx="2.6" ry="1.4" />
    <ellipse className="coin" cx="14.6" cy="10.6" rx="2.8" ry="1.6" />
    <ellipse className="coin" cx="20.4" cy="11.2" rx="2.4" ry="1.3" />
    <path className="gleam" d="M14.6 7.4V9.6M13.5 8.5H15.7" />
    {/* lid, tipped open */}
    <path className="chest-wood" d="M3.6 10.6L26.4 8.2C26.6 4.4 22.4 1.4 15 2C7.6 2.6 3.2 6 3.6 10.6Z" />
    <path className="chest-band" d="M8.6 9.9L8 3.6M21.4 8.7L21 2.6" />
    {/* box */}
    <path className="chest-wood" d="M3 12H27V23H3Z" />
    <path className="chest-band" d="M3 13.4H27M8.6 12V23M21.4 12V23" />
    <path className="chest-lock" d="M13.4 13.4H16.6V17.4H13.4Z" />
  </svg>
);

const CoralLeft = () => (
  <svg className="coral left" viewBox="0 0 50 44" aria-hidden="true">
    {/* sea fan with its lattice */}
    <path className="fan" d="M18 44C10 40 4 30 4 20C4 10 12 4 20 4C28 4 34 12 33 22C32 32 26 40 22 44Z" />
    <path
      className="fan-net"
      d="M20 43L7 14M20 43L12 7M20 43L20 5M20 43L28 7M20 43L32 16M20 43L33 27M20 43L6 28M8 34C14 30 26 30 31 33M6 22C14 18 26 18 33 21M8 12C14 8 26 8 31 11"
    />
    {/* tube sponges */}
    {[
      [39, 26],
      [43.6, 30],
      [47.8, 34],
    ].map(([x, top]) => (
      <g key={x}>
        <path className="tube" d={`M${x - 2.2} 44V${top}a2.2 2.2 0 0 1 4.4 0V44Z`} />
        <ellipse className="tube-mouth" cx={x} cy={top} rx="1.5" ry="0.8" />
      </g>
    ))}
    {/* staghorn coral */}
    <path
      className="stag"
      d="M30 44C30 36 28 30 24 26M30 40C32 34 36 30 40 27M29 34C28 30 30 24 32 19M36 31C37 27 41 24 44 23M25 27C22 25 21 22 22 17"
    />
    {[
      [24, 26],
      [40, 27],
      [32, 19],
      [44, 23],
      [22, 17],
    ].map(([x, y]) => (
      <circle key={x} className="tip" cx={x} cy={y} r="1.5" />
    ))}
    <path className="rock" d="M0 44C2 38 8 37 12 40C16 37 22 39 24 44Z" />
  </svg>
);

// anemone tentacles: [tip x, tip y]
const ANEMONE: [number, number][] = [
  [33, 24],
  [35, 21],
  [38, 19],
  [41, 18.4],
  [44, 19],
  [47, 21],
  [49, 24],
];

const CoralRight = () => (
  <svg className="coral right" viewBox="0 0 50 44" aria-hidden="true">
    {/* finger coral behind */}
    <path className="finger" d="M6 40V24M10 40V18M14 40V26" />
    {[
      [6, 24],
      [10, 18],
      [14, 26],
    ].map(([x, y]) => (
      <circle key={x} className="tip" cx={x} cy={y} r="1.6" />
    ))}
    {/* brain coral */}
    <path className="brain" d="M2 44C2 32 10 26 20 26C30 26 36 32 36 44Z" />
    <path
      className="brain-groove"
      d="M6 40C8 36 10 38 12 34S16 32 18 30M10 42C13 38 15 40 18 36S23 33 26 31M18 42C21 39 23 41 26 37S30 35 32 36M26 43C28 41 30 42 33 40"
    />
    {/* anemone */}
    <g className="anemone">
      {ANEMONE.map(([x, y], i) => (
        <path
          key={x}
          className="arm"
          style={{ animationDelay: `${-i * 0.35}s` }}
          d={`M41 34C${41 + (x - 41) * 0.3} 30 ${x} ${y + 6} ${x} ${y}`}
        />
      ))}
      <path className="anemone-foot" d="M37 44C37 38 38 34 41 33.6C44 34 45 38 45 44Z" />
    </g>
    <path className="rock" d="M30 44C32 40 38 39 42 41C45 39 49 40 50 44Z" />
  </svg>
);

const Floor = () => (
  <svg className="floor" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
    <path className="sand" d="M0 4C14 1 26 3.6 40 2.6S68 0.6 82 2.6S96 3 100 2V20H0Z" />
    {[7, 11, 15].map((y, i) => (
      <path
        key={y}
        className="ripple"
        vectorEffect="non-scaling-stroke"
        d={`M${-4 + i * 6} ${y}C10 ${y - 1.6} 20 ${y + 1.4} 34 ${y}S60 ${y - 1.6} 72 ${y}S94 ${y + 1.2} 104 ${y - 0.4}`}
      />
    ))}
  </svg>
);

const Starfish = () => (
  <svg className="starfish" viewBox="-10 -10 20 20" aria-hidden="true">
    <path d="M0-9C1.6-4 2.4-3.2 8.6-2.8C4.4 0.2 4 1.4 5.4 7.4C1.6 4.6 0 4.4-5.4 7.4C-4 1.4-4.4 0.2-8.6-2.8C-2.4-3.2-1.6-4 0-9Z" />
    {[
      [0, -4.6],
      [4.2, -1.4],
      [2.6, 3.6],
      [-2.6, 3.6],
      [-4.2, -1.4],
      [0, 0],
    ].map(([x, y]) => (
      <circle key={`${x}${y}`} className="dot" cx={x} cy={y} r="0.7" />
    ))}
  </svg>
);

const Crab = () => (
  <span className="crab">
    <svg viewBox="0 0 30 18" aria-hidden="true">
      <path className="crab-leg" d="M8 12L3 15M9 13.4L5 17.4M22 12L27 15M21 13.4L25 17.4" />
      <path className="crab-claw l" d="M7 9L3 5.4M3.6 2C0.6 2.4 0.4 6 2.6 6.6C3.8 6 4.6 4.6 3.6 2Z" />
      <path className="crab-claw r" d="M23 9L27 5.4M26.4 2C29.4 2.4 29.6 6 27.4 6.6C26.2 6 25.4 4.6 26.4 2Z" />
      <path className="crab-shell" d="M6 12C6 7 10 5.6 15 5.6S24 7 24 12C24 14.6 20 15.6 15 15.6S6 14.6 6 12Z" />
      <path className="crab-stalk" d="M12.4 6.2V3.4M17.6 6.2V3.4" />
      <circle cx="12.4" cy="3" r="1.2" fill="#fff" />
      <circle cx="17.6" cy="3" r="1.2" fill="#fff" />
      <circle cx="12.6" cy="3" r="0.6" fill="#111" />
      <circle cx="17.8" cy="3" r="0.6" fill="#111" />
    </svg>
  </span>
);

/* A wave across 200 units whose length divides 100 exactly, so sliding it left
   by 100 lands on the same shape and the loop has no seam. */
const wave = (length: number, amp: number, y: number) => {
  const h = length / 2;
  let d = `M0 ${y}Q${h / 2} ${y + amp} ${h} ${y}`;
  for (let x = 2 * h; x <= 200; x += h) d += `T${x} ${y}`;
  return `${d}V0H0Z`;
};

const Surface = () => (
  <svg className="surface" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
    <path className="surface-back" d={wave(50, -4, 6)} />
    <path className="surface-front" d={wave(25, 3.5, 5)} />
  </svg>
);

export const SeaScene = () => (
  <>
    <em className="sun" />
    <span className="surface-wrap">
      <Surface />
    </span>
    {[8, 26, 44, 62, 80].map((l, i) => (
      <b key={l} className="ray" style={{ left: `${l}%`, animationDelay: `${-i * 2.3}s` }} />
    ))}
    {STARS.map(([l, t, d], i) => (
      <i
        key={i}
        className="speck"
        style={{
          left: `${l}%`,
          top: `${t}%`,
          animationDelay: `${-d * 5}s`,
          animationDuration: `${14 + (i % 5) * 3}s`,
        }}
      />
    ))}
    <svg className="ridge" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 30V18C8 12 14 16 20 12S34 4 42 10S54 14 60 9S76 2 86 8S96 10 100 7V30Z" />
    </svg>
    <Manta />
    <em className="comb c1" />
    <em className="comb c2" />
    <Wreck />
    {KELP.filter(([, , , front]) => !front).map(([l, h, s]) => (
      <span key={l} className="kelp back" style={{ left: `${l}%`, height: `${h}cqh`, animationDuration: `${s}s` }}>
        <Kelp />
      </span>
    ))}
    <School />
    <Chest />
    <Floor />
    <em className="pool" />
    <span className="caustics" />
    <CoralLeft />
    <CoralRight />
    {KELP.filter(([, , , front]) => front).map(([l, h, s]) => (
      <span key={l} className="kelp" style={{ left: `${l}%`, height: `${h}cqh`, animationDuration: `${s}s` }}>
        <Kelp />
      </span>
    ))}
    <ReefFish kind="stripe" />
    <ReefFish kind="yellow" />
    <Starfish />
    <Crab />
    {BUBBLES.map(([l, b, s, d, t], i) => (
      <s
        key={i}
        className="bubble"
        style={{
          left: `${l}%`,
          bottom: `${b}%`,
          width: s,
          height: s,
          animationDelay: `${d}s`,
          animationDuration: `${t}s`,
        }}
      />
    ))}
  </>
);
