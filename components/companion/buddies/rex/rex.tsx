import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

// 22 × 18 pixels, 3.6 units each. g body, d dark (spikes, smile, arm, feet),
// b belly, p cheek, t tooth. A round head, a curled-up tail, stubby legs.
const REX = [
  "...............ggggg..",
  "..............ggggggg.",
  ".............ggggggggg",
  ".............ggggggggg",
  ".............ggpgggggg",
  ".............ggggdtddg",
  ".............gggggggg.",
  ".g.......d.gggggggg...",
  ".g..d.d.gggggggggggdd.",
  ".gggggggggggggggggg.d.",
  "..gggggggggggbbbbbg...",
  "...ggggggggbbbbbbgg...",
  ".....ggggggbbbbbbgg...",
  "......gggggbbbbbgg....",
  ".......ggggbbbbgg.....",
  "......gggg...gggg.....",
  ".......ggg...ggg......",
  "......dddd...dddd.....",
];
const REX_COL: Record<string, string> = { g: "#4fc15a", d: "#2a8a3a", b: "#d4f59a", p: "#ff8fa3", t: "#ffffff" };
const PX = 3.6;
const TOP = 22;
const at = (x: number, y: number) => ({ x: x * PX, y: TOP + y * PX });

// a pixel beret on top of the head, tipped to the left: [col, row (above the head), colour]
const BERET: [number, number, string][] = [
  [16, -3, "#2a2340"],
  [15, -2, "#3a3158"],
  [16, -2, "#2a2340"],
  [17, -2, "#2a2340"],
  [18, -2, "#2a2340"],
  ...[14, 15, 16, 17, 18, 19, 20].map((x): [number, number, string] => [x, -1, "#2a2340"]),
];
const inBeret = (x: number, y: number) => BERET.some(([bx, by]) => bx === x && by === y);

const filled = (x: number, y: number) => (REX[y]?.[x] ?? ".") !== ".";

// neon rim light (dark theme only, see rex.css): pink where the sun behind
// catches a top edge, cyan on the back-facing (left) edges. Only on the outline
// (not the belly, cheek or smile), not on the feet, not under the beret.
const RIM_TOP: [number, number][] = [];
const RIM_LEFT: [number, number][] = [];
REX.forEach((row, y) =>
  [...row].forEach((c, x) => {
    if (!"gd".includes(c) || y > 15 || (c === "d" && y === 5)) return;
    if (!filled(x, y - 1) && !inBeret(x, y - 1)) RIM_TOP.push([x, y]);
    if (!filled(x - 1, y)) RIM_LEFT.push([x, y]);
  }),
);

// hover boots over the two feet: first col (each is 4 cols wide)
const BOOTS = [6, 13];

export const Rex = () => (
  <>
    <ellipse cx="42" cy="93" rx="30" ry="4" fill="rgba(0,0,0,0.28)" />
    <g className="rex-hover">
      {BOOTS.map((x) => (
        <ellipse key={x} cx={(x + 2) * PX - 7} cy="92.5" rx="9" ry="2.2" />
      ))}
    </g>
    <g className="body" shapeRendering="crispEdges">
      <g transform="translate(-7 0)">
        {REX.flatMap((row, y) =>
          [...row].map((c, x) =>
            c === "." ? null : <rect key={`${x}-${y}`} {...at(x, y)} width="3.7" height="3.7" fill={REX_COL[c]} />,
          ),
        )}
        <g className="rex-rim">
          {RIM_TOP.map(([x, y]) => (
            <rect key={`t${x}-${y}`} className="rt" {...at(x, y)} width="3.7" height="1.1" />
          ))}
          {RIM_LEFT.map(([x, y]) => (
            <rect key={`l${x}-${y}`} className="rl" {...at(x, y)} width="1.1" height="3.7" />
          ))}
        </g>
        <rect x="57.6" y="26.4" width="7.4" height="7.4" fill="#fff" />
        <g className="pupils">
          <rect x="61" y="28.2" width="3.7" height="4.4" fill="#111" />
          <rect x="61.6" y="28.8" width="1.3" height="1.3" fill="#fff" />
        </g>
        <rect className="lid" x="57.6" y="26.4" width="7.4" height="7.4" fill="#4fc15a" />
        <g className="rex-boots">
          {BOOTS.map((x) => {
            const left = x * PX;
            const top = TOP + 16.7 * PX;
            return (
              <g key={x}>
                <rect x={left} y={top} width={4 * PX + 0.1} height="4.8" fill="#2a2340" />
                <rect x={left} y={top} width={4 * PX + 0.1} height="1.1" fill="#59f3ff" />
                <rect x={left + 1.2} y={top + 2.4} width="2" height="1.2" fill="#ff4fd8" />
                <g className="jet">
                  <rect x={left + 2.2} y={top + 5.4} width="2.2" height="1.8" fill="#59f3ff" />
                  <rect x={left + 9.9} y={top + 5.4} width="2.2" height="1.8" fill="#59f3ff" />
                  <rect x={left + 2.7} y={top + 7.2} width="1.2" height="1.4" fill="#e9fdff" />
                  <rect x={left + 10.4} y={top + 7.2} width="1.2" height="1.4" fill="#e9fdff" />
                </g>
              </g>
            );
          })}
        </g>
        <g className="rex-shades">
          <defs>
            <linearGradient id="rex-lens" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#59f3ff" />
              <stop offset="0.5" stopColor="#7a3cff" />
              <stop offset="1" stopColor="#ff4fd8" />
            </linearGradient>
            <clipPath id="rex-lens-clip">
              <rect x="54" y="26.4" width="23.4" height="5.4" />
            </clipPath>
          </defs>
          <rect x="50.4" y="27.4" width="4" height="1.8" fill="#1b1030" />
          <rect x="53.2" y="25.4" width="25.4" height="7.4" fill="#1b1030" />
          <rect x="54" y="26.4" width="23.4" height="5.4" fill="url(#rex-lens)" />
          <g clipPath="url(#rex-lens-clip)">
            <path className="glint" d="M55 31.8l3-5.4h2.2l-3 5.4zM59.4 31.8l3-5.4h1l-3 5.4z" fill="#fff" />
          </g>
        </g>
        <g className="rex-beret">
          {BERET.map(([x, y, c]) => (
            <rect key={`${x}${y}`} {...at(x, y)} width="3.7" height="3.7" fill={c} />
          ))}
          {BERET.filter(([x, y]) => !inBeret(x, y - 1)).map(([x, y]) => (
            <rect key={`r${x}${y}`} className="rt" {...at(x, y)} width="3.7" height="1.1" />
          ))}
        </g>
        <Extras hat={[66, 30]} />
      </g>
    </g>
  </>
);

