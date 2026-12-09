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
  // sleeps early, night-light on, and a nap after lunch
  sleeps: [
    [23, 6],
    [15, 16],
  ],
  art: Rex,
  lore: "Rexy is the last T-rex. The asteroid hit while Rexy was off chasing a dragonfly, and the whole family (Mama Rex, Grandpa Rex and the rest) was gone when Rexy got back. Rexy woke up, somehow, in neon Paris in 2099 and still checks the sky for falling rocks every hour. Tiny arms, big heart, a little jumpy.",
  react: {
    aurora: [
      "Green lights… that's how it started. Oh, just an aurora. Phew.",
      "Pretty lights. No rocks behind them? I'm checking.",
      "An aurora! Mama loved these. Before.",
    ],
    saturn: [
      "Saturn's rings are falling in! Better them than a rock on me.",
      "A whole planet getting hit by debris. I know how that feels.",
      "Rings raining down. Poor Saturn. Stay strong, big guy.",
    ],
    impact: [
      "NO. NO. NOT AGAIN.",
      "It's happening again! Everyone under the beret!",
      "That's exactly how it looked. Exactly. I need a minute.",
    ],
    solarStorm: [
      "Something big is hitting Earth! Oh. Just sun particles. Phew.",
      "A storm from the sun. At least it's not a rock.",
      "The sky's lighting up! I've seen this before. It ends badly.",
    ],
    eclipse: [
      "The sky went dark! Last time that happened, it stayed dark for years.",
      "Dark at noon. Grandpa Rex, is that you?",
      "Eclipse. It comes back. It comes back, right?",
    ],
    blackHole: [
      "A black hole. Finally, something that eats rocks.",
      "Go on, black hole. Swallow every asteroid.",
      "Big scary hole in the sky. Still less scary than a rock.",
    ],
    pulsar: [
      "That star's spinning faster. Rocks spin too. I'm watching it.",
      "A starquake! The ground's steady down here. I checked.",
      "Spinning star, flashing lights. As long as it stays up there.",
    ],
    nebula: [
      "A baby star! Welcome. Please never throw rocks.",
      "A star is born. My family would've loved that.",
      "New star! Make a wish: no asteroids. Ever.",
    ],
    meteorShower: [
      "METEORS! Hide! Oh, they burn up? All of them? Promise?",
      "You wish on those?! I hide from those.",
      "Shooting stars. My least favourite kind of star.",
    ],
    galaxies: [
      "Two galaxies crashing! Even space can't stop hitting things.",
      "Galaxy crash. Do galaxies have families? Poor things.",
      "Two become one. At least nobody went extinct. Right?",
    ],
    merger: [
      "Two stars crashed! Why does everything up there crash?!",
      "A flash! I'm ducking. Tell me when it's over.",
      "Big bang! I'm under the table. Tiny arms over my head.",
    ],
    transit: [
      "A planet crossing its star. Slowly. No crashing. I like this one.",
      "Something's in front of the sun! Is it big? Is it a rock?",
      "Just a planet passing. Nobody hit anybody. Lovely.",
    ],
    constellation: [
      "Grandpa Rex named the stars. He'd have liked this one.",
      "Join the dots. Stars that stay put. My favourite kind.",
      "A constellation! None of those stars are falling. Good.",
    ],
    satellites: [
      "Lights in a line! Moving! Are those… no, satellites. Phew.",
      "Satellites. They watch for asteroids now. Thank you, satellites.",
      "A train of lights. If any of them falls, I'm leaving.",
    ],
    rocket: [
      "A rocket! Go stop some asteroids!",
      "Liftoff! Take me with you. Up there I'd see them coming.",
      "Fly, rocket! If you see a big rock, push it away!",
    ],
  },
  lines: {
    chat: [
      "66 million years and I still check the sky first thing.",
      "The asteroid got my family. It won't get your study plan.",
      "Mama Rex always said: finish your work before the sky falls.",
      "Grandpa Rex ignored a bright light once. Never ignore the warning signs.",
      "Tiny arms, big plans. The rock didn't get those.",
      "Bonjour from Paris, 2099. Still no asteroids. I check hourly.",
      "I was chasing a dragonfly when it hit. Never leave a task half done.",
      "Extinction is not on today's schedule.",
      "Every problem you solve is one less thing hanging over your head.",
      "Do one topic now. You never know when the sky will light up.",
    ],
    sleep: [
      "zzz… no… not the big light… zzz…",
      "zzz… Mama? Is that you?… rawr…",
      "Night-light on. Always. zzz…",
      "zzz… dreaming the rock missed… zzz…",
    ],
    night: [
      "Night sky. I'm watching it so you can watch your notes.",
      "Stars are fine. Stars stay put. It's the moving ones I mind.",
      "Quiet night over Paris. No rocks. Read on.",
      "Grandpa Rex used to name the stars. I name the topics I've finished.",
    ],
    party: [
      "ROAR! All done! My family would've been so proud!",
      "Victory stomp! Nothing falling from the sky but confetti!",
      "Confetti from above. Finally, something nice falling from the sky.",
      "Checklist cleared before any asteroid. Party!",
    ],
    special: [
      "RAMPAGE! Stomp the problems before anything falls on them.",
      "Morning rampage! The sky's clear. Go go go!",
      "Stomp-stomp. Survivors don't wait. Solve one now.",
    ],
    outcomes: {
      right: [
        "ROAR! Correct! Survivor instincts.",
        "Right! Mama Rex would hang that on the cave wall.",
        "Nailed it. My tiny arms applaud.",
      ],
      wrong: [
        "Wrong… but not extinct. Read why.",
        "Missed it. I've survived worse. So will you.",
        "Rawr. Wrong. Better here than when it really counts.",
      ],
      skip: [
        "Skipped. Like dodging a rock. Come back for it.",
        "Ducked that one. It'll come round again. They always do.",
        "Skip now, stomp it later.",
      ],
      giveup: [
        "You left the mock. I ran too, once. Then I came back.",
        "Mock abandoned. Survivors regroup and return.",
        "Everyone runs from a big rock sometimes. Try again soon.",
      ],
      quit: [
        "Leaving without a single answer? Rawr.",
        "Nothing answered. The questions are still here. I checked.",
        "Gone so soon? Come back before the sky does something.",
      ],
      progress: [
        "Good run! You survived another session.",
        "ROAR! Progress saved. One step further from extinction.",
        "Answers logged. My family would be proud of you too.",
      ],
    },
  },
};
