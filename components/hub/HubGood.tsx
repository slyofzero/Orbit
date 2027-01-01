// What a Hub item looks like on a stall: a question bank is a sack of spice, a plan a folded map, a mock test an alarm
// clock and a programming set a lacquered stacking toy. Each drawing grows with what is in the item.

import { cx } from "@/components/utils/cx";
import type { HubEntry } from "@/lib/hub";
import { stallOf, type HubStallKey } from "@/lib/hubShelves";
import { starPath } from "@/lib/rooftop";

const CLOTH = [1, 2, 3, 4, 5].map((n) => `var(--today-cloth-${n})`);
const SPICE = [
  "#d99a2b",
  "#b8432b",
  "#7d8f3c",
  "#a8642f",
  "#e0b64a",
  "#8e3b46",
  "#5f7f4f",
  "#c97b2d",
  "#9a5a34",
  "#d8a15a",
];
const LACQUER = ["#d4593a", "#f6b64b", "#3f7f9e", "#5d9a6b", "#93577f"];
const INK = "var(--book-ink)";
const PAPER = "#fff6e0";

interface DrawingProps {
  /** Questions, or days of a plan. */
  n: number;
  /** Picks the colours. */
  look: number;
}

/** The heap is as tall as the bank is big; the card in it says how many questions. */
function Sack({ n, look }: DrawingProps) {
  const heap = 12 + Math.min(1, n / 640) * 44;
  const top = 74 - heap;
  return (
    <>
      <path d={`M60 ${top + 12}V${top - 14}`} stroke="var(--wood-dark)" strokeWidth={3} />
      <path d={`M20 76C34 76 40 ${top} 60 ${top}S86 76 100 76Z`} fill={SPICE[look % SPICE.length]} />
      <path d={`M60 ${top}C80 ${top} 86 76 100 76H70C76 50 70 ${top + 6} 60 ${top}Z`} opacity={0.16} />
      {Array.from({ length: 9 }, (_, i) => {
        const x = 32 + i * 7;
        const y = 72 - heap * (1 - ((x - 60) / 40) ** 2) * (0.25 + ((i * 37) % 50) / 100);
        return <circle key={i} cx={x} cy={Math.round(y * 10) / 10} r={1.8} fill="#fff" opacity={0.35} />;
      })}
      <path d="M13 78C4 112 12 130 24 130H96C108 130 116 112 107 78Z" fill="#c9a06c" />
      <path d="M84 78H107C116 112 108 130 96 130H78C92 116 90 96 84 78Z" fill="#8f6238" opacity={0.45} />
      <path
        d="M30 92L34 126M46 92V128M62 92V128M20 104H98M22 116H98"
        stroke="#8f6238"
        strokeWidth={1.6}
        opacity={0.4}
      />
      <rect x={8} y={70} width={104} height={14} rx={7} fill="#dfbd8c" />
      <path d="M14 80H106" stroke="#8f6238" strokeWidth={2} opacity={0.4} />
      <g transform={`rotate(-4 60 ${top - 20})`}>
        <rect x={34} y={top - 34} width={52} height={25} rx={2} fill={PAPER} />
        <text
          x={60}
          y={top - 15}
          textAnchor="middle"
          fontSize={n > 999 ? 17 : 19}
          fill={INK}
          className="font-display font-semibold"
        >
          {n}
        </text>
      </g>
    </>
  );
}

/** One panel for about every two weeks. */
function FoldedMap({ n, look }: DrawingProps) {
  const panels = Math.min(8, Math.max(2, Math.round(n / 15)));
  const width = 100 / panels;
  const points = Array.from({ length: panels }, (_, i): [number, number] => [
    10 + (i + 0.5) * width,
    104 - (i / (panels - 1)) * 34 + (i % 2 ? 7 : -3),
  ]);
  return (
    <>
      {points.map((_, i) => {
        const x = 10 + i * width;
        const up = i % 2 === 1;
        return (
          <g key={i}>
            <path
              d={`M${x} ${up ? 60 : 48}L${x + width} ${up ? 48 : 60}V${up ? 118 : 130}L${x} ${up ? 130 : 118}Z`}
              fill={CLOTH[look % CLOTH.length]}
            />
            {up && <path d={`M${x} 60L${x + width} 48V118L${x} 130Z`} opacity={0.18} />}
          </g>
        );
      })}
      <path
        d={`M${points.map((point) => point.join(" ")).join("L")}`}
        fill="none"
        stroke="var(--today-line)"
        strokeWidth={2.6}
        strokeDasharray=".1 6"
        strokeLinecap="round"
      />
      {points.map(([x, y], i) => (
        <path key={i} d={starPath(x, y, 7.5)} fill="#ffd27d" />
      ))}
    </>
  );
}