export const REX_BUDDY: Buddy = {
  id: "rex",
  name: "Rexy the T-rex",
  scene: "paris",
  special: { from: 10, to: 11, name: "Rampage" },
  art: Rex,
  react: {
    supernova: "ROAR! That exploded harder than the meteor that got my family.",
    nebula: "Pixel clouds. Very retro. I approve.",
    shooting: "Wish on a meteor? Bold choice.",
    comet: "Another space rock? Please not again.",
    cluster: "Sparkles! Sparkles are fine.",
    aurora: "Disco lights in the sky! Level up!",
    saturn: "A planet with a hoop! Bonus stage!",
    asteroid: "Oh no. Not this again.",
    impact: "Hit! Game over, man. Game over.",
    rings: "The rings left! Insert coin to continue.",
  },
  lines: {
    chat: [
      "ROAR! Time to study.",
      "My arms are tiny, my goals are huge.",
      "Bonjour! Study like a prehistoric legend.",
      "Bonjour from 2099. ROAR.",
      "Neon Paris, tiny arms, big plans.",
      "The beret stays on. The studying goes on.",
      "Extinction is not on today's schedule.",
      "Press start on the next topic.",
      "Fossilised habits can be changed.",
      "Rawr means keep going.",
      "One more level. One more problem.",
    ],
    sleep: [
      "zzz… RAWR… zzz…",
      "zzz… dreaming of tiny arms… rawr…",
      "Five more minutes… then ROAR… zzz…",
      "Shhh. Dinosaur is hibernating.",
    ],
    night: [
      "Night level unlocked: study mode.",
      "Rawr. Quiet reading. Tiny arms hold the book.",
      "Evening quest: finish one topic.",
      "Lamp on. Press start.",
    ],
    party: [
      "ROAR! All tasks done! Party level unlocked!",
      "Victory stomp! Rawr!",
      "Checklist cleared. Insert confetti.",
      "You win the day. Dino dance!",
    ],
    special: [
      "RAMPAGE! Smashing through those problems!",
      "Rawr! Stomp-stomp. Strong start to the day.",
      "Morning rampage: eat problems, not time.",
    ],
    outcomes: {
      right: ["ROAR! Correct! +100 points.", "Level up! Right answer.", "Nailed it. My tiny arms applaud."],
      wrong: [
        "Rawr… wrong. Insert coin to continue.",
        "Game over on that one. Try again.",
        "Wrong answer. Not extinct yet, though.",
      ],
      skip: ["Skipped this level. Bonus stage later.", "Boss question skipped. It'll be back."],
      giveup: ["You quit the mock. Game over, man. Press start again.", "Rage-quit detected. Respawn when ready."],
      quit: [
        "Quitting mid-level? Unsolved questions remain. Rawr.",
        "You left with questions undone. Continue? Press start.",
      ],
      progress: ["Checkpoint saved! Nice run.", "ROAR! Progress made. Press start when you return."],
    },
  },
};
