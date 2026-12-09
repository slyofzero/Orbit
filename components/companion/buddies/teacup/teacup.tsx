import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

export const Teacup = () => (
  <>
    <ellipse cx="40" cy="90" rx="31" ry="6.5" fill="#dfe7f5" stroke="#b6c3dc" strokeWidth="1.4" />
    <ellipse cx="40" cy="88.5" rx="21" ry="3.6" fill="#f4f7fd" />
    <path
      className="steam"
      d="M18 38q-6 -8 0 -15q6 -7 0 -14"
      stroke="#fff"
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
      opacity="0.8"
    />
    <path
      className="steam s2"
      d="M64 38q6 -8 0 -15q-6 -7 0 -14"
      stroke="#fff"
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
      opacity="0.8"
    />
    <g className="body">
      <path d="M62 54q20 -1 16 14q-4 12 -17 9" stroke="#c9d4e8" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <path d="M16 46h48q0 36 -24 40q-24 -4 -24 -40z" fill="#fffaf0" stroke="#c9d4e8" strokeWidth="1.6" />
      <path d="M18 74h44" stroke="#3b6bb5" strokeWidth="1.6" strokeDasharray="1 4.2" strokeLinecap="round" />
      <path d="M20.5 78.6q19.5 5 39 0" stroke="#3b6bb5" strokeWidth="1.2" fill="none" />
      <ellipse cx="40" cy="47" rx="24" ry="5" fill="#8a4f2a" stroke="#c9d4e8" strokeWidth="1.4" />
      <circle cx="30" cy="62" r="6" fill="#fff" stroke="#6b5a47" strokeWidth="1.3" />
      <circle cx="50" cy="62" r="6" fill="#fff" stroke="#6b5a47" strokeWidth="1.3" />
      <g className="pupils">
        <circle cx="30" cy="62" r="2.7" fill="#111" />
        <circle cx="50" cy="62" r="2.7" fill="#111" />
      </g>
      <ellipse className="lid" cx="30" cy="62" rx="6.6" ry="6.6" fill="#fffaf0" />
      <ellipse className="lid" cx="50" cy="62" rx="6.6" ry="6.6" fill="#fffaf0" />
      <circle cx="50" cy="62" r="8.4" fill="none" stroke="#d8a928" strokeWidth="1.5" />
      <path d="M56 68q5 9 1 17" stroke="#d8a928" strokeWidth="1" fill="none" />
      <path d="M40 69q-5 -3 -10 0q-3 2 -6 -1q4 6 16 4q12 2 16 -4q-3 3 -6 1q-5 -3 -10 0z" fill="#4a2f1a" />
      <path d="M35 74q5 4 10 0" stroke="#4a2f1a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <ellipse cx="40" cy="45" rx="19.5" ry="4.2" fill="#1d1d2b" />
      <rect x="28" y="22" width="24" height="23" rx="2.2" fill="#2b2b40" />
      <rect x="28" y="37" width="24" height="5.5" fill="#b3262e" />
      <rect x="37" y="36.4" width="6" height="6.6" rx="1" fill="none" stroke="#e6c34a" strokeWidth="1.3" />
      <ellipse cx="40" cy="22" rx="12" ry="2.6" fill="#3a3a55" />
      <Extras noHat />
    </g>
  </>
);

