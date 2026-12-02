import { STARS } from "@/components/companion/scenes/types";

/* Inside the haunted mansion (Boo the ghost). Boo haunts an old Victorian
   mansion whose kitchen bakes all day: the worst house a cake-fearing ghost
   could pick. Every piece stands on one ground line, `bottom: 18%` in cake.css.
   Back to front: striped damask wallpaper, a tall arched window with velvet
   curtains (outside: a cookie moon with a bite out of it, cakes whooshing past
   and dancing in the sky), a crystal chandelier, wood panelling, a tall
   grandfather clock on the left covering part of the window, a portrait of a
   cake whose eyes follow you and a side table with a birthday cake that blinks
   (right). Moonlight falls through the window, dust drifts in it. Below the
   line: floorboards, a rug and the "dead" cakes Boo has defeated: half eaten,
   X-eyed, lying on the floor. */

// dust in the moonbeam: [left %, delay s, duration s]
const DUST: [number, number, number][] = [
  [30, 0, 11],
  [42, -4, 13],
  [55, -8, 12],
  [66, -2, 14],
  [48, -10, 10],
];

// X eyes for the defeated cakes: centre points
const XEyes = ({ at, s = 1.3 }: { at: [number, number][]; s?: number }) => (
  <path
    className="x-eyes"
    d={at.map(([x, y]) => `M${x - s} ${y - s}l${2 * s} ${2 * s}m0 ${-2 * s}l${-2 * s} ${2 * s}`).join("")}
  />
);

const Cobweb = ({ className }: { className: string }) => (
  <svg className={`web ${className}`} viewBox="0 0 30 30" aria-hidden="true">
    <path d="M0 0L30 30M0 0L14 30M0 0L30 14M0 0L4 30M0 0L30 4" />
    <path d="M0 8q5 1 8 0q-1 4 0 8M0 16q9 2 14 0q-2 7 0 14M0 24q13 2 20 0q-2 3 0 6" />
    <path d="M8 0q1 5 0 8q4 -1 8 0M16 0q2 9 0 14q7 -2 14 0M24 0q2 13 0 20q3 -2 6 0" />
  </svg>
);

/* ---------- cakes outside the window ---------- */

// a cake slice zooming past, with speed lines
const FlyingSlice = () => (
  <svg viewBox="0 0 34 20" aria-hidden="true">
    <path className="speed" d="M0 8h7M2 12h6M0 16h8" />
    <g className="spin">
      <path d="M11 17l20-8v8z" fill="#f6d38a" />
      <path d="M11 17l20-8v2.2l-20 7.6z" fill="#ff9ccb" />
      <path d="M17 15.6l14-.4v1.2l-14 .4z" fill="#fff4f9" />
      <circle cx="27" cy="8.6" r="1.9" fill="#e8344f" />
    </g>
  </svg>
);

// a doughnut rolling through the sky
const FlyingDonut = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <g className="spin">
      <circle cx="10" cy="10" r="8.6" fill="#d08a45" />
      <circle cx="10" cy="10" r="7.2" fill="#ff9ccb" />
      <circle cx="10" cy="10" r="3" fill="#d08a45" />
      <circle cx="10" cy="10" r="2.2" className="hole" />
      <path d="M6 5l1.4 1M13 4.6l-.6 1.6M15 11l-1.6.4M5 13l1.4-.8M10 15.4v-1.6" stroke="#8fe3ff" strokeWidth="1" />
    </g>
  </svg>
);

// a cupcake with bat wings
const BatCupcake = () => (
  <svg viewBox="0 0 34 22" aria-hidden="true">
    <path className="bw bl" d="M11 11C8 5 3 4 0 6c2 1 2 3 1 4 2 0 3 1 3 3 2-1 4 0 5 1z" />
    <path className="bw br" d="M23 11c3-6 8-7 11-5-2 1-2 3-1 4-2 0-3 1-3 3-2-1-4 0-5 1z" />
    <path d="M11 13h12l-1.6 7h-8.8z" fill="#c98a4b" />
    <path
      d="M10 13.5c0-4 3-6.5 7-6.5s7 2.5 7 6.5c-1.5-1-3-.6-4.6 0-1.6-.8-3.2-.8-4.8 0-1.6-.6-3.1-1-4.6 0z"
      fill="#ff9ccb"
    />
    <circle cx="17" cy="5.6" r="1.8" fill="#e8344f" />
  </svg>
);

