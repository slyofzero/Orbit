import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

export const Owl = () => (
  <>
    <rect x="6" y="84" width="68" height="11" rx="2.5" fill="#14b8a6" />
    <rect x="12" y="75" width="58" height="10" rx="2.5" fill="#ff5d73" />
    <rect x="9" y="67" width="62" height="9" rx="2.5" fill="#ffc933" />
    <g className="body">
      <path d="M18 24 L22 6 L35 19 Z M62 24 L58 6 L45 19 Z" fill="#a8703f" />
      <ellipse cx="40" cy="44" rx="25" ry="26" fill="#a8703f" />
      <ellipse cx="40" cy="54" rx="15" ry="16" fill="#f6e0bd" />
      <path
        d="M33 52q3 3 6 0M41 52q3 3 6 0M33 60q3 3 6 0M41 60q3 3 6 0"
        stroke="#d9b98c"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      <ellipse className="wing wl" cx="16" cy="48" rx="7" ry="15" fill="#8a5a30" />
      <ellipse className="wing wr" cx="64" cy="48" rx="7" ry="15" fill="#8a5a30" />
      <circle cx="30" cy="34" r="10" fill="#fff" stroke="#6b4423" strokeWidth="1.5" />
      <circle cx="50" cy="34" r="10" fill="#fff" stroke="#6b4423" strokeWidth="1.5" />
      <g className="pupils">
        <circle cx="30" cy="34" r="4.3" fill="#111" />
        <circle cx="50" cy="34" r="4.3" fill="#111" />
        <circle cx="31.4" cy="32.6" r="1.2" fill="#fff" />
        <circle cx="51.4" cy="32.6" r="1.2" fill="#fff" />
      </g>
      <ellipse className="lid" cx="30" cy="34" rx="10.5" ry="10.5" fill="#a8703f" />
      <ellipse className="lid" cx="50" cy="34" rx="10.5" ry="10.5" fill="#a8703f" />
      <path d="M36 42 L44 42 L40 50 Z" fill="#ff9a3c" />
      <ellipse cx="33" cy="69" rx="5" ry="2.4" fill="#ff9a3c" />
      <ellipse cx="47" cy="69" rx="5" ry="2.4" fill="#ff9a3c" />
      <Extras />
    </g>
  </>
);

