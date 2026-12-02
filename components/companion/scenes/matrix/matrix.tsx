import { Fragment, type CSSProperties, type ReactNode } from "react";
import { txt } from "@/components/utils/txt";

/* The last city underground (Bit the robot). A deep shaft cut into the rock:
   jagged walls on both sides, tiers of lit walkways ringing the shaft (the far
   side of each ring is an arc of lights across the void), lifts riding cables,
   cables sagging from the ceiling. From the top, a hovership slides down into
   the dock between two clamp arms, sweeping searchlights, and climbs out again.
   A welder showers sparks off one tier; vents breathe steam. Far down the
   shaft, green code still falls. One ground line, `bottom: 18%` in matrix.css:
   the deck, where a crowd gathers round a warm glow; below it metal grating
   and a big pipe. A terminal hangs at the top like a HUD. Sizes are in cqh /
   cqw (the scene is a size container); the rain is seeded, so server and
   client draw the same. */

// half-width katakana, digits and a Z: no markdown characters, so txt() keeps them as plain text
const GLYPHS = Array.from("ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z");

const seeded = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

type Col = {
  x: number;
  tail: string[];
  hot: number[];
  heads: string[];
  dur: number;
  delay: number;
  flip: boolean;
  rest: number;
};

const columns = (count: number, len: [number, number], dur: [number, number], seed: number): Col[] => {
  const r = seeded(seed);
  const glyph = () => GLYPHS[Math.floor(r() * GLYPHS.length)];
  return Array.from({ length: count }, (_, i) => {
    const n = len[0] + Math.floor(r() * (len[1] - len[0] + 1));
    const d = dur[0] + r() * (dur[1] - dur[0]);
    return {
      // the shaft only: 22% to 78% of the width
      x: 22 + ((i + 0.1 + r() * 0.8) / count) * 56,
      tail: Array.from({ length: n }, glyph),
      hot: [Math.floor(r() * n), Math.floor(r() * n)],
      heads: [glyph(), glyph(), glyph()],
      dur: +d.toFixed(2),
      delay: -+(r() * d).toFixed(2),
      flip: r() < 0.5,
      rest: Math.round(5 + r() * 55),
    };
  });
};

const RAIN = columns(9, [9, 15], [6, 10], 7);
const RAIN_FS = 7; // px, matches .mx-rain in matrix.css
const LINE = 1.08; // line height of a column, in em

const Tail = ({ c }: { c: Col }) => {
  const parts: ReactNode[] = [];
  let run = "";
  c.tail.forEach((g, i) => {
    if (!c.hot.includes(i)) {
      run += g;
      return;
    }
    if (run) parts.push(<Fragment key={`r${i}`}>{txt(run)}</Fragment>);
    run = "";
    parts.push(<u key={i}>{txt(g)}</u>);
  });
  if (run) parts.push(<Fragment key="end">{txt(run)}</Fragment>);
  return <b className={c.flip ? "flip" : undefined}>{parts}</b>;
};

const Column = ({ c }: { c: Col }) => (
  <i
    className="mx-col"
    style={
      {
        left: `${c.x}%`,
        "--l": `${((c.tail.length + 1) * RAIN_FS * LINE).toFixed(1)}px`,
        "--rest": `${c.rest}cqh`,
        animationDuration: `${c.dur}s`,
        animationDelay: `${c.delay}s`,
      } as CSSProperties
    }
  >
    <Tail c={c} />
    <em className={c.flip ? "flip" : undefined}>
      {c.heads.map((h, i) => (
        <span key={i} style={{ animationDelay: `${-i * 0.12}s` }}>
          {txt(h)}
        </span>
      ))}
    </em>
  </i>
);

/* ---------- the cavern ---------- */

// tier heights (% from the top) and how far each walkway reaches into the shaft (% of the width)
const TIERS: [number, number][] = [
  [24, 30],
  [38, 33],
  [52, 36],
  [66, 39],
];

// the far side of each ring of walkways: an arc of lights across the shaft
const Rings = () => (
  <svg className="mx-rings" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {TIERS.map(([y], i) => (
      <g key={y} style={{ animationDelay: `${-i * 1.3}s` }}>
        <path className="deck" d={`M0 ${y - 3} Q50 ${y - 9} 100 ${y - 3}`} />
        <path className="lights" d={`M0 ${y - 2} Q50 ${y - 8} 100 ${y - 2}`} />
      </g>
    ))}
  </svg>
);

const WALL = "M0 0H30L26 8L33 15L28 24L35 33L27 42L34 52L29 61L36 70L30 80L38 90L40 100H0z";
const WALL_RIM = "M30 0L26 8L33 15L28 24L35 33L27 42L34 52L29 61L36 70L30 80L38 90L40 100";
const STRATA = ["M0 12L22 14", "M0 29L24 27", "M0 46L21 48", "M0 63L25 61", "M0 77L23 79", "M0 93L30 91"];

const Wall = ({ side }: { side: "left" | "right" }) => (
  <svg className={`mx-wall ${side}`} viewBox="0 0 40 100" preserveAspectRatio="none" aria-hidden="true">
    <path className="rock" d={WALL} />
    {STRATA.map((d) => (
      <path key={d} className="strata" d={d} />
    ))}
    <path className="rim" d={WALL_RIM} />
  </svg>
);

// people walking the tiers, [tier index, side, duration s, delay s]
const WALKERS: [number, "left" | "right", number, number][] = [
  [0, "left", 9, 0],
  [1, "right", 11, -4],
  [2, "left", 10, -7],
  [3, "right", 8, -2],
];

