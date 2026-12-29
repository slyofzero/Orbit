// The Question pack's picture: an open kaavad, the painted wooden box with folding doors that Rajasthan's storytellers
// unfold panel by panel. Its panels show the Dasara elephants on their way through the town.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";

const INK = "#38251f";
const CREAM = "#fff0d0";
const GOLD = "#f6b64b";
const RED = "#c4472c";
const RED_DARK = "#93301b";
const GREEN = "#3f7f62";
const BLUE = "#3f7f9e";
const PLUM = "#93577f";
const PANELS = ["#f0cf8e", "#e7b25f", "#f3dcae", "#e7b25f", "#f0cf8e"];
const PANEL = 196;

/** An elephant walking to the right, 215 wide and 150 high, dressed for the day. */
function Elephant({ cloth, seat = false }: { cloth: string; seat?: boolean }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M82 104H106V150H80ZM120 100H142L146 148H122Z" fill="#6f6473" />
      <path d="M22 72Q10 84 13 104" fill="none" stroke="#8d8191" strokeWidth={4} />
      <path d="M13 104V113" stroke={INK} strokeWidth={6} />
      <path
        d="M20 80C18 45 50 28 90 28C112 28 126 34 134 42C140 28 162 24 175 38C187 49 187 66 185 82C185 102 187 116 196 119C201 120 203 115 202 109L211 110C213 126 205 134 194 132C176 128 169 110 167 94C160 98 150 96 144 90L142 150H115L113 113C100 117 84 117 70 113L68 150H40L37 110C26 104 20 94 20 80Z"
        fill="#8d8191"
      />
      <path d="M43 145H65M118 145H139" stroke={CREAM} strokeWidth={4} strokeDasharray="0.1 7.4" />
      <path d="M52 30Q78 24 106 29L110 88Q80 97 48 88Z" fill={cloth} />
      <path d="M49 80Q80 89 110 80" fill="none" stroke={GOLD} strokeWidth={5} />
      <path
        d="M50 93L57 101L64 95L72 103L80 97L88 103L95 95L103 101L109 92"
        fill="none"
        stroke={GOLD}
        strokeWidth={3}
      />
      <path d="M79 42L90 56L79 70L68 56Z" fill={GOLD} />
      <circle cx={79} cy={56} r={4} fill={cloth} />
      <path d="M134 44C114 38 104 60 110 82C116 99 135 96 141 78C145 62 143 50 134 44Z" fill="#776b7c" />
      <path d="M131 52C119 50 113 64 117 78" fill="none" stroke={CREAM} strokeWidth={2.6} strokeDasharray="0.1 6.5" />
      <path d="M150 32L172 36L162 60Z" fill={cloth} />
      <path d="M150 32L172 36L162 60Z" fill="none" stroke={GOLD} strokeWidth={3} />
      <path d="M179 74H184M179 84H185M180 94H186M182 104H189" stroke={GOLD} strokeWidth={3} />
      <path d="M156 66Q160 62 165 66" fill="none" stroke={INK} strokeWidth={3} />
      <path d="M163 88Q174 100 187 94Q178 90 172 82Z" fill={CREAM} />
      {seat && (
        <g>
          <path d="M56 28H102L108 14H50Z" fill={GOLD} />
          <path d="M56 21H102" stroke={RED} strokeWidth={3} strokeDasharray="0.1 7.6" />
          <path d="M58 14V-14M100 14V-14" stroke={RED_DARK} strokeWidth={4} />
          <path d="M48-12Q79-46 110-12Q79-20 48-12Z" fill={GOLD} />
          <path d="M79-31V-40" stroke={RED_DARK} strokeWidth={4} />
          <path d="M52-9Q79-16 106-9" fill="none" stroke={RED} strokeWidth={4} strokeDasharray="0.1 8" />
          <path d="M66 14Q79 2 92 14Z" fill={PLUM} />
        </g>
      )}
    </g>
  );
}

/** Somebody walking along, 100 high: with a flag, a drum or a long horn. */
function Walker({ shirt, turban, carries }: { shirt: string; turban: string; carries: "flag" | "drum" | "horn" }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M-5 58L-13 96M5 58L14 96" stroke={CREAM} strokeWidth={12} />
      <path d="M-13 98H-6M14 98H21" stroke={INK} strokeWidth={5} />
      <path d="M-12 30Q0 24 12 30L16 66Q0 72-16 66Z" fill={shirt} />
      <path d="M-14 59Q0 65 15 59" fill="none" stroke={GOLD} strokeWidth={3.5} />
      <circle cx={2} cy={16} r={11} fill="#8a5434" />
      <path d="M-11 13Q-10-4 4-3Q16-1 14 11Q2 4-11 13Z" fill={turban} />
      <path d="M-10 11Q-20 14-19 26" fill="none" stroke={turban} strokeWidth={5} />
      <path d="M7 16H7.1" stroke={INK} strokeWidth={3} />
      <path d="M4 21Q8 23 11 20" fill="none" stroke={INK} strokeWidth={2} />
      {carries === "flag" && (
        <g>
          <path d="M26 66V-34" stroke={RED_DARK} strokeWidth={4} />
          <path d="M26-34L-14-22L26-8Z" fill={RED} />
          <path d="M19-27L0-21.500L19-15Z" fill={GOLD} />
          <path d="M9 36L25 44" stroke="#8a5434" strokeWidth={6} />
        </g>
      )}
      {carries === "drum" && (
        <g>
          <path d="M-10 32L22 54" stroke={INK} strokeWidth={2.5} />
          <rect x={4} y={42} width={36} height={24} rx={8} fill={RED} />
          <path d="M6 45V63M38 45V63" stroke={CREAM} strokeWidth={5} />
          <path d="M12 44L19 64L26 44L33 64" fill="none" stroke={GOLD} strokeWidth={2.2} />
          <path d="M9 36L20 40M12 34L42 36" stroke="#8a5434" strokeWidth={6} />
        </g>
      )}
      {carries === "horn" && (
        <g>
          <path d="M13 19Q34 12 44-8" fill="none" stroke={GOLD} strokeWidth={5} />
          <path d="M36-12L54-6L50-20Z" fill={GOLD} />
          <path d="M9 36L27 14" stroke="#8a5434" strokeWidth={6} />
        </g>
      )}
    </g>
  );
}