export const OWL_BUDDY: Buddy = {
  id: "owl",
  name: "Hoot the owl",
  scene: "forest",
  special: { from: 0, to: 3, name: "Midnight hunt" },
  // sleeps days: asleep while the sun is up
  sleeps: [[9, 18]],
  nocturnal: true,
  art: Owl,
  lore: "Hoot keeps the library in the hollow of the old oak and is writing the Almanac of the Sky, volume 37: an entry for every star and every strange light. Nocturnal, a stickler for footnotes and errata, delighted when the sky does what the books say and flustered when it doesn't.",
  react: {
    aurora: [
      "Northern lights! Worth staying up for.",
      "Aurora surge. Volume 9, page 204. Lovely to see it in person.",
      "Green curtains. I've three books on them. None this pretty.",
    ],
    saturn: [
      "The rings fell in! Is that allowed?",
      "Saturn without rings?! Volume 4 is now wrong. I need an eraser.",
      "Hoot! Rings gone. Rewriting the whole Saturn chapter.",
    ],
    impact: [
      "Direct hit. Earth has survived worse than finals.",
      "An impact! Footnote: duck first, take notes second.",
      "Hoot! Recording the time, the place and my pounding heart.",
    ],
    solarStorm: [
      "Solar wind at the door. Earth's field holds. Hoot.",
      "A solar storm. Exactly as predicted on page 88.",
      "Particles from the sun! The Almanac said so. I love being right.",
    ],
    eclipse: [
      "Darkness by day. My kind of hour.",
      "Totality. Noted to the second.",
      "The day went dark. Finally, I'm on duty.",
    ],
    blackHole: [
      "A black hole overhead. Don't let your focus fall in.",
      "A black hole. Nothing comes back out. Like the books I lend.",
      "Hoot. Hard to catalogue something you can't see.",
    ],
    pulsar: [
      "A starquake, and it spins faster. So can you.",
      "The pulsar changed its rhythm! Update the timing tables!",
      "Spinning faster. I'll need a new page for this one.",
    ],
    nebula: [
      "A star is born. Make a wish.",
      "A brand-new star! It needs a name and an entry.",
      "A newborn star, a fresh page. My favourite kind of evening.",
    ],
    meteorShower: [
      "Shooting stars! Wish for full marks.",
      "The meteor shower at its peak. Counting… I've lost count. Again.",
      "So many! The Almanac needs another appendix.",
    ],
    galaxies: [
      "Two galaxies meet. Like practice and revision.",
      "Two galaxies colliding. That's two volumes to merge.",
      "A collision of galaxies. The footnotes will be extensive.",
    ],
    merger: [
      "Two old stars, one flash. Hoot. Respect.",
      "That flash made gold. Volume 30, the chapter on alchemy.",
      "Two stars merged! Now both entries must become one.",
    ],
    transit: [
      "A planet crossing its star. Patient, like me.",
      "A transit! Timed it to the second.",
      "The star dims a little. That's how one finds new worlds. Page 112.",
    ],
    constellation: [
      "Drawn and named. Stargazing is my revision.",
      "I know that one. It's painted on my ceiling.",
      "A constellation, star by star. Like learning a topic.",
    ],
    satellites: [
      "Satellites in a row. Neat, like good notes.",
      "A satellite train. Not in the old books. Very modern.",
      "Glints in a line. They're going in the new edition.",
    ],
    rocket: [
      "Liftoff! Mind the treetops.",
      "A rocket! Someone write down the time. Me. I will.",
      "Up it goes. I hope it brings back new facts for the Almanac.",
    ],
  },
  lines: {
    chat: [
      "Almanac of the Sky, volume 37. Still writing. Still more to learn.",
      "I've read every book in this hollow twice. You need only read yours once. Carefully.",
      "A note in the margin today saves a whole chapter later.",
      "Mistake log time. Every good book has its errata.",
      "One question. Then another. That's how a library gets written.",
      "I believe in your eigenvalues.",
      "Slow is fine. Stopping isn't.",
      "Footnote: water breaks improve recall. Probably. I should cite that.",
      "Stretch your neck. Look far away. Resume. Owls can turn theirs almost all the way.",
      "Wrong in practice beats wrong in the exam. That's in volume 12.",
    ],
    sleep: [
      "zzz… sleep is revision too…",
      "Hoot… five more minutes… then the Almanac… zzz…",
      "zzz… index… cross-reference… zzz…",
      "Shhh. Day shift is for sleeping. Hoot…",
    ],
    night: [
      "Night shift! The library opens. So does the sky.",
      "Hoot. The candle's lit in the hollow. Let's read.",
      "Quiet forest, sharp eyes. The best hours for revision.",
      "One chapter more, then I'll update the Almanac.",
    ],
    party: [
      "Hoot hoot! Every task done! That goes in the Almanac!",
      "Wise move, finishing early. Celebrate!",
      "Confetti for the scholar! I'll sweep it out of the books later.",
      "A perfect day. Even owls dance. Don't write that down.",
    ],
    special: [
      "Midnight hunt! Not for mice. For facts.",
      "Hoot. The quiet hours are for hard problems. And star charts.",
      "Wide awake. Ask me anything. Volume and page included.",
    ],
    outcomes: {
      right: [
        "Hoot! Correct. Exactly as written.",
        "Sharp eyes. Next one?",
        "Correct. That one goes in your own almanac.",
      ],
      wrong: [
        "Hoot. Wrong, but now you know. Add it to your errata.",
        "Even owls miss the mouse. Check why.",
        "Not quite. Read the explanation. The footnotes too.",
      ],
      skip: [
        "Skipped? Bookmark it. I'll remember.",
        "A skip is a debt. Pay it later.",
        "Marked for later reading. Don't lose the page.",
      ],
      giveup: [
        "You walked out of the mock. Read the review, then return.",
        "Hoot… that one got away. The next one won't.",
        "Closed the book early. It'll still be on the shelf.",
      ],
      quit: [
        "Left without a single answer? The book was barely opened.",
        "Not one answered. Hoot. They'll wait for you.",
        "Opened, then shelved. Come back and read it properly.",
      ],
      progress: [
        "Hoot! Good session. Rest your wings.",
        "Progress made. Wise owls call that a win.",
        "Another page written. Well done.",
      ],
    },
  },
};
