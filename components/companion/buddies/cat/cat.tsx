import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

// Miso: a grown cream-and-tabby street cat sitting on a wet Tokyo pavement, in
// true side profile, facing right with the head tipped up at the neon. Drawn on
// a real sitting cat's build: one ear set on the back of the skull, a short
// muzzle with a gentle stop at the brow, a narrow eye whose front bulges (the
// cornea), one long curve from the nape down the back to the rump, a big oval
// thigh with the hind foot lying flat along the ground, straight front legs
// (the far one partly hidden), and the tail wrapped round the front.
// The neon draws a rim of light round the outline (cat.css): pink and cyan at
// night, warm gold in the light theme.
const BASE = "#f1d9bb";
const SHADE = "#dcc4a6";
const PATCH = "#b07a4e";
const PATCH_DARK = "#7e5233";
const WHITE = "#fbf2e4";
const INK = "#2b1d14";
const PINK = "#e8968a";

// back, rump and chest; the head is its own round skull on top
const BODY =
  "M18 92C10 88 8 76 11 66C14 52 22 42 31 35C36 31.4 40.6 29.6 44.6 29L57 34C58.6 40 59 44 60 50C61 56 59.4 62 58 68C55 76 48 80 44 86L44 92z";
const HEAD =
  "M43 24C42 16 47 11 53 11C58 11 61 14 63 18C64.6 20.6 66.6 23.4 68 26C68.8 27.4 68.6 29 67.6 30C66.8 31.6 65 32.6 63.4 32.8C62.6 34.6 60.4 35.8 58 35.8C52 36.4 45 33 43 24z";
const EYE = "M56.4 23.4Q59 19.8 62.4 20.6Q63.2 22.6 61.6 24.2Q59 24.8 56.4 23.4z";