export const TEACUP_BUDDY: Buddy = {
  id: "tea",
  name: "Lord Earl Grey",
  scene: "london",
  special: { from: 16, to: 17, name: "Tea time" },
  // sleeps early to bed, early to rise, as a gentleman should
  sleeps: [[22, 7]],
  art: Teacup,
  lore: "Lord Earl Grey is the last cup of a fine porcelain set of twelve from 1851. The other eleven were chipped, cracked or dropped one by one (Cousin Darjeeling slipped off a tray at a garden party in 1887), so he lives in polite terror of tremors, table edges and clumsy elbows, and believes a steady hand and a tidy desk prevent all tragedies.",
  react: {
    aurora: [
      "The Northern Lights! One does adore a good show.",
      "Curtains of light. As long as the sky isn't shaking.",
      "Splendid colours. Reminds me of my gilded rim.",
    ],
    saturn: [
      "Saturn's rings are breaking! Like a saucer dropped on flagstones!",
      "Oh, the poor planet. I know exactly how a chipped rim feels.",
      "The rings have fallen. How undignified.",
    ],
    impact: [
      "Well! That will spill the tea.",
      "The whole world shook! Is the china cabinet all right?!",
      "Good heavens! Everyone, hold your saucers!",
    ],
    solarStorm: [
      "A solar storm. Do secure the china.",
      "Rattling skies. I am clinging to my saucer.",
      "Most turbulent. I shall remain very, very still.",
    ],
    eclipse: [
      "Darkness at noon? Somebody light the lamps. Carefully.",
      "Dark! This is when people trip over things! Mind me!",
      "The sun is hidden. Nobody move until it's back.",
    ],
    blackHole: [
      "A black hole. Rather like my biscuit tin.",
      "It swallows everything. Even fine porcelain, I expect.",
      "Keep that thing well away from the shelf.",
    ],
    pulsar: [
      "Spinning faster? Steady on, old chap.",
      "A starquake! I knew it. Nothing is ever truly steady.",
      "All that spinning. Like a cup on a runaway trolley.",
    ],
    nebula: [
      "A new star. Splendid. Do send a card.",
      "A newborn star. One hopes it's handled gently.",
      "Born in a cloud. Rather like a fresh pot steaming.",
    ],
    meteorShower: [
      "Shooting stars! I shall wish for a better biscuit.",
      "So many falling things! I shall wish not to be one.",
      "Falling stars. One wishes they'd be more careful.",
    ],
    galaxies: [
      "Two galaxies colliding. Most improper.",
      "Crashing into one another! Has nobody manners?",
      "A collision of that size would shatter a whole dinner service.",
    ],
    merger: [
      "Two stars merged. A society wedding.",
      "A bang like a tray of cups hitting the floor. I'm shaking.",
      "Two became one. Quite a marriage. Rather loud.",
    ],
    transit: [
      "A planet crossing its star. Terribly punctual.",
      "Slow and steady across. That is how one carries a teacup.",
      "A small dark dot on a bright disc. Like a tea leaf on the saucer.",
    ],
    constellation: [
      "A constellation, properly named. Quite right.",
      "Stars in a neat arrangement. Like a well-set table.",
      "The stars are placed just so. Nobody knocked them.",
    ],
    satellites: [
      "Satellites in a queue. Very civilised.",
      "A tidy procession. Nobody bumping anybody.",
      "Lights in single file. One wishes waiters walked like that.",
    ],
    rocket: [
      "A rocket! Mind the clock tower.",
      "Such vibration! Every cup in London is rattling!",
      "Off it goes. Far away from the china. Good.",
    ],
  },
  lines: {
    chat: [
      "I am the last of a fine set of twelve. Do mind your elbows.",
      "Cousin Darjeeling slipped off a tray in 1887. We don't speak of it.",
      "A steady hand prevents chips. A steady plan prevents panic.",
      "A spot of revision, I think. Gently, gently.",
      "Tea first, then Bayes' theorem. Do not jostle the table.",
      "One simply does not skip the mistake log. Mistakes are like hairline cracks.",
      "Stiff upper lip. And a firm grip on the saucer.",
      "A well-planned day is a well-brewed pot. A dropped plan is a shattered one.",
      "Posture, old chap. Slouching knocks over teacups. I have seen it.",
      "Eleven cups gone, and still I stand. Surely you can finish one topic.",
    ],
    sleep: [
      "snoring politely… zzz… mind the saucer…",
      "zzz… the tray… it's tilting… zzz… oh, a dream.",
      "Hmm? Not now, old chap… zzz…",
      "zzz… resting upside down. Safest position…",
    ],
    night: [
      "An evening cuppa and a chapter. Well away from the edge.",
      "Lamp lit, kettle warm, nothing wobbling. Splendid.",
      "Night study is quite civilised. Fewer clumsy elbows about.",
      "Tea cools, revision warms. Carry on.",
    ],
    party: [
      "Splendid! All done! A toast, gently, no clinking!",
      "Jolly good show. Do celebrate. Away from my shelf, please.",
      "Every task ticked. The whole set would have been proud.",
      "Biscuits for everyone. Mind the crumbs near my rim.",
    ],
    special: [
      "Tea time! I am at my most useful and my most nervous.",
      "Four o'clock sharp. Pour slowly. Study steadily.",
      "Steam rising, spirits too. A short break, then onward.",
    ],
    outcomes: {
      right: ["Splendid! Quite correct.", "Not a chip on that answer. Impeccable.", "Jolly good. A biscuit for you."],
      wrong: [
        "Oh dear. A hairline crack. Tea and the explanation, I think.",
        "A minor misstep. Happens to the finest porcelain.",
        "Not quite right, old chap. Steady the saucer and try again.",
      ],
      skip: [
        "Skipped? Set it down carefully. Return to it presently.",
        "Leaving it for later, are we? Very well. Away from the edge.",
        "A prudent retreat. Do come back.",
      ],
      giveup: [
        "Abandoning the mock? Most irregular. Do come back.",
        "A retreat, not a breakage. Regroup over tea.",
        "One wobble is not a shattering. Try again.",
      ],
      quit: [
        "Leaving without a single answer? Most irregular.",
        "Not one answered. The tea has gone cold, old chap.",
        "A tidy desk is a finished one. Pray come back.",
      ],
      progress: [
        "Jolly good session. Time for a cuppa.",
        "Steady progress, old chap. Not a drop spilled.",
        "Well done. Back on the shelf, safe and sound, until next time.",
      ],
    },
  },
};
