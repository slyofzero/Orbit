import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

// Boo: a sheet ghost who haunts an old Victorian mansion that bakes all day.
// Armour against cake: a colander worn as a helmet (oversized, tipped), a fork
// held up like a sword (right) and a lantern for checking dark corners (left).
const HOLES: [number, number][] = [
  [34, 18],
  [40, 17.4],
  [46, 18],
  [25, 23.5],
  [31, 22.6],
  [37, 22.2],
  [43, 22.2],
  [49, 22.6],
  [55, 23.5],
  [20.5, 28.6],
  [26.5, 27.8],
  [32.5, 27.4],
  [38.5, 27.2],
  [44.5, 27.2],
  [50.5, 27.4],
  [56.5, 27.8],
  [61, 28.6],
];

export const Ghost = () => (
  <>
    <defs>
      <linearGradient id="boo-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.7" stopColor="#f1f0ff" />
        <stop offset="1" stopColor="#dcd8fb" />
      </linearGradient>
      <linearGradient id="boo-steel" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f4f7fc" />
        <stop offset="0.55" stopColor="#bcc6d6" />
        <stop offset="1" stopColor="#8794a8" />
      </linearGradient>
      <radialGradient id="boo-aura">
        <stop offset="0.45" stopColor="#d9d4ff" stopOpacity="0.5" />
        <stop offset="1" stopColor="#d9d4ff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="boo-lamp">
        <stop offset="0" stopColor="#ffd36b" stopOpacity="0.75" />
        <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse className="gshadow" cx="40" cy="93" rx="21" ry="3.4" fill="rgba(0,0,0,0.25)" />
    <g className="body float">
      <ellipse className="boo-aura" cx="40" cy="54" rx="36" ry="42" fill="url(#boo-aura)" />
      <g className="shiver">
        {/* the lantern, hanging from the left hand */}
        <g className="boo-lantern">
          <circle className="lglow" cx="9.5" cy="75" r="14" fill="url(#boo-lamp)" />
          <path d="M6.5 68q3 -6 6 0" stroke="#5b4a3a" strokeWidth="1" fill="none" />
          <path d="M5.5 70.5h8l-1.2-2.6h-5.6z" fill="#3d3248" />
          <rect x="6" y="70.5" width="7" height="9" rx="1.2" fill="#ffe7a6" stroke="#3d3248" strokeWidth="0.9" />
          <ellipse className="lflame" cx="9.5" cy="75.6" rx="1.4" ry="2.4" fill="#ff9a3a" />
          <ellipse cx="9.5" cy="76.2" rx="0.6" ry="1.1" fill="#fff3c4" />
          <path d="M9.5 70.5v9" stroke="#3d3248" strokeWidth="0.6" opacity="0.5" />
          <rect x="5.4" y="79.3" width="8.2" height="2" rx="0.8" fill="#3d3248" />
        </g>
        {/* the fork, held up like a sword in the right hand */}
        <g className="boo-fork">
          <g transform="rotate(16 67 56)">
            <rect
              x="66.2"
              y="27"
              width="1.8"
              height="32"
              rx="0.9"
              fill="url(#boo-steel)"
              stroke="#7b879b"
              strokeWidth="0.5"
            />
            <path
              d="M63.6 20v5.6q0 3.4 3.5 3.6q3.5 -.2 3.5 -3.6V20h-.9v5.4h-1v-5.4h-.9v5.4h-1.4v-5.4h-.9v5.4h-1v-5.4z"
              fill="url(#boo-steel)"
              stroke="#7b879b"
              strokeWidth="0.5"
              strokeLinejoin="round"
            />
            <path className="gleam" d="M66.6 31v18" stroke="#fff" strokeWidth="0.5" strokeLinecap="round" />
          </g>
        </g>
        <path
          d="M16 84C15 64 16 46 17 38a23 23 0 0 1 46 0C64 46 65 64 64 84q-3 7 -6 1q-3 -6 -6 -1q-3 7 -6 1q-3 -6 -6 -1q-3 7 -6 1q-3 -6 -6 -1q-3 7 -6 1q-3 -6 -6 -1z"
          fill="url(#boo-body)"
          stroke="#c3c6ec"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* sheet folds */}
        <path
          d="M27 68q-2 9 -1 17M53 68q2 9 1 17M40 72v14"
          stroke="#d9d7f5"
          strokeWidth="1.1"
          fill="none"
          strokeLinecap="round"
        />
        {/* arms: the left holds the lantern's handle, the right grips the fork */}
        <ellipse
          cx="13.5"
          cy="64"
          rx="4.4"
          ry="6.5"
          transform="rotate(28 13.5 64)"
          fill="#f6f5ff"
          stroke="#c3c6ec"
          strokeWidth="1.3"
        />
        <ellipse
          cx="66"
          cy="54"
          rx="4.4"
          ry="6.8"
          transform="rotate(-34 66 54)"
          fill="#f6f5ff"
          stroke="#c3c6ec"
          strokeWidth="1.3"
        />
        <ellipse cx="23" cy="52.5" rx="3.2" ry="1.8" fill="#ff9ab8" opacity="0.35" />
        <ellipse cx="57" cy="52.5" rx="3.2" ry="1.8" fill="#ff9ab8" opacity="0.35" />
        <circle cx="31" cy="44" r="6.4" fill="#fff" stroke="#8d96c0" strokeWidth="1.2" />
        <circle cx="49" cy="44" r="6.4" fill="#fff" stroke="#8d96c0" strokeWidth="1.2" />
        <g className="pupils">
          <circle cx="31" cy="45" r="2.3" fill="#1b1b33" />
          <circle cx="49" cy="45" r="2.3" fill="#1b1b33" />
          <circle cx="31.8" cy="44.2" r="0.7" fill="#fff" />
          <circle cx="49.8" cy="44.2" r="0.7" fill="#fff" />
        </g>
        {/* heavy upper lids: a tired, nervous look */}
        <path
          d="M24.6 43.4a6.4 6.4 0 0 1 12.8 0q-6.4 -2 -12.8 0zM42.6 43.4a6.4 6.4 0 0 1 12.8 0q-6.4 -2 -12.8 0z"
          fill="#f3f2ff"
          stroke="#8d96c0"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <ellipse className="lid" cx="31" cy="44" rx="7" ry="7" fill="#f8f7ff" />
        <ellipse className="lid" cx="49" cy="44" rx="7" ry="7" fill="#f8f7ff" />
        <path
          d="M24.5 35.6q5 -.4 9 -3.4M55.5 35.6q-5 -.4 -9 -3.4"
          stroke="#7f88b4"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
        />
        <path
          className="gmouth"
          d="M34 59.5q1.5 -2 3 0t3 0t3 0t3 0"
          stroke="#2a2748"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* the colander helmet: oversized and tipped */}
        <g className="boo-colander" transform="translate(0 -6) rotate(-7 40 33)">
          <rect x="34" y="9.4" width="12" height="3" rx="1" fill="#9aa6b8" stroke="#6f7b90" strokeWidth="0.6" />
          <path d="M15 33C15 19 26 12 40 12s25 7 25 21z" fill="url(#boo-steel)" stroke="#6f7b90" strokeWidth="1" />
          {HOLES.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="0.95" fill="#55607a" />
          ))}
          <path
            className="gleam"
            d="M22 26q4 -9 13 -11"
            stroke="#fff"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
            opacity="0.8"
          />
          <path
            d="M12.5 33.6c-4.6 -.4 -5.4 4.4 -1.4 4.6M67.5 33.6c4.6 -.4 5.4 4.4 1.4 4.6"
            stroke="#6f7b90"
            strokeWidth="1.3"
            fill="none"
            strokeLinecap="round"
          />
          <rect x="12" y="31" width="56" height="4.4" rx="2.2" fill="#c4cddb" stroke="#6f7b90" strokeWidth="0.9" />
        </g>
        <path className="sweat" d="M66 31q-3.6 6.4 0 8.2q3.6 -1.8 0 -8.2z" fill="#7ed0ff" />
        <Extras hat={[42, 3]} />
      </g>
    </g>
  </>
);

