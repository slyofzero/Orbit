import type { CSSProperties } from "react";
import { STARS } from "@/components/companion/scenes/types";

/* An enchanted forest (Hoot the owl). A giant old oak fills the left side: its
   trunk runs off the top, its canopy hangs over the top corner, and halfway up
   there is a hollow lit by a candle with a shelf of tiny books (Hoot's library).
   A branch reaches across with a lantern swinging from it. The moon (or the
   afternoon sun) sits on the right; at night stars twinkle, a constellation
   draws itself and now and then a star shoots past. Everything stands on one
   ground line at `bottom: 18%`: far misty hills, two rows of pines with mist
   drifting between them, and a tall pine on the right edge. Below the line,
   mossy ground with a winding path, ferns, mushrooms by the oak's roots (they
   glow at night), fireflies (pollen by day) and leaves drifting down.
   The scene is a size container, so pieces are sized in cqh / cqw. */

// a pine on a row at x, w wide, h tall, standing on y (three tiers and a trunk)
const pine = (x: number, w: number, h: number, y: number) => {
  const t = y - h;
  const a = w / 2;
  return (
    `M${x} ${t}L${x + a * 0.42} ${t + h * 0.3}H${x + a * 0.2}L${x + a * 0.72} ${t + h * 0.6}H${x + a * 0.42}` +
    `L${x + a} ${y - h * 0.1}H${x + a * 0.12}V${y}H${x - a * 0.12}V${y - h * 0.1}H${x - a}` +
    `L${x - a * 0.42} ${t + h * 0.6}H${x - a * 0.72}L${x - a * 0.2} ${t + h * 0.3}H${x - a * 0.42}Z`
  );
};

// pine rows: [x, height]; widths are 0.42 of the height
const FAR: [number, number][] = [
  [2, 22],
  [9, 28],
  [16, 19],
  [23, 26],
  [30, 31],
  [37, 21],
  [44, 27],
  [51, 34],
  [58, 23],
  [65, 29],
  [72, 20],
  [79, 27],
  [86, 32],
  [93, 22],
  [100, 26],
];

const NEAR: [number, number][] = [
  [-2, 24],
  [8, 17],
  [17, 27],
  [28, 20],
  [39, 29],
  [50, 18],
  [60, 26],
  [71, 21],
  [82, 28],
  [92, 19],
  [102, 25],
];

const Pines = ({ row, cls }: { row: [number, number][]; cls: string }) => (
  <svg className={`pines ${cls}`} viewBox="0 0 100 40" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d={`${row.map(([x, h]) => pine(x, h * 0.42, h, 38)).join("")}M-10 37H110V40H-10Z`} />
  </svg>
);

const Hills = () => (
  <svg className="hills" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 30V16C10 10 18 8 28 12S44 18 54 11S72 2 84 8S96 12 100 10V30Z" />
  </svg>
);

// the tall pine on the right edge, with a moonlit left edge
const TallPine = () => (
  <svg className="tall-pine" viewBox="0 0 40 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <path className="tp-body" d={pine(20, 38, 118, 120)} />
    <path className="tp-tiers" d="M20 2L11.6 37.4M20 37.4L8 72.8M14.2 72.8L1 109.4" vectorEffect="non-scaling-stroke" />
  </svg>
);

/* The oak, drawn whole in one picture (viewBox 100 × 240, the ground at y 230),
   so it keeps natural proportions at any rail height: a tall trunk with a
   flared, rooted base, two limbs forking up into a crown of leaf clumps, a low branch
   reaching right with the lantern, and Hoot's library in a hollow. */

// leaf clumps of the crown: [cx, cy, r], drawn back to front
const CLUMPS: [number, number, number][] = [
  [8, 24, 10],
  [36, 8, 12],
  [58, 8, 11],
  [14, 36, 13],
  [30, 22, 16],
  [50, 18, 16],
  [70, 26, 13],
  [84, 38, 9],
  [22, 48, 10],
  [42, 36, 14],
  [60, 40, 11],
  [76, 48, 7],
];

// Hoot's library in the hollow: a candle and a shelf of tiny books
const BOOKS: [number, number, string][] = [
  [9, 7, "b1"],
  [11.2, 8, "b2"],
  [13.4, 6.4, "b3"],
  [15.4, 7.6, "b4"],
  [17.6, 8.4, "b1"],
  [19.8, 7, "b5"],
];