export const Cat = () => (
  <>
    <defs>
      <clipPath id="miso-fur">
        <path d={BODY} />
        <path d={HEAD} />
      </clipPath>
      <clipPath id="miso-eye">
        <path d={EYE} />
      </clipPath>
      <linearGradient id="miso-iris" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8f9a4e" />
        <stop offset="1" stopColor="#e6e4a2" />
      </linearGradient>
    </defs>

    <ellipse cx="38" cy="93.5" rx="28" ry="2.8" fill="rgba(0,0,0,0.3)" />

    <g className="body">
      <g className="miso">
        {/* far side: the other ear's tip and front leg, in shadow */}
        <path d="M52 12.4L56 3.6L58 13.6z" fill={SHADE} />
        <path
          d="M47 60C49 70 49.4 82 49 89C49 91 50.4 92 53 92H56C56.4 91 55.6 90 54.6 89.6C54.6 80 55 70 55 60z"
          fill={SHADE}
        />

        <path d={BODY} fill={BASE} />
        <path d={HEAD} fill={BASE} />
        {/* near front leg, under the bib */}
        <path
          d="M51 56C54 66 55.4 80 55 88C55 90.5 56.5 92 59.5 92H63C64 92 64 90.4 62.6 89.6L61 88.8C61 80 61.6 68 60.4 54z"
          fill={BASE}
        />

        {/* tabby markings, kept inside the outline */}
        <g clipPath="url(#miso-fur)">
          <path d="M45 29.6C37 31.6 28 38 20 48C15 55 12 62 11 68" stroke={PATCH} strokeWidth="2.6" fill="none" />
          <path
            d="M33 35C34.6 38.6 34.4 42 32.6 45M24.6 43.6C26.4 47.6 26 51.4 23.8 54.6M17.6 54C19.6 57.6 19.6 61.4 17.8 64.4"
            stroke={PATCH}
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M14 74C19 71 26 72 31 77M14.6 80.6C19 78 25 78.6 29.6 82.6M17 86.6C20.6 85 24.6 85.4 27.6 88"
            stroke={PATCH}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M43 22C43 15 48 11 53.6 11.2C58 11.4 61 14 62.6 17.4C58 16.8 53.6 17.4 49.6 19.8C47 21.4 45 23.6 43 22z"
            fill={PATCH}
          />
          <path
            d="M52 12l1.2 3.2M55.6 12.4l.6 3.2M49 13.4l1.8 2.8"
            stroke={PATCH_DARK}
            strokeWidth="1"
            strokeLinecap="round"
          />
          <path
            d="M57 26C53.6 26.8 50.4 28.4 48.4 31M56.4 28.4C54 29.2 52 30.4 50.6 32.2"
            stroke={PATCH}
            strokeWidth="0.9"
            fill="none"
            strokeLinecap="round"
          />
          {/* white muzzle, chin and a bib down the chest */}
          <path
            d="M62 29.6C63.8 31.2 66 31.6 68 29.4L69 31C67 33.6 64 35.4 60 36C58.6 36 57.8 35 58 34C58.8 32 60.4 30.6 62 29.6z"
            fill={WHITE}
          />
          <path
            d="M57 34C61 38 62.4 46 61.4 54C60.6 60 58.8 64 57 67C55.4 62 54.4 56 54 50C53.6 44 54.4 38 57 34z"
            fill={WHITE}
          />
        </g>

        {/* the thigh: an oval inside the body, its front edge showing */}
        <path d="M43 87C46 76 39 63 27 62" stroke="#c9a37c" strokeWidth="0.8" fill="none" strokeLinecap="round" />

        {/* hind foot lying flat, and the near front leg with a white paw */}
        <path d="M30 92C30 88.6 34 87.6 40 88C45 88.4 48.6 89.6 48.6 91V92z" fill={BASE} />
        <path d="M44.6 89v1.8M46.8 89.4v1.6" stroke="#c9a37c" strokeWidth="0.6" strokeLinecap="round" />
        <path d="M55.4 70.6h5.2M55.6 76.6h5.2" stroke={PATCH} strokeWidth="1.4" strokeLinecap="round" />
        <path d="M55 84H61.2C61 86 61.2 88 62.6 89.6C64 90.4 64 92 63 92H59.5C56.5 92 55 90.5 55 88z" fill={WHITE} />
        <path d="M59.4 90v1.8M61.4 90.2v1.6" stroke="#d9c4aa" strokeWidth="0.6" strokeLinecap="round" />

        {/* ear on the back of the skull: from the side, the inside only shows along its front edge */}
        <path d="M43.6 19C44.4 12 46 6 47.6 0C50.6 4 53 8.6 54.4 12.6z" fill={BASE} />
        <path d="M48.2 3.4C50.2 6.8 52 10 53 12.8L50.6 13C50 9.6 49.2 6.4 48.2 3.4z" fill={PINK} />
        <path d="M46.2 15l1.4-6M48 15.2l1-5" stroke="#fff3e2" strokeWidth="0.4" strokeLinecap="round" />

        {/* nose and mouth */}
        <path d="M66.8 25.4C67.8 25.6 68.6 26.6 68.4 27.6L67.4 28.2z" fill={PINK} />
        <path d="M67.8 29.6Q67.2 31.2 65 31.8" stroke={INK} strokeWidth="0.6" fill="none" strokeLinecap="round" />

        {/* the eye, side-on; the pupil follows the cursor at a third of the
            speed (the scale) so it never leaves the eye */}
        <path d={EYE} fill="url(#miso-iris)" />
        <g clipPath="url(#miso-eye)">
          <g transform="translate(60.6 22.4) scale(0.35)">
            <g className="pupils">
              <ellipse rx="2.4" ry="5.6" fill={INK} />
              <circle cx="2.6" cy="-2.6" r="1.6" fill="#fff" />
            </g>
          </g>
        </g>
        <path d={EYE} fill="none" stroke={INK} strokeWidth="0.6" />
        <path d="M56.2 23.4Q59 19.6 62.6 20.5" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <g className="lid">
          <path d="M55.8 23.8Q58.8 19 63 20.2Q64 22.8 61.8 24.6Q58.8 25.4 55.8 23.8z" fill={BASE} />
          <path d="M56.4 23.4Q59.6 24.6 62.6 22" stroke={INK} strokeWidth="0.8" fill="none" strokeLinecap="round" />
        </g>

        {/* whiskers from the muzzle, and brow whiskers above the eye */}
        <path
          d="M64.6 30Q72 26 79.4 24.8M65 31Q72.6 30.2 79.8 31.4M64.2 31.8Q71 34 77 37.8M60.4 19.6Q63 14.4 66.4 12M61.8 20Q65.4 16.4 69.4 15.2"
          stroke="#fff8ea"
          strokeWidth="0.5"
          fill="none"
          strokeLinecap="round"
        />

        {/* tail wrapped round the front, tip curling up before the paws */}
        <path d="M14 89C20 96 36 96 46 93.6" stroke={BASE} strokeWidth="5.5" fill="none" strokeLinecap="round" />
        <path d="M24 94.4l.6-5M32 95.2l.2-5.2M39.6 94.8l-.2-5" stroke={PATCH} strokeWidth="2" strokeLinecap="round" />
        <path
          className="miso-tail"
          d="M45 93.8Q50.6 92.6 52.6 89.4"
          stroke={PATCH_DARK}
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <Extras hat={[53, 7]} />
    </g>
  </>
);