export const GHOST_BUDDY: Buddy = {
  id: "ghost",
  name: "Boo the ghost",
  scene: "cake",
  special: { from: 23, to: 24, name: "Witching hour" },
  // sleeps only at noon, for 2 hours
  sleeps: [[12, 14]],
  art: Ghost,
  lore: "Boo haunts a Victorian mansion whose kitchen bakes all day, and is terrified of cake: birthday candles once blew Boo out of a window, and Boo got frosted floating through a wedding cake. Boo is sure cakes are the real ghosts (they appear at parties, then vanish). Colander helmet, fork for a sword, lantern always lit.",
  react: {
    aurora: [
      "Green icing in the sky?! Oh, just lights.",
      "The sky is glowing like a cake shop window! EEK!",
      "Curtains of light. Or a giant pistachio mousse? RUN.",
    ],
    saturn: [
      "The doughnut's ring fell off! NOPE.",
      "Saturn's icing ring is crumbling! EEK!",
      "Rings raining down like sprinkles! I'm hiding!",
    ],
    impact: [
      "EEEK!! Was it a cake?! No? Phew.",
      "Something round hit Earth! Round like a cake! EEEEK!",
      "BOOM! I flew out of my sheet! Was it a dropped cake?!",
    ],
    solarStorm: [
      "The sky is crackling! B-b-boo!",
      "The sun sneezed! Like someone blowing out candles!",
      "Wind from the sun! It'll blow me out the window again!",
    ],
    eclipse: [
      "Who blew out the sun?! Like a birthday candle!",
      "Lights out! That's when they bring in the cake! EEK!",
      "Dark! Someone's about to sing happy birthday. I know it.",
    ],
    blackHole: [
      "A hole in the sky! Is something hungry up there?",
      "A black hole eats everything. Even cake? Then I like it.",
      "A dark round thing. Chocolate cake?! NO. Oh, a black hole. Phew.",
    ],
    pulsar: [
      "It spins like a cake on a turntable! EEK.",
      "Spinning and flashing! A cake stand at a disco!",
      "That star is whirling like a mixer. Is it making batter?!",
    ],
    nebula: [
      "Is that frosting?! No? A star? Phew.",
      "A star is born! Please, no birthday cake for it.",
      "Pink clouds… like whipped cream… I'm going to faint.",
    ],
    meteorShower: [
      "Sprinkles falling from the sky! NOPE!",
      "So many streaks! Like candles flying! EEK!",
      "Wish on them? I wish for no cake. Ever.",
    ],
    galaxies: [
      "Two swirls! Like a marble cake! Run!",
      "Two galaxies mixing like batter! EEK!",
      "Swirl plus swirl. That's a cake recipe. I'm hiding.",
    ],
    merger: [
      "FLASH! Did someone light the candles?!",
      "Two stars squashed together! Like a layer cake!",
      "BOOM! A party popper?! That means cake! EEEK!",
    ],
    transit: [
      "Something's crossing the sun. A flying cupcake?!",
      "A dot on the sun! A sprinkle? On a giant cake?!",
      "A little round thing on a big round thing… candle and cake! EEK.",
    ],
    constellation: [
      "Stars making a shape. Please not a cake.",
      "Join the dots… it's not a cake. Not a cake. Phew.",
      "A picture in the stars. If it's a cupcake, I'm leaving.",
    ],
    satellites: [
      "A line of lights. Candles on a very long cake?!",
      "Lights in a row, like candles. Whose birthday is it?!",
      "They're going out one by one. Someone's blowing them out! EEK!",
    ],
    rocket: [
      "Whoosh! Faster than the cakes outside.",
      "A rocket! Like a candle on the world's biggest cake! EEK!",
      "Fly away, rocket! Take all the cakes with you!",
    ],
  },
  lines: {
    chat: [
      "B-b-boo. Is that cake over there?",
      "I'm not scared of exams. Cake, yes.",
      "I haunt this mansion. The kitchen bakes all day. Worst luck ever.",
      "Someone blew out birthday candles once and I flew right out the window.",
      "I floated through a wedding cake once. They tried to serve me.",
      "Cakes appear at parties, then vanish. That's ghost stuff. I'm on to them.",
      "Colander on, fork up, lantern lit. Let's study.",
      "The colander has holes, I know. It's still a helmet.",
      "Any cake nearby? Asking for nobody.",
      "Whooo-oo… I mean eek. Cake!",
    ],
    sleep: [
      "zzz… no cake… zzz…",
      "zzz… don't blow… the candles… zzz…",
      "Eek… frosting… no… zzz… just a pillow…",
      "Shhh. Ghosts sleep too. Lantern stays on.",
    ],
    night: [
      "B-boo. The kitchen is closed. Safe to study.",
      "My lantern and your lamp. No cake in sight.",
      "That cake portrait keeps watching me. Keep reading.",
      "Spooky hours, scholarly hours.",
    ],
    party: [
      "Whooo! All done! Party! (Please, no candles.)",
      "Confetti is fine. Confetti is not cake. Yay!",
      "You did it! I'm floating higher than ever.",
      "Party hat over the colander. Double protection!",
    ],
    special: [
      "Witching hour! The cakes are asleep. Study before midnight.",
      "B-boo. Almost midnight. Finish strong.",
      "Midnight is when the cakes come out. Finish fast!",
    ],
    outcomes: {
      right: ["Whooo! Correct! No cake needed.", "Correct! I raise my fork in salute.", "Boo-tiful answer!"],
      wrong: [
        "Eek! Wrong. But no cake, so it's fine.",
        "Wrong! I got a fright. Try again.",
        "Whoops. Wrong. Not scary, though. Cake is scary.",
      ],
      skip: [
        "Skipped! Hope there's no cake in the next one.",
        "B-boo. Skipped. I'll hide behind the curtains with you.",
        "Skipped! Was it shaped like a cake? I'd skip it too.",
      ],
      giveup: [
        "You ran away from the mock! I would too, if there was cake.",
        "Eek, you left! It's okay. I vanish all the time.",
        "The mock got scary? I know. Like a three-tier cake.",
      ],
      quit: [
        "Eek, not one answer? Did you see a cake?",
        "B-boo, leaving already? The questions will haunt you.",
        "You floated off before answering. Very ghostly of you.",
      ],
      progress: [
        "Whooo! Good session. No cake required.",
        "B-boo-tiful progress. See you next time!",
        "Answers done, no frosting on me. A good day.",
      ],
    },
  },
};
