// The Bookmarks page's picture: a tiger lying in tall grass, keeping the questions you marked. Its coat is filled with
// rows of dots and dashes, the way Gond painters from central India do it; the ribbon round its neck is a bookmark.

import { useMemo } from "react";
import { cx } from "@/components/utils/cx";
import { grassBlades, type Blade } from "@/lib/grass";

const WIDTH = 1180;
const GROUND = 190;
const INK = "#38251f";
const COAT = "#e08a45";
const COAT_DARK = "#bd6630";
const CREAM = "#fff0d0";
const GREENS = ["var(--leaf)", "var(--leaf-dark)", "var(--hill-3)"];

/** The dark bands over its back, each a leaf shape hanging from the line of the back. */
const BANDS = [
  "M150 70Q160 98 152 126Q143 98 141 71Z",
  "M176 65Q188 96 180 134Q169 98 166 67Z",
  "M204 63Q218 92 211 124Q198 94 193 63Z",
  "M232 63Q247 86 243 112Q227 92 221 62Z",
  "M262 68Q282 86 283 110Q262 96 250 65Z",
  "M294 80Q314 94 319 116Q298 106 284 75Z",
  "M322 100Q338 112 341 134Q324 124 314 92Z",
  "M262 134Q282 126 302 134Q282 140 262 134Z",
  "M258 146Q276 142 292 150Z",
];

function Grass({ blades }: { blades: Blade[] }) {
  return blades.map((blade) => (
    <g key={blade.path}>
      <path d={blade.path} fill={GREENS[blade.tone]} />
      {blade.seed &&
        [0, 1, 2, 3].map((n) => (
          <circle key={n} cx={blade.seed!.x} cy={blade.seed!.y + n * 7 - 4} r={3.4 - n * 0.4} fill="var(--glow)" />
        ))}
    </g>
  ));
}

function Tiger() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* tail, with its bands */}
      <path d="M330 146C388 150 402 108 378 74" fill="none" stroke={COAT} strokeWidth={15} />
      <path d="M362 143L357 130M385 128L372 120M394 104L380 101" stroke={INK} strokeWidth={6} />
      <path d="M386 84Q381 72 376 70" fill="none" stroke={INK} strokeWidth={15} />
      {/* body and haunch */}
      <path d="M58 176C44 120 78 80 128 72C180 60 246 56 290 76C334 94 350 134 344 176Z" fill={COAT} />
      <path d="M244 176C236 132 262 112 294 114C326 116 346 142 344 176Z" fill={COAT_DARK} opacity={0.35} />
      <g fill="none" stroke={CREAM} strokeWidth={2.6} strokeDasharray="0.1 8" opacity={0.75}>
        <path d="M112 88C176 70 246 68 292 92C318 106 332 130 334 164" />
        <path d="M112 102C176 84 240 82 282 104" />
        <path d="M112 116C170 98 226 98 262 114" />
        <path d="M114 130C164 114 212 114 244 126" />
      </g>
      <g fill="none" stroke={COAT_DARK} strokeWidth={2.6} strokeDasharray="7 8" opacity={0.8}>
        <path d="M112 95C176 77 243 75 287 98" />
        <path d="M112 109C172 91 232 90 270 109" />
        <path d="M112 123C168 106 218 106 252 120" />
      </g>
      {BANDS.map((band) => (
        <path key={band} d={band} fill={INK} />
      ))}
      <path d="M118 140C160 132 214 138 238 176H112Z" fill={CREAM} opacity={0.9} />
      {/* paws */}
      <path d="M36 176C30 160 44 152 62 154L142 158C154 160 156 172 148 176Z" fill={COAT} />
      <path d="M36 176C31 164 40 156 54 156C64 158 66 170 60 176Z" fill={CREAM} />
      <path d="M43 175V168M51 175V168" stroke={INK} strokeWidth={2.4} />
      <path d="M92 156L96 168M108 157L112 169M124 158L128 169" stroke={INK} strokeWidth={4.5} />
      <path d="M246 176C244 162 262 158 276 164C284 168 284 174 280 176Z" fill={CREAM} />
      {/* the bookmark round its neck */}
      <path d="M66 118Q96 140 134 116L138 126Q100 152 64 130Z" fill="var(--brick)" />
      <path d="M94 136H114V172L104 163L94 172Z" fill="var(--brick)" />
      <path d="M99 141V156M109 141V156" stroke={CREAM} strokeWidth={1.8} strokeDasharray="0.1 5" />
      {/* head */}
      <g>
        <circle cx={58} cy={42} r={15} fill={COAT} />
        <circle cx={58} cy={43} r={8} fill={INK} />
        <circle cx={138} cy={42} r={15} fill={COAT} />
        <circle cx={138} cy={43} r={8} fill={INK} />
        <path
          d="M98 30C130 30 150 48 150 76C158 84 154 100 142 104C132 124 116 130 98 130C80 130 64 124 54 104C42 100 38 84 46 76C46 48 66 30 98 30Z"
          fill={COAT}
        />
        <path d="M44 86C40 100 50 106 62 108C68 100 66 90 58 84Z" fill={CREAM} />
        <path d="M152 86C156 100 146 106 134 108C128 100 130 90 138 84Z" fill={CREAM} />
        <path d="M70 62C78 54 88 58 90 68C84 74 74 74 70 62Z" fill={CREAM} />
        <path d="M126 62C118 54 108 58 106 68C112 74 122 74 126 62Z" fill={CREAM} />
        <ellipse cx={98} cy={106} rx={27} ry={20} fill={CREAM} />
        {/* forehead and cheeks */}
        <path d="M94 30H102L100 54H96ZM80 33Q86 42 84 52Q76 44 74 36ZM116 33Q110 42 112 52Q120 44 122 36Z" fill={INK} />
        <path d="M82 58Q98 66 114 58Q98 62 82 58Z" fill={INK} stroke={INK} strokeWidth={2} />
        <path
          d="M47 74Q56 76 62 84Q52 84 45 80ZM43 92Q54 92 61 98Q50 100 43 96ZM149 74Q140 76 134 84Q144 84 151 80ZM153 92Q142 92 135 98Q146 100 153 96Z"
          fill={INK}
        />
        {/* sleepy eyes, nose, mouth */}
        <path d="M70 78Q79 86 88 78M108 78Q117 86 126 78" fill="none" stroke={INK} strokeWidth={4} />
        <path d="M88 92Q98 88 108 92Q106 102 98 104Q90 102 88 92Z" fill="var(--brick-dark)" />
        <path d="M98 104V110M86 112Q93 118 98 110Q103 118 110 112" fill="none" stroke={INK} strokeWidth={2.8} />
        <path
          d="M80 104H80.1M77 111H77.1M84 110H84.1M116 104H116.1M119 111H119.1M112 110H112.1"
          stroke={INK}
          strokeWidth={3}
        />
      </g>
    </g>
  );
}

export function TigerGrass({ className }: { className?: string }) {
  const behind = useMemo(() => grassBlades(WIDTH, GROUND, 158, 74, 1), []);
  const front = useMemo(() => grassBlades(WIDTH, GROUND, 62, 80, 2), []);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${GROUND}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cx("pointer-events-none block w-full", className)}
    >
      <Grass blades={behind} />
      <g transform="translate(410 6)">
        <Tiger />
      </g>
      <Grass blades={front} />
    </svg>
  );
}
