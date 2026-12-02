import { STARS } from "@/components/companion/scenes/types";

/* London at dusk (Earl the teacup). Every piece stands on one ground line,
   `bottom: 18%` in london.css: the far skyline, the clock tower (back, right,
   most of the scene's height), the railing and the street lamp (front, left,
   a quarter of the height). Below the line: the embankment wall and the river. */

const WINDOWS: [number, number, number][] = [
  [3, 31, 0],
  [18, 25, 1.4],
  [21, 30, 3.1],
  [54, 27, 2.2],
  [63, 32, 0.7],
  [72, 29, 3.8],
  [90, 31, 1.9],
];

export const LondonScene = () => (
  <>
    {STARS.slice(0, 9).map(([l, t, d], i) => (
      <i key={i} style={{ left: `${l}%`, top: `${t * 0.45}%`, animationDelay: `${d}s` }} />
    ))}
    <em className="moon" />

    <svg className="far" viewBox="0 0 100 40" aria-hidden="true">
      <path d="M0 40V28h5v-4h1v-3h1v3h5v6h4v-8h8v5h3v-9l2-3 2 3v9h3v-3h2v-4h1a5 5 0 0 1 10 0h1v4h2v3h4v-4h6v3h2v-6h1v6h5v3h4v-5h6v4h4v-6h2v-3h1v3h5v5h6v-2h6v15z" />
      <path d="M41.4 15.4h1.2v-3.6h-1.2z" />
      {WINDOWS.map(([x, y, d], i) => (
        <rect key={i} className="win" x={x} y={y} width="1.3" height="1.3" style={{ animationDelay: `${d}s` }} />
      ))}
    </svg>

    <svg className="tower" viewBox="0 0 22 200" aria-hidden="true">
      <path d="M10.6 8V1h0.8v7zM4.5 38l1-7 1 7zM15.5 38l1-7 1 7zM5.5 38L11 8l5.5 30zM4.5 40v-2h13v2zM5.5 55V40h11v15zM2.5 55l1-6 1 6zM17.5 55l1-6 1 6zM2.5 58v-3h17v3zM4 81V58h14v23zM3.5 84v-3h15v3zM4.5 200V84h13v116z" />
      <path className="side" d="M11 38V8l5.5 30zM11 55V40h5.5v15zM11 81V58h7v23zM11 200V84h6.5v116z" />
      <rect className="slit" x="7.5" y="43" width="1.6" height="9" rx="0.8" />
      <rect className="slit" x="12.9" y="43" width="1.6" height="9" rx="0.8" />
      {[96, 120, 144, 168].map((y) => (
        <g key={y}>
          <rect className="slit" x="7" y={y} width="1.2" height="10" />
          <rect className="slit" x="13.8" y={y} width="1.2" height="10" />
        </g>
      ))}
      <circle className="face" cx="11" cy="69.5" r="5" />
      <path className="hands" d="M11 69.5V66.3M11 69.5h2.6" />
    </svg>

    <s style={{ top: "50%" }} />
    <s style={{ top: "64%", animationDelay: "-6s" }} />

    <div className="bank">
      <b style={{ left: "6%", top: "38%" }} />
      <b style={{ right: "8%", top: "62%", animationDelay: "-2s" }} />
      <b style={{ left: "22%", top: "80%", animationDelay: "-3.5s" }} />
    </div>
    <div className="rail" />

    <svg className="lamp" viewBox="0 0 30 90" aria-hidden="true">
      <defs>
        <radialGradient id="london-lamp-glow">
          <stop offset="0" stopColor="#ffd470" stopOpacity="0.8" />
          <stop offset="0.35" stopColor="#ffbe50" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffbe50" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="glow" cx="15" cy="22" r="15" fill="url(#london-lamp-glow)" />
      <path d="M10 90v-3h10v3zM11.5 87l1-6h5l1 6zM14 81V34h2v47zM13 62v-2h4v2zM11 37.5V36h8v1.5zM14.5 11V8h1v3zM11 16l4-5 4 5zM11 27h8l-1.5 3h-5zM14 30h2v4h-2z" />
      <rect className="face" x="11.5" y="16" width="7" height="11" />
      <path d="M14.7 16h0.6v11h-0.6z" />
    </svg>

    <s style={{ top: "78%", animationDelay: "-11s" }} />
  </>
);