/** A banni tree, whose leaves people give each other on the day. */
function Tree() {
  return (
    <g>
      <path d="M-6 0Q0-30-4-62H8Q4-30 10 0Z" fill="#7a4a30" />
      {[
        [0, -92, 30],
        [-28, -72, 22],
        [30, -72, 22],
      ].map(([x, y, r]) => (
        <g key={x}>
          <circle cx={x} cy={y} r={r} fill={GREEN} />
          <circle
            cx={x}
            cy={y}
            r={r * 0.66}
            fill="none"
            stroke={GOLD}
            strokeWidth={3}
            strokeDasharray="0.1 8"
            strokeLinecap="round"
          />
          <circle cx={x} cy={y} r={r * 0.25} fill={GOLD} />
        </g>
      ))}
    </g>
  );
}

/** One painted panel: a pointed arch cut into red wood, with a border of dots. */
function Panel({ at, ground, children }: { at: number; ground: string; children?: ReactNode }) {
  const arch = "M12 196V62Q14 34 44 30Q62 28 74 18Q86 8 98 6Q110 8 122 18Q134 28 152 30Q182 34 184 62V196Z";
  return (
    <g transform={`translate(${at} 0)`}>
      <rect width={PANEL} height={208} fill={RED} />
      <path d={arch} fill={ground} />
      <path d={arch} fill="none" stroke={GOLD} strokeWidth={4} />
      <path d="M12 180H184V196H12Z" fill={GREEN} />
      <path d="M22 188H176" stroke={GOLD} strokeWidth={4} strokeDasharray="0.1 14" strokeLinecap="round" />
      <path d="M20 16L27 9L20 2L13 9ZM176 16L183 9L176 2L169 9Z" fill={GOLD} transform="translate(0 4)" />
      {children}
      <path d="M0 0V208M196 0V208" stroke={RED_DARK} strokeWidth={4} />
    </g>
  );
}

export function StoryBox({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 -6 1180 226"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={cx("pointer-events-none block w-full", className)}
    >
      {/* the two outer doors, standing open */}
      <path d="M100 0L8 14V198L100 208Z" fill={RED_DARK} />
      <path d="M88 16L20 27V186L88 193Z" fill={BLUE} />
      <path d="M1080 0L1172 14V198L1080 208Z" fill={RED_DARK} />
      <path d="M1092 16L1160 27V186L1092 193Z" fill={BLUE} />
      {[54, 1126].map((x) => (
        <g key={x} transform={`translate(${x} 106)`}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
            <path
              key={angle}
              d="M0-8Q11-24 0-42Q-11-24 0-8Z"
              transform={`rotate(${angle}) scale(.7 .9)`}
              fill={angle % 90 ? GOLD : CREAM}
            />
          ))}
          <circle r={7} fill={RED} />
        </g>
      ))}
      <Panel at={100} ground={PANELS[0]}>
        <g transform="translate(60 88)">
          <Walker shirt={PLUM} turban={GOLD} carries="horn" />
        </g>
        <g transform="translate(130 88)">
          <Walker shirt={BLUE} turban={RED} carries="drum" />
        </g>
      </Panel>
      <Panel at={296} ground={PANELS[1]}>
        <g transform="translate(13 64) scale(.79)">
          <Elephant cloth={BLUE} />
        </g>
      </Panel>
      <Panel at={492} ground={PANELS[2]}>
        <g transform="translate(13 64) scale(.79)">
          <Elephant cloth={RED} seat />
        </g>
      </Panel>
      <Panel at={688} ground={PANELS[3]}>
        <g transform="translate(13 64) scale(.79)">
          <Elephant cloth={PLUM} />
        </g>
      </Panel>
      <Panel at={884} ground={PANELS[4]}>
        <g transform="translate(66 88)">
          <Walker shirt={GREEN} turban={PLUM} carries="flag" />
        </g>
        <g transform="translate(138 184) scale(.92)">
          <Tree />
        </g>
      </Panel>
      <path d="M96 206H1084V216H96Z" fill={RED_DARK} />
      <path d="M108 211H1072" stroke={GOLD} strokeWidth={3} strokeDasharray="0.1 16" strokeLinecap="round" />
    </svg>
  );
}