// a cupcake dancing with its arms up
const DancingCupcake = () => (
  <svg viewBox="0 0 24 26" aria-hidden="true">
    <path className="arms" d="M6 15q-3 -3 -4 -8M18 15q3 -3 4 -8" />
    <path d="M6 15h12l-1.8 9H7.8z" fill="#c98a4b" />
    <path d="M9 15.4l.5 8M12 15.4v8M15 15.4l-.5 8" stroke="#9a5f2c" strokeWidth="0.7" />
    <path d="M5 15.5c0-5 3-8 7-8s7 3 7 8c-1.5-1-3-.6-4.6 0-1.6-.8-3.2-.8-4.8 0-1.6-.6-3.1-1-4.6 0z" fill="#ffe27a" />
    <circle cx="12" cy="6" r="1.9" fill="#e8344f" />
    <circle cx="10" cy="12" r="0.8" fill="#2a1838" />
    <circle cx="14" cy="12" r="0.8" fill="#2a1838" />
    <path d="M10.6 13.6q1.4 1.4 2.8 0" stroke="#2a1838" strokeWidth="0.7" fill="none" strokeLinecap="round" />
  </svg>
);

// a two-tier cake dancing, a candle on top
const DancingCake = () => (
  <svg viewBox="0 0 24 28" aria-hidden="true">
    <path className="arms" d="M4 20q-3 -2 -3.5 -7M20 20q3 -2 3.5 -7" />
    <path d="M3 27v-8h18v8zM6 19v-6h12v6z" fill="#ff9ccb" />
    <path
      d="M3 19h18v1.4q-1.5 2 -3 0t-3 0t-3 0t-3 0t-3 0t-3 0zM6 13h12v1.2q-1.5 2 -3 0t-3 0t-3 0t-3 0z"
      fill="#fff4f9"
    />
    <rect x="11.4" y="8.4" width="1.2" height="4.6" fill="#8fe3ff" />
    <ellipse className="cflame" cx="12" cy="7.4" rx="0.9" ry="1.5" fill="#ffb648" />
    <circle cx="9.5" cy="23" r="0.8" fill="#2a1838" />
    <circle cx="14.5" cy="23" r="0.8" fill="#2a1838" />
    <path d="M10.8 24.6q1.2 1.2 2.4 0" stroke="#2a1838" strokeWidth="0.7" fill="none" strokeLinecap="round" />
  </svg>
);

