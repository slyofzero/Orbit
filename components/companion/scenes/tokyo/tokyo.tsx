import type { CSSProperties } from "react";
import { txt } from "@/components/utils/txt";

/* Neon Tokyo on a rainy night (Miso the cat). Two buildings close in on the
   sides, hung with glowing signs; between them a far skyline with blinking
   beacons, power lines and a holographic koi swimming over the street. Every
   piece stands on one ground line, `bottom: 18%` in tokyo.css. Below the line:
   wet asphalt that mirrors the neon, with ripples where the rain lands. People
   with umbrellas cross now and then; the rain falls the whole height (each <i>
   is the scene's full height, so translateY(100%) carries its streak down). */

type Sign = { text: string; tone: string; at: CSSProperties; shape?: "round" | "box"; flicker?: boolean };

const LEFT_SIGNS: Sign[] = [
  { text: "カラオケ", tone: "cyan", at: { top: "9%", right: "-9px" } },
  { text: "酒", tone: "magenta", at: { top: "37%", right: "-7px" }, shape: "round" },
  { text: "ラーメン", tone: "red", at: { top: "53%", left: "3px" }, flicker: true },
];

const RIGHT_SIGNS: Sign[] = [
  { text: "居酒屋", tone: "magenta", at: { top: "23%", left: "-9px" } },
  { text: "薬", tone: "green", at: { top: "45%", left: "-7px" }, shape: "box" },
  { text: "喫茶", tone: "yellow", at: { top: "57%", right: "4px" }, flicker: true },
];

// lit windows, [left %, top %, delay]
const LEFT_WINDOWS: [number, number, number][] = [
  [10, 4, 0],
  [40, 24, 1.8],
  [12, 31, 3.1],
  [42, 70, 0.9],
  [14, 82, 2.4],
];
const RIGHT_WINDOWS: [number, number, number][] = [
  [56, 22, 1.2],
  [74, 35, 0],
  [30, 70, 2.7],
  [62, 78, 1.6],
  [80, 88, 3.4],
];

const SignBox = ({ s }: { s: Sign }) => (
  <span className={`sign ${s.tone} ${s.shape ?? "tall"} ${s.flicker ? "flicker" : ""}`} style={s.at}>
    {txt(s.text)}
  </span>
);

const Building = ({ side, signs, windows }: { side: string; signs: Sign[]; windows: [number, number, number][] }) => (
  <div className={`bldg ${side}`}>
    {windows.map(([l, t, d], i) => (
      <u key={i} style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />
    ))}
    {side === "right" && (
      <div className="screen">
        <span>{txt("夢")}</span>
      </div>
    )}
    {signs.map((s) => (
      <SignBox key={s.text} s={s} />
    ))}
  </div>
);

const Walker = ({ back, delay }: { back?: boolean; delay: string }) => (
  <div className={`walk ${back ? "back" : ""}`} style={{ animationDelay: delay }}>
    <svg viewBox="0 0 20 30" aria-hidden="true">
      <g className="person">
        <path className="leg" d="M8.6 22l-1.4 7.6" />
        <path className="leg two" d="M11.4 22l1.4 7.6" />
        <path d="M7 15.6h6l1 7.4H6z" />
        <circle cx="10" cy="13.4" r="2.2" />
        <path className="handle" d="M10 10.6v7" />
      </g>
      <path
        className="umbrella"
        d="M0.6 11.2Q10 0.2 19.4 11.2Q17 10 14.7 11Q12.4 10 10 11Q7.6 10 5.3 11Q3 10 0.6 11.2z"
      />
      <path className="shine" d="M4 8Q8 3.4 12.6 3.2" />
    </svg>
  </div>
);

// rain streaks, [left %, delay s, duration s]
const RAIN: [number, number, number][] = Array.from({ length: 26 }, (_, i) => [
  (i * 37 + 11) % 100,
  ((i * 0.53) % 1.4) + i * 0.07,
  0.85 + (i % 5) * 0.12,
]);

const REFLECTIONS: [string, string, number][] = [
  ["cyan", "18%", 0],
  ["magenta", "30%", 1.1],
  ["red", "6%", 2.3],
  ["magenta", "68%", 0.6],
  ["green", "64%", 1.8],
  ["yellow", "86%", 2.9],
];

const RIPPLES: [number, number, number][] = [
  [12, 30, 0],
  [36, 62, 0.7],
  [58, 22, 1.3],
  [80, 54, 0.4],
  [24, 80, 1.9],
  [70, 84, 1.1],
];

export const TokyoScene = () => (
  <>
    <svg className="far" viewBox="0 0 100 90" aria-hidden="true">
      <path d="M0 90V40h8v-6h6v56zM18 90V22h4v-8h1v8h5v68zM31 90V48h10v42zM42 90V8l3-4 3 4v82zM52 90V30h9v60zM63 90V16h3V6h1v10h4v74zM75 90V44h12v46zM89 90V28h11v62z" />
      {[
        [20, 30],
        [24, 52],
        [44, 20],
        [46, 46],
        [55, 40],
        [58, 64],
        [65, 30],
        [68, 58],
        [34, 60],
        [92, 40],
        [96, 70],
        [4, 54],
        [79, 60],
      ].map(([x, y], i) => (
        <rect
          key={i}
          className="win"
          x={x}
          y={y}
          width="1.4"
          height="1"
          style={{ animationDelay: `${(i * 0.7) % 4}s` }}
        />
      ))}
      <circle className="beacon" cx="45" cy="4" r="1" />
      <circle className="beacon" cx="66.5" cy="6" r="0.9" style={{ animationDelay: "-0.8s" }} />
      <circle className="beacon" cx="22.5" cy="14" r="0.8" style={{ animationDelay: "-1.4s" }} />
    </svg>

    <svg className="koi" viewBox="0 0 40 14" aria-hidden="true">
      <path d="M6 7C12 2 26 1 36 6C37 7 37 8 36 8.5C26 12.5 12 12 6 7zM6 7L0 2.5L2 7L0 11.5z" />
      <path d="M18 10.5l-3 3.5 5-2.5zM18 3.5l-2-3 5 2z" />
      <path className="scale" d="M14 5.4q2 1.6 0 3.2M19 4.6q2 2.4 0 4.8M24 4.4q2 2.6 0 5.2M29 4.8q2 2.2 0 4.4" />
      <circle cx="33" cy="6.6" r="0.7" />
    </svg>

    <svg className="wires" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 2Q50 12 100 4M0 8Q50 17 100 9M0 5Q40 14 100 15" />
    </svg>

    <Building side="left" signs={LEFT_SIGNS} windows={LEFT_WINDOWS} />
    <Building side="right" signs={RIGHT_SIGNS} windows={RIGHT_WINDOWS} />

    <Walker delay="-4s" />
    <Walker back delay="-19s" />

    <div className="street">
      {REFLECTIONS.map(([tone, left, d], i) => (
        <b key={i} className={tone} style={{ left, animationDelay: `${d}s` }} />
      ))}
      {RIPPLES.map(([l, t, d], i) => (
        <s key={i} style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />
      ))}
    </div>
    <em className="haze" />

    {RAIN.map(([l, d, s], i) => (
      <i key={i} style={{ left: `${l}%`, animationDelay: `${-d}s`, animationDuration: `${s}s` }} />
    ))}
  </>
);