export const CAT_BUDDY: Buddy = {
  id: "cat",
  name: "Miso the cat",
  scene: "tokyo",
  special: { from: 21, to: 22, name: "Zoomies" },
  art: Cat,
  react: {
    supernova: "Mrrow. Something exploded. Brighter than the signs.",
    nebula: "Pretty smoke. Like the haze over the street.",
    shooting: "A streak! Must. Chase.",
    comet: "A giant laser pointer in the sky!",
    cluster: "More lights. As if this city needed them.",
    aurora: "Glowing green curtains. Fancy neon.",
    saturn: "A planet with a hula hoop. Cute.",
    asteroid: "It's coming right for us. I'm not moving.",
    impact: "Boom. I knocked it off the sky like a cup.",
    rings: "Rings flew away. I'd have caught them.",
  },
  lines: {
    chat: [
      "Rain on neon. Good night to think.",
      "The city never sleeps. Neither do problems. Solve one.",
      "I knocked your distractions into a puddle.",
      "Nap after the next task. I'll keep watch.",
      "Purr. You're doing fine.",
      "Every sign out there is selling something. You're buying focus.",
      "Keep calm and solve it twice.",
      "That blank page isn't scary. It's just waiting.",
    ],
    sleep: [
      "purrr… zzz… purrr…",
      "Mrrow… ten more minutes… zzz…",
      "zzz… chasing the neon koi… purr…",
      "Do not disturb. Cat is sleeping.",
    ],
    night: [
      "Neon's on, rain's falling. Perfect study weather.",
      "Purr. I'll sit on your notes. For warmth.",
      "Last trains, quiet streets. Great for hard problems.",
      "The city hums. You focus.",
    ],
    party: [
      "Mrrow! All done. Treats? Please?",
      "The whole street lit up for you.",
      "You did it. I'll allow one head scratch.",
      "Purr-fect day. Celebrate!",
    ],
    special: [
      "Zoomies! Across the rooftops! Solve something before I run past!",
      "Evening zoomies. Energy for one more problem.",
      "I ran the whole block twice. Your turn to focus.",
    ],
    outcomes: {
      right: ["Mrrow! Nailed it.", "Purr. That was a good one.", "Correct! Treat? No? Fine."],
      wrong: [
        "Mrrow… wrong. I'd knock it off the table.",
        "Missed it. Land on your feet next time.",
        "Wrong, but cats get nine tries.",
      ],
      skip: ["Skipping? Very cat of you. Come back later.", "Walked right past it. Respect. Return soon."],
      giveup: ["You left the mock. I won't judge. Much.", "Tail between legs, but you can start again."],
      quit: [
        "Leaving already? The questions are still sitting there. Staring.",
        "Mrrow. You left some unsolved. I noticed.",
      ],
      progress: ["Mrrow. Good session. You may pet me now.", "Some progress, some naps. Perfect."],
    },
  },
};