export const CakeScene = () => (
  <>
    {/* the arched window: night sky, moon, cakes flying and dancing, mullions */}
    <div className="window">
      {STARS.map(([l, t, d], i) => (
        <i key={i} style={{ left: `${l}%`, top: `${t * 0.7}%`, animationDelay: `${d}s` }} />
      ))}
      <em className="moon" />
      <em className="cloud" />
      <span className="fly bat">
        <BatCupcake />
      </span>
      <span className="fly slice">
        <FlyingSlice />
      </span>
      <span className="fly donut">
        <FlyingDonut />
      </span>
      <span className="dance da1">
        <DancingCupcake />
      </span>
      <span className="dance da2">
        <DancingCake />
      </span>
      <div className="mullions" />
    </div>
    <div className="sill" />
    <div className="beam" />

    <div className="curtain cl" />
    <div className="curtain cr" />
    <div className="valance" />

    <Cobweb className="w1" />
    <Cobweb className="w2" />

    {/* crystal chandelier, hanging from the ceiling */}
    <svg className="chandelier" viewBox="0 0 60 50" aria-hidden="true">
      <defs>
        <radialGradient id="boo-candle-glow">
          <stop className="glow-stop" offset="0" stopOpacity="0.7" />
          <stop className="glow-stop" offset="1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="sway">
        <path className="gold" d="M29.4 0h1.2v18h-1.2z" />
        {[10, 22, 38, 50].map((x) => (
          <circle key={x} className="halo" cx={x} cy="21" r="7" fill="url(#boo-candle-glow)" />
        ))}
        <path
          className="gold"
          d="M8 30q22 10 44 0v-2q-22 9 -44 0zM10 28q20 -12 40 0h-2q-18 -9 -36 0zM27 18h6l-1 6h-4z"
        />
        {[10, 22, 38, 50].map((x) => (
          <g key={x}>
            <rect className="wax" x={x - 1} y="22" width="2" height="6" />
            <ellipse className="flame" cx={x} cy="20.4" rx="1" ry="1.8" style={{ animationDelay: `${x / 40}s` }} />
          </g>
        ))}
        {[14, 22, 30, 38, 46].map((x, i) => (
          <path key={x} className="crystal" d={`M${x} ${33 + (i % 2) * 3}l1.2 3-1.2 3-1.2-3z`} />
        ))}
      </g>
    </svg>

    <div className="wainscot" />

    {/* a portrait of a cake in a gold frame: its eyes follow you */}
    <svg className="portrait" viewBox="0 0 30 38" aria-hidden="true">
      <ellipse className="frame" cx="15" cy="19" rx="14" ry="18" />
      <ellipse className="canvas" cx="15" cy="19" rx="11" ry="15" />
      <path className="p-plate" d="M6 28h18v1.4H6z" />
      <path className="p-cake" d="M8 28v-9h14v9z" />
      <path
        className="p-icing"
        d="M8 19h14v2.4q-1.2 2 -2.3 0q-1.2 2 -2.3 0q-1.2 2 -2.3 0q-1.2 2 -2.3 0q-1.2 2 -2.4 0q-1.2 2 -2.4 0z"
      />
      <circle className="p-cherry" cx="15" cy="17.6" r="1.8" />
      <ellipse className="p-eye" cx="12" cy="24.4" rx="1.6" ry="1.1" />
      <ellipse className="p-eye" cx="18" cy="24.4" rx="1.6" ry="1.1" />
      <g className="p-pupils">
        <circle cx="12" cy="24.4" r="0.6" />
        <circle cx="18" cy="24.4" r="0.6" />
      </g>
    </svg>

    {/* a tall grandfather clock, standing in front of the window's left side */}
    <svg className="clock" viewBox="0 0 20 100" aria-hidden="true">
      <circle className="gold" cx="10" cy="1.6" r="1.4" />
      <circle className="gold" cx="2.4" cy="9" r="1.2" />
      <circle className="gold" cx="17.6" cy="9" r="1.2" />
      <path
        className="wood"
        d="M1.5 14q8.5 -14 17 0v20h-17zM3 35h14v49H3zM1.5 84h17v12h-17zM2 96h3v4H2zM15 96h3v4h-3z"
      />
      <path
        className="wood-d"
        d="M1.5 14q8.5 -14 17 0h-1.8q-6.7 -10.6 -13.4 0zM1 33.4h18v2H1zM1 82.6h18v2H1zM2.2 15h1v18h-1zM16.8 15h1v18h-1zM4 87h12v6H4z"
      />
      <circle className="face" cx="10" cy="23.5" r="6.2" />
      <circle className="gold-ring" cx="10" cy="23.5" r="6.2" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => (
        <circle
          key={a}
          className="tick"
          cx={10 + 5 * Math.sin((a * Math.PI) / 180)}
          cy={23.5 - 5 * Math.cos((a * Math.PI) / 180)}
          r="0.35"
        />
      ))}
      <path className="hand" d="M10 23.5l2.6 1.4" />
      <path className="hand minute" d="M10 23.5V19" />
      <rect className="glass" x="5.6" y="39" width="8.8" height="41" rx="4.4" />
      <g className="pendulum">
        <path className="gold" d="M9.6 39h0.8v32h-0.8z" />
        <circle className="gold" cx="10" cy="73" r="3" />
        <circle className="bob-shine" cx="9" cy="72" r="0.9" />
      </g>
    </svg>

    {/* a side table with a birthday cake that opens its eyes now and then */}
    <svg className="table" viewBox="0 0 40 50" aria-hidden="true">
      {[14, 20, 26].map((x) => (
        <circle key={x} className="halo" cx={x} cy="5" r="5" fill="url(#boo-candle-glow)" />
      ))}
      <path className="cloth" d="M4 26h32l2 6H2z" />
      <path className="wood" d="M18 32h4v15h-4zM10 48q10 -3 20 0v2H10z" />
      <path className="t-cake" d="M9 26V17h22v9zM12 17V11h16v6z" />
      <path
        className="t-icing"
        d="M9 17h22v1.6q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0q-1.4 2.2 -2.75 0z"
      />
      <path
        className="t-icing"
        d="M12 11h16v1.4q-1.3 2 -2.65 0q-1.3 2 -2.65 0q-1.3 2 -2.65 0q-1.3 2 -2.65 0q-1.3 2 -2.65 0q-1.3 2 -2.75 0z"
      />
      {[14, 20, 26].map((x, i) => (
        <g key={x}>
          <rect className="t-candle" x={x - 0.6} y="6.5" width="1.2" height="4.5" />
          <ellipse className="flame" cx={x} cy="5.4" rx="0.8" ry="1.4" style={{ animationDelay: `${i * 0.25}s` }} />
        </g>
      ))}
      <g className="t-eyes">
        <ellipse cx="16.5" cy="22" rx="1.5" ry="1.8" />
        <ellipse cx="23.5" cy="22" rx="1.5" ry="1.8" />
      </g>
    </svg>

    <div className="floor" />
    <div className="rug" />

    {/* the defeated: half-eaten cakes lying on the floor, X-eyed */}
    <svg className="dead dl" viewBox="0 0 40 26" aria-hidden="true">
      <defs>
        <mask id="boo-bite-slice">
          <rect width="40" height="26" fill="#fff" />
          <circle cx="31" cy="8" r="4.6" fill="#000" />
          <circle cx="36.5" cy="12.6" r="3.8" fill="#000" />
        </mask>
      </defs>
      <ellipse className="d-shadow" cx="20" cy="23" rx="18" ry="2" />
      <g mask="url(#boo-bite-slice)">
        <path className="d-sponge" d="M3 22h34V6z" />
        <path className="d-cream" d="M10.4 18.5H37V17H13.6zM21.1 13.5H37V12H24.3z" />
        <path className="d-icing-line" d="M3 22L37 6" />
      </g>
      <XEyes
        at={[
          [25, 15.3],
          [31, 15.3],
        ]}
        s={1.1}
      />
      <path className="d-tongue" d="M27 19.6h2.4v1.4a1.2 1.2 0 0 1 -2.4 0z" />
      <circle className="d-cherry" cx="7" cy="23" r="1.8" />
      <path className="d-stem" d="M7 21.2q.4 -2 2 -2.6" />
      <circle className="crumb" cx="34" cy="21.4" r="0.7" />
      <circle className="crumb" cx="38" cy="22" r="0.5" />
      <circle className="crumb" cx="36" cy="19.6" r="0.5" />
    </svg>

    <svg className="dead dr" viewBox="0 0 40 30" aria-hidden="true">
      <defs>
        <mask id="boo-bite-round">
          <rect width="40" height="30" fill="#fff" />
          <circle cx="33" cy="10" r="6" fill="#000" />
          <circle cx="36" cy="18" r="5" fill="#000" />
        </mask>
      </defs>
      <ellipse className="d-plate" cx="20" cy="26.6" rx="18" ry="3" />
      <g mask="url(#boo-bite-round)">
        <path className="d-icing" d="M6 12h28v13a14 3.4 0 0 1 -28 0z" />
        <path className="d-cream" d="M6 18h28v1.4H6z" />
        <ellipse className="d-top" cx="20" cy="12" rx="14" ry="4" />
        <path className="d-sponge" d="M29 12h6v14h-6z" opacity="0.9" />
      </g>
      <g className="d-fork" transform="rotate(-24 12 10)">
        <path d="M11.4 11V0h1.2v11z" />
        <path d="M10 0v-4h.5v3h.9v-3h.5v3h.9v-3h.5v3h.9v-3h.5V0q0 1 -1 1h-2.6q-1 0 -1 -1z" />
      </g>
      <XEyes
        at={[
          [15, 21.5],
          [22, 21.5],
        ]}
      />
      <path className="d-mouth" d="M16.6 25q1 -1 2 0t2 0" />
      <path className="d-candle" d="M30 27.6l6 -1.6.4 1.2-6 1.6z" />
      <circle className="crumb" cx="31" cy="25" r="0.7" />
      <circle className="crumb" cx="35" cy="24" r="0.6" />
    </svg>

    <svg className="dead dc" viewBox="0 0 24 18" aria-hidden="true">
      <ellipse className="d-shadow" cx="12" cy="16" rx="11" ry="1.6" />
      <g transform="rotate(80 12 10)">
        <path d="M6 10h12l-1.8 7H7.8z" fill="#c98a4b" />
        <path d="M5 10.5c0-4 3-6.5 7-6.5s7 2.5 7 6.5z" className="d-frost" />
      </g>
      <path className="d-frost" d="M2 16q2 -3 5 -2t3 2z" />
      <XEyes
        at={[
          [15, 8],
          [15, 11.4],
        ]}
        s={0.9}
      />
    </svg>

    {DUST.map(([l, d, s], i) => (
      <b key={i} style={{ left: `${l}%`, animationDelay: `${d}s`, animationDuration: `${s}s` }} />
    ))}
  </>
);