const Hollow = () => (
  <g className="hollow" transform="translate(28.6 128) scale(0.52)">
    <path className="hollow-lip" d="M3 38C1 26 3 12 15 4C27 12 29 26 27 38Z" />
    <path className="hollow-in" d="M6 36C5 26 7 15 15 9C23 15 25 26 24 36Z" />
    <ellipse className="hollow-glow" cx="15" cy="26" rx="9" ry="11" />
    {/* shelf with books */}
    <path className="shelf" d="M7 27.4H23.6" />
    {BOOKS.map(([x, h, c]) => (
      <rect key={x} className={`book ${c}`} x={x} y={27 - h} width="2" height={h} rx="0.3" />
    ))}
    <path className="book b3" d="M21.6 27L24 20.6L25.4 21.2L23 27.4Z" />
    {/* candle on the sill */}
    <rect className="candle" x="11.6" y="31" width="2.4" height="5" rx="0.4" />
    <path className="flame" d="M12.8 31C11.6 29.6 12.2 28 12.8 26.8C13.6 28 14 29.6 12.8 31Z" />
    <path className="hollow-sill" d="M5 36.6C11 35.4 19 35.4 25 36.6" />
  </g>
);

// the lantern hangs from the end of the low branch and swings
const Lantern = () => (
  <g transform="translate(75.6 79) scale(0.55)">
    <g className="lantern">
      <path className="rope" d="M8 0V18" />
      <circle className="lantern-glow" cx="8" cy="30" r="7.5" />
      <path className="lantern-cap" d="M4.6 21.4H11.4L10 18.6H6Z M7 17.8A1 1 0 0 1 9 17.8V18.6H7Z" />
      <path className="lantern-glass" d="M5 21.6H11L11.6 33.4H4.4Z" />
      <path className="lantern-flame" d="M8 31.4C6.6 30 7.2 27.8 8 26.2C8.8 27.8 9.4 30 8 31.4Z" />
      <path className="lantern-frame" d="M5 21.6L4.4 33.4M11 21.6L11.6 33.4M8 21.6V33.4" />
      <path className="lantern-cap" d="M3.8 33.2H12.2V35H3.8Z" />
    </g>
  </g>
);

const Oak = () => (
  <svg className="oak" viewBox="0 0 100 240" aria-hidden="true">
    {/* trunk, limbs and the low branch in one outline */}
    <path
      className="bark"
      d="M2 238C12 236 19 230 23 220C26 206 27 190 27.6 170C28 150 29.4 120 29 100C30 88 29 78 25 68C21 58 14 50 7 44L12 40C19 46 25 53 30 61C33 54 37 49 43 45C50 41 57 39 65 37L67 42C59 44 52 47 47 52C43 57 41 63 41.6 70C46 73 54 75 64 76.4C72 77.2 80 77 88 75L88.6 78.8C80 81.6 72 82.6 64 82.6C57 82.4 51 81.4 45.6 79.6C45.4 100 45 130 46 160C47 190 49 206 51 214C54 224 60 230 74 238Z"
    />
    {/* shaded right side of the trunk */}
    <path
      className="bark-shade"
      d="M38 70C39.6 72 41 74 45.6 79.6C45.4 100 45 130 46 160C47 190 49 206 51 214C54 224 60 230 74 238H58C50 230 45 220 43 204C41 170 41 110 38 70Z"
    />
    {/* roots spreading into the ground */}
    <path className="bark" d="M-6 240C4 236 12 234 18 230L26 232C20 236 12 239 4 240Z" />
    <path className="bark-shade" d="M48 230C56 234 66 236 80 238L82 240H58C54 237 50 234 48 230Z" />
    <path
      className="bark-line"
      d="M32 76C33 90 31 104 32.6 118S31 160 31 190S30 214 26 230M37 72C38 82 37 92 38.6 100M38 154C39 172 39 196 41 210S43 222 46 232M42.6 84C43 96 43.4 108 45 120M35 160C36 172 35 182 36.4 194M21 52C24 56 27 60 29 66M47 50C51 47 56 45 61 43M52 79C60 80.2 70 80.6 80 79.6"
    />
    <Hollow />
    {CLUMPS.map(([cx, cy, r], i) => (
      <g key={i} className="clump" style={{ animationDelay: `${-i * 0.6}s` }}>
        <circle className="leafy" cx={cx} cy={cy} r={r} />
        <circle className="leafy lit" cx={cx + r * 0.25} cy={cy - r * 0.3} r={r * 0.62} />
        <circle className="leafy top" cx={cx + r * 0.35} cy={cy - r * 0.45} r={r * 0.3} />
      </g>
    ))}
    {/* twigs and a few leaves at the low branch's tip */}
    <path className="twig" d="M74 77C77 72 79 70 83 69M82 77.4C85 79.6 87 80.6 90 80.2M66 78C68 74 69 72 72 71" />
    <circle className="leafy" cx="84" cy="68" r="3.6" />
    <circle className="leafy lit" cx="85" cy="67" r="2.2" />
    <circle className="leafy" cx="72" cy="70" r="2.8" />
    <Lantern />
    {/* two moths circling the lantern at night */}
    <circle className="moth" cx="80" cy="94" r="0.7" />
    <circle className="moth k1" cx="80" cy="94" r="0.6" />
  </svg>
);