const onDial = (turn: number, r: number): [number, number] => [
  60 + r * Math.sin(turn * 2 * Math.PI),
  84 - r * Math.cos(turn * 2 * Math.PI),
];
const fixed = (n: number) => Math.round(n * 100) / 100;

/** The painted slice grows with the questions in the test. */
function TestClock({ n, look }: DrawingProps) {
  const turn = Math.min(0.49, Math.max(0.05, n / 300));
  const [edgeX, edgeY] = onDial(turn, 30).map(fixed);
  const [handX, handY] = onDial(turn, 17).map(fixed);
  const cloth = CLOTH[look % CLOTH.length];
  return (
    <>
      <path d="M36 122L28 131M84 122L92 131" stroke="var(--wood-dark)" strokeWidth={7} strokeLinecap="round" />
      <path d="M26 50A17 17 0 0 1 52 34ZM94 50A17 17 0 0 0 68 34Z" fill={cloth} />
      <path d="M60 40V28M52 27H68" stroke="var(--wood-dark)" strokeWidth={5} strokeLinecap="round" />
      <circle cx={60} cy={84} r={43} fill={cloth} />
      <path d="M86 50A43 43 0 0 1 48 125A48 48 0 0 0 86 50Z" opacity={0.18} />
      <circle cx={60} cy={84} r={33} fill={PAPER} />
      <path d={`M60 84V54A30 30 0 0 1 ${edgeX} ${edgeY}Z`} fill="var(--glow)" />
      {Array.from({ length: 12 }, (_, i) => {
        const [x, y] = onDial(i / 12, 28).map(fixed);
        return <circle key={i} cx={x} cy={y} r={i % 3 ? 1.3 : 2.4} fill={INK} />;
      })}
      <path d={`M60 84V60M60 84L${handX} ${handY}`} stroke={INK} strokeWidth={3.6} strokeLinecap="round" />
      <circle cx={60} cy={84} r={4} fill={INK} />
    </>
  );
}

/** A ring for every six problems, up to five. */
function StackingToy({ n, look }: DrawingProps) {
  const rings = Math.min(5, Math.max(1, Math.ceil(n / 6)));
  const head = 114 - rings * 16;
  return (
    <>
      <path d={`M60 130V${head}`} stroke="#dd9c68" strokeWidth={7} />
      {Array.from({ length: rings }, (_, i) => {
        const width = 92 - i * 11;
        const y = 114 - i * 16;
        return (
          <g key={i}>
            <rect x={60 - width / 2} y={y} width={width} height={15} rx={7.5} fill={LACQUER[(i + look) % 5]} />
            <rect x={60 + width / 4} y={y} width={width / 4} height={15} rx={7.5} opacity={0.17} />
            <rect x={67 - width / 2} y={y + 3} width={width * 0.35} height={3} rx={1.5} fill="#fff" opacity={0.5} />
          </g>
        );
      })}
      <circle cx={60} cy={head + 4} r={13} fill="#f2c48e" />
      <path d={`M47 ${head}A13 13 0 0 1 73 ${head}Z`} fill="#d4593a" />
      <circle cx={56} cy={head + 5} r={1.6} fill={INK} />
      <circle cx={64} cy={head + 5} r={1.6} fill={INK} />
    </>
  );
}

const DRAWING: Record<HubStallKey, (props: DrawingProps) => React.ReactNode> = {
  bank: Sack,
  plan: FoldedMap,
  mock: TestClock,
  programming: StackingToy,
};

/** One good by itself. */
export function HubDrawing({ kind, n, look = 0, className }: DrawingProps & { kind: HubStallKey; className?: string }) {
  const Drawing = DRAWING[kind];
  return (
    <svg viewBox="0 0 120 132" aria-hidden="true" className={cx("overflow-visible", className)}>
      <Drawing n={n} look={look} />
    </svg>
  );
}

/** The good of an entry. */
export function HubGood({ entry, look, className }: { entry: HubEntry; look: number; className?: string }) {
  const n = entry.kind === "plan" ? entry.span : entry.practice + entry.programming + entry.mockQuestions;
  return <HubDrawing kind={stallOf(entry)} n={n} look={look} className={className} />;
}