const Tiers = () => (
  <>
    {TIERS.map(([top, w], i) =>
      (["left", "right"] as const).map((side) => (
        <div key={`${i}${side}`} className={`mx-tier ${side}`} style={{ top: `${top}%`, width: `${w}%` }}>
          <u style={{ animationDelay: `${-(i * 0.9 + (side === "left" ? 0 : 2.1))}s` }} />
        </div>
      )),
    )}
    {WALKERS.map(([t, side, dur, delay], i) => (
      <i
        key={i}
        className={`mx-walker ${side}`}
        style={
          {
            top: `${TIERS[t][0]}%`,
            "--reach": `${TIERS[t][1] - 4}cqw`,
            animationDuration: `${dur}s`,
            animationDelay: `${delay}s`,
          } as CSSProperties
        }
      />
    ))}
  </>
);

const Ceiling = () => (
  <svg className="mx-ceiling" viewBox="0 0 100 26" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <path className="rock" d="M0 0H100V7L92 9L85 6L76 10L66 7L58 9L50 6.5L42 9L34 7L24 10L15 6L7 9L0 7z" />
    <path className="cable" d="M4 8Q30 22 58 9" />
    <path className="cable" d="M40 8Q70 19 97 8" />
    <path className="cable thin" d="M16 7Q48 26 86 8" />
    {/* dock: two clamp arms the ship settles between */}
    <path className="arm" d="M26 7V14L32 20H35V18L30 13V7z" />
    <path className="arm" d="M74 7V14L68 20H65V18L70 13V7z" />
    <circle className="arm-light" cx="33.5" cy="19.6" r="0.9" />
    <circle className="arm-light" cx="66.5" cy="19.6" r="0.9" style={{ animationDelay: "-0.6s" }} />
  </svg>
);

const Ship = () => (
  <div className="mx-ship">
    <i className="mx-beam a" />
    <i className="mx-beam b" />
    <svg viewBox="0 0 60 22" aria-hidden="true">
      <path className="hull" d="M2 10Q4 5 14 4H48Q57 5 58 10Q57 14 48 15H12Q4 15 2 10z" />
      <path className="plate" d="M8 7.5H52M6 12H54" />
      <path className="hull" d="M20 4L23 1H37L40 4z" />
      {[24, 27, 30, 33, 36].map((x) => (
        <rect key={x} className="port" x={x} y="2" width="1.8" height="1.1" />
      ))}
      {[14, 30, 46].map((x, i) => (
        <g key={x}>
          <path className="pod" d={`M${x - 5} 15H${x + 5}L${x + 4} 18H${x - 4}z`} />
          <ellipse className="thrust" cx={x} cy="18.6" rx="3.6" ry="1.1" style={{ animationDelay: `${-i * 0.13}s` }} />
        </g>
      ))}
      <circle className="nav red" cx="3" cy="10" r="0.8" />
      <circle className="nav green" cx="57" cy="10" r="0.8" />
    </svg>
  </div>
);

// sparks from a welder on the right tier, [drift cqw, delay s]
const SPARKS: [number, number][] = [
  [-3, 0],
  [-6, 0.12],
  [-1.5, 0.25],
  [-8, 0.4],
  [-4.5, 0.55],
  [-2, 0.7],
  [-7, 0.85],
];

// steam from vents, [left %, top %, delay s]
const STEAM: [number, number, number][] = [
  [27, 37, 0],
  [10, 80, 1.6],
  [88, 80, 3.1],
];

// the crowd on the deck, [left %, delay s, scale]
const CROWD: [number, number, number][] = [
  [14, 0, 0.9],
  [19, -0.3, 1],
  [24, -0.55, 0.85],
  [29, -0.2, 1.05],
  [34, -0.7, 0.95],
  [39, -0.1, 1],
  [45, -0.45, 0.9],
  [55, -0.6, 1],
  [61, -0.25, 0.95],
  [66, -0.5, 1.05],
  [71, -0.05, 0.9],
  [76, -0.35, 1],
  [81, -0.65, 0.88],
  [86, -0.15, 0.95],
];

const Deck = () => (
  <>
    <i className="mx-hall" />
    {CROWD.map(([l, d, s], i) => (
      <i key={i} className="mx-person" style={{ left: `${l}%`, animationDelay: `${d}s`, scale: `${s}` }} />
    ))}
    <div className="mx-deck">
      <i className="pipe" />
    </div>
  </>
);

const Terminal = () => (
  <div className="mx-term">
    <div className="bar">
      <u />
      <u />
      <u />
    </div>
    <s className="run l1">{txt("dock 3 open")}</s>
    <s className="run l2">{txt("lift 2 moving")}</s>
    <s className="run l3">{txt("systems green")}</s>
    <s className="idle">{txt("standby")}</s>
  </div>
);

export const MatrixScene = () => (
  <>
    <i className="mx-abyss" />
    <div className="mx-rain">
      {RAIN.map((c, i) => (
        <Column key={i} c={c} />
      ))}
    </div>
    <Rings />
    <i className="mx-cable" style={{ left: "38%" }} />
    <i className="mx-cable" style={{ left: "62%" }} />
    <i className="mx-lift" style={{ left: "38%" }} />
    <i className="mx-lift two" style={{ left: "62%" }} />
    <Wall side="left" />
    <Wall side="right" />
    <Tiers />
    <div className="mx-weld">
      <em />
      {SPARKS.map(([dx, d]) => (
        <b key={d} style={{ "--dx": `${dx}cqw`, animationDelay: `${d}s` } as CSSProperties} />
      ))}
    </div>
    {STEAM.map(([l, t, d]) => (
      <s key={d} className="mx-steam" style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />
    ))}
    <Ship />
    <Ceiling />
    <Deck />
    <Terminal />
    <i className="mx-crt" />
  </>
);