// a constellation that draws itself at night: stars and the lines joining them
const CONST_STARS: [number, number][] = [
  [4, 18],
  [14, 12],
  [24, 15],
  [33, 8],
  [44, 10],
  [46, 22],
  [36, 24],
];

const Constellation = () => (
  <svg className="constellation" viewBox="0 0 50 30" aria-hidden="true">
    <path className="c-line" pathLength={100} d="M4 18L14 12L24 15L33 8L44 10L46 22L36 24L33 8" />
    {CONST_STARS.map(([x, y], i) => (
      <circle key={x} className="c-star" cx={x} cy={y} r={i === 3 ? 1.3 : 0.9} />
    ))}
  </svg>
);

const Floor = () => (
  <svg className="floor" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
    <path className="moss" d="M0 1.6C12 0 24 1.4 38 0.8S66 0 80 1S94 1.6 100 0.8V20H0Z" />
    <path className="path" d="M58 1C60 3 54 5 50 7.6C44 11 42 14 46 20H70C64 15 62 12 64 9C66 6 64 3 60 1Z" />
    <path
      className="path-edge"
      vectorEffect="non-scaling-stroke"
      d="M50 7.6C44 11 42 14 46 20M64 9C62 12 64 15 70 20"
    />
    {[
      [8, 6],
      [20, 11],
      [32, 5],
      [80, 7],
      [90, 13],
      [74, 15],
      [14, 16],
    ].map(([x, y]) => (
      <path
        key={`${x}-${y}`}
        className="tuft"
        vectorEffect="non-scaling-stroke"
        d={`M${x} ${y}l-1 -2M${x} ${y}v-2.4M${x} ${y}l1 -2`}
      />
    ))}
  </svg>
);

// fern fronds as quadratic curves from the base (15, 30): [control x, y, tip x, y]
const FRONDS: [number, number, number, number][] = [
  [11, 14, 1, 8],
  [15, 12, 12, 1],
  [20, 14, 29, 9],
  [18, 20, 26, 15],
];

// a frond: its stem plus pairs of leaflets that shrink towards the tip
const frond = ([cx, cy, tx, ty]: [number, number, number, number]) => {
  let d = `M15 30Q${cx} ${cy} ${tx} ${ty}`;
  for (let t = 0.18; t < 0.95; t += 0.09) {
    const u = 1 - t;
    const x = u * u * 15 + 2 * u * t * cx + t * t * tx;
    const y = u * u * 30 + 2 * u * t * cy + t * t * ty;
    const dx = 2 * u * (cx - 15) + 2 * t * (tx - cx);
    const dy = 2 * u * (cy - 30) + 2 * t * (ty - cy);
    const n = Math.hypot(dx, dy);
    const len = 4.6 * (1 - t * 0.8);
    const [ux, uy] = [dx / n, dy / n];
    const f = (v: number) => v.toFixed(2);
    // each leaflet leans forward along the stem
    d += `M${f(x)} ${f(y)}l${f((-uy + ux * 0.6) * len)} ${f((ux + uy * 0.6) * len)}`;
    d += `M${f(x)} ${f(y)}l${f((uy + ux * 0.6) * len)} ${f((-ux + uy * 0.6) * len)}`;
  }
  return d;
};

const Fern = ({ side }: { side: "l" | "r" }) => (
  <span className={`fern ${side}`}>
    <svg viewBox="0 0 30 30" aria-hidden="true">
      {FRONDS.map((c, i) => (
        <path key={i} className="frond" style={{ animationDelay: `${-i * 0.9}s` }} d={frond(c)} />
      ))}
    </svg>
  </span>
);

// mushrooms: [x, height, cap width]
const SHROOMS: [number, number, number][] = [
  [6, 7, 9],
  [14, 10, 12],
  [21, 5, 7],
];

const Mushrooms = ({ cls }: { cls: string }) => (
  <svg className={`shrooms ${cls}`} viewBox="0 0 28 14" aria-hidden="true">
    <ellipse className="shroom-glow" cx="14" cy="10" rx="13" ry="5" />
    {SHROOMS.map(([x, h, w]) => (
      <g key={x}>
        <path className="stem" d={`M${x - 1.2} 14V${14 - h}H${x + 1.2}V14Z`} />
        <path
          className="cap"
          d={`M${x - w / 2} ${14 - h + 0.6}C${x - w / 2} ${14 - h - w * 0.5} ${x + w / 2} ${14 - h - w * 0.5} ${x + w / 2} ${14 - h + 0.6}Z`}
        />
        <circle className="spot" cx={x - w * 0.15} cy={14 - h - w * 0.18} r={w * 0.07} />
        <circle className="spot" cx={x + w * 0.2} cy={14 - h - w * 0.08} r={w * 0.05} />
      </g>
    ))}
  </svg>
);

// fireflies: [left %, bottom %, drift x cqw, drift y cqh, duration s, delay s]
const FLIES: [number, number, number, number, number, number][] = [
  [12, 22, 8, -4, 7, 0],
  [28, 30, -6, 6, 9, -2],
  [44, 24, 10, 5, 8, -5],
  [62, 28, -8, -5, 10, -1],
  [80, 22, 6, 7, 7.5, -3],
  [70, 40, -10, 4, 11, -6],
  [36, 44, 7, -6, 9.5, -4],
  [18, 52, 9, 5, 12, -8],
  [88, 48, -7, -4, 8.5, -2.5],
  [54, 56, 6, 6, 10.5, -7],
  [24, 12, -5, 3, 6.5, -1.5],
  [74, 14, 5, 4, 7, -3.5],
];

// falling leaves: [left %, top %, drift cqw, duration s, delay s, colour]
const LEAVES: [number, number, number, number, number, string][] = [
  [20, 10, 20, 13, 0, "l1"],
  [46, 8, -14, 16, -5, "l2"],
  [62, 14, 16, 14, -9, "l3"],
  [32, 18, -10, 18, -12, "l1"],
  [78, 16, -18, 15, -3, "l2"],
];

export const ForestScene = () => (
  <>
    <em className="sun" />
    {STARS.filter(([, t]) => t < 70).map(([l, t, d], i) => (
      <i key={i} className="star" style={{ left: `${l}%`, top: `${t * 0.75}%`, animationDelay: `${d}s` }} />
    ))}
    <Constellation />
    <b className="shoot" />
    {[58, 72, 86].map((l, i) => (
      <b key={l} className="beam" style={{ left: `${l}%`, animationDelay: `${-i * 3}s` }} />
    ))}
    <Hills />
    <Pines row={FAR} cls="far" />
    <em className="mist m1" />
    <Pines row={NEAR} cls="near" />
    <em className="mist m2" />
    <TallPine />
    <Oak />
    <Floor />
    <Mushrooms cls="by-roots" />
    <Mushrooms cls="by-pine" />
    <em className="mist m3" />
    <Fern side="l" />
    <Fern side="r" />
    {LEAVES.map(([l, t, dx, s, d, c], i) => (
      <span
        key={i}
        className="leaf"
        style={
          {
            left: `${l}%`,
            top: `${t}%`,
            "--dx": `${dx}cqw`,
            animationDuration: `${s}s`,
            animationDelay: `${d}s`,
          } as CSSProperties
        }
      >
        <svg className={c} viewBox="-5 -5 10 10" aria-hidden="true">
          <path d="M0-4.6C3-3 3.4 1.4 0 4.6C-3.4 1.4-3-3 0-4.6Z" />
          <path className="vein" d="M0-4V4.4" />
        </svg>
      </span>
    ))}
    {FLIES.map(([l, b, dx, dy, s, d], i) => (
      <s
        key={i}
        className="fly"
        style={
          {
            left: `${l}%`,
            bottom: `${b}%`,
            "--dx": `${dx}cqw`,
            "--dy": `${-dy}cqh`,
            animationDuration: `${s}s, ${2 + (i % 4) * 0.7}s`,
            animationDelay: `${d}s, ${d * 0.6}s`,
          } as CSSProperties
        }
      />
    ))}
  </>
);
