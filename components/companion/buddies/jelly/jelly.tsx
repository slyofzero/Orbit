import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

export const Jelly = () => (
  <>
    <circle className="bub" cx="14" cy="60" r="3" fill="none" stroke="#bff3ff" strokeWidth="1.3" />
    <circle className="bub b2" cx="68" cy="52" r="2.2" fill="none" stroke="#bff3ff" strokeWidth="1.3" />
    <circle className="bub b3" cx="22" cy="80" r="1.8" fill="none" stroke="#bff3ff" strokeWidth="1.2" />
    <g className="body float">
      {[22, 31, 40, 49, 58].map((x, i) => (
        <path
          key={x}
          className="tent"
          style={{ animationDelay: `${-i * 0.5}s` }}
          d={`M${x} 56 q${i % 2 ? 5 : -5} 12 0 24 q-4 6 0 10`}
          stroke="#f472b6"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
        />
      ))}
      <ellipse cx="40" cy="38" rx="25" ry="25" fill="#f472b6" />
      <circle cx="26" cy="22" r="3.2" fill="#f9a8d4" />
      <circle cx="52" cy="20" r="2.4" fill="#f9a8d4" />
      <circle cx="58" cy="30" r="1.8" fill="#f9a8d4" />
      <circle cx="31" cy="40" r="7.5" fill="#fff" />
      <circle cx="49" cy="40" r="7.5" fill="#fff" />
      <g className="pupils">
        <circle cx="31" cy="40" r="3.8" fill="#3b0a3c" />
        <circle cx="49" cy="40" r="3.8" fill="#3b0a3c" />
        <circle cx="32.2" cy="38.8" r="1.1" fill="#fff" />
        <circle cx="50.2" cy="38.8" r="1.1" fill="#fff" />
      </g>
      <ellipse className="lid" cx="31" cy="40" rx="8" ry="8" fill="#f472b6" />
      <ellipse className="lid" cx="49" cy="40" rx="8" ry="8" fill="#f472b6" />
      <ellipse cx="22" cy="50" rx="4" ry="2.4" fill="#fb7185" opacity="0.6" />
      <ellipse cx="58" cy="50" rx="4" ry="2.4" fill="#fb7185" opacity="0.6" />
      <path d="M35 51q5 4 10 0" stroke="#3b0a3c" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <Extras hat={[40, 18]} />
    </g>
  </>
);

export const JELLY_BUDDY: Buddy = {
  id: "jelly",
  name: "Blob the jellyfish",
  scene: "sea",
  special: { from: 20, to: 21, name: "Glow hour" },
  // sleeps with the tides: before dawn, and an afternoon drift
  sleeps: [
    [2, 8],
    [14, 16],
  ],
  art: Jelly,
  lore: "Blob lives on the reef by the old shipwreck and has only ever seen the sky through the water. Blob believes the stars are sky-jellies: family who floated up long ago, Grandma Blob among them. One day Blob means to float to the surface and wave. Gentle, dreamy, glows when happy.",
  react: {
    aurora: [
      "The sky is glowing like me! Are they family?",
      "Green waves in the sky! The sky-jellies are dancing!",
      "Blub! The whole sky is glowing, like the deep sea!",
    ],
    saturn: [
      "A planet with a floaty, and the floaty broke! Oh no.",
      "Saturn's ring is falling. Like a bubble ring popping.",
      "Poor Saturn. I'd lend it my glow.",
    ],
    impact: [
      "Even down here, I felt that.",
      "Blub! The whole sea shook! Is everyone up there okay?",
      "Something big fell. I hope no sky-jellies were in the way.",
    ],
    solarStorm: [
      "Blub. The sky got prickly.",
      "A big wave from the sun! The sky has tides too!",
      "The sky is shimmering. Even the surface looks fizzy.",
    ],
    eclipse: [
      "Dark! Time for my glow to shine.",
      "The sun went out! Now everyone can see the sky-jellies!",
      "Blub. The surface went dark. I'm glowing extra, just in case.",
    ],
    blackHole: [
      "Blub. A whirlpool in the sky.",
      "A sky whirlpool! Swim away, family, swim away!",
      "Even the sky has deep dark trenches. Like the abyss down here.",
    ],
    pulsar: [
      "It pulses like me. Faster, though.",
      "A sky-jelly that blinks really fast! Hello!",
      "Pulse, pulse, pulse. That's how we say hi down here!",
    ],
    nebula: [
      "A tiny new star. Like a baby jellyfish.",
      "A new sky-jelly is born! Welcome to the family!",
      "Blub! A baby star in a big cloud. Like jelly eggs in the current.",
    ],
    meteorShower: [
      "Shooting stars. I see them through the water.",
      "Sky-jellies swimming really fast! Where are they going?",
      "So many streaks! Is it a sky-jelly race?",
    ],
    galaxies: [
      "Two swirls meeting. Like currents.",
      "Two big families of sky-jellies joining! A reunion!",
      "Two galaxies hugging. I'd hug mine too, if I could reach.",
    ],
    merger: [
      "Two stars hugged. Very bright hug.",
      "Two old sky-jellies became one. That's love. Blub.",
      "A flash! Even the shipwreck lit up.",
    ],
    transit: [
      "A little planet swimming across its star.",
      "Something swimming in front of the sun. Like a fish under the surface.",
      "A dark dot crossing the light. That's what I look like from above!",
    ],
    constellation: [
      "Join the dots. Like plankton at night.",
      "A shape in the sky! Is it a family photo?",
      "The sky-jellies lined up for a picture. Blub!",
    ],
    satellites: [
      "A school of shiny fish up there.",
      "Little lights swimming in a line! Like jellies in a current.",
      "They're going dark one by one. Sleep well, little lights.",
    ],
    rocket: [
      "Blub! Something swam up, really fast.",
      "A rocket! Can it take a message to Grandma?",
      "Up, up, up! That's where I want to go one day.",
    ],
  },
  lines: {
    chat: [
      "Grandma Blob floated up to the sky when I was little. Now she's a star. Blub.",
      "Every night I count the sky-jellies. There's always one more cousin.",
      "One day I'll float up to the surface and wave at them. After my studies.",
      "Go with the flow. Then solve the problem.",
      "The sky-jellies glow so they can find each other. Glow a little, study a little.",
      "Blub. Take a deep breath. Then dive in.",
      "Be soft with yourself, firm with your schedule.",
      "I wrote the stars a letter and sent it up in a bottle from the shipwreck.",
      "The surface is far, but I rise a little every day. Like your progress.",
      "Swim lanes: one topic at a time.",
    ],
    sleep: [
      "blub… zzz… hi, Grandma… zzz…",
      "zzz… floating up… up… zzz…",
      "blub… the sea is so quiet… zzz…",
      "Glow off. Dreaming of the sky… blub…",
    ],
    night: [
      "Night! The sky-jellies are out. I'll read by their light.",
      "Blub. Reading by my own glow. And theirs.",
      "Quiet tide. The family is shining up there.",
      "Soft light, steady focus. Blub.",
    ],
    party: [
      "Blub blub! All done! The sky-jellies are cheering, I can tell!",
      "Glowing with pride. Party time!",
      "You did it! Splash! I'll tell the family tonight.",
      "A whole day done. I'm floating higher than ever.",
    ],
    special: [
      "Glow hour! I'm shining up at the family. Shine with me.",
      "Blub. Glow on. If the sky-jellies see it, they'll know I'm studying.",
      "Evening glow. Everything's calmer. Good time for a hard problem.",
    ],
    outcomes: {
      right: ["Blub! You got it.", "Glowing with pride. Correct!", "Correct! The sky-jellies would twinkle for that."],
      wrong: [
        "Blub… wrong. Drift back and read why.",
        "A little current pushed you off. Try again.",
        "Wrong, but you're still afloat.",
      ],
      skip: [
        "Floating past this one. Blub.",
        "Skipped. It'll bob back up later.",
        "Let it drift for now. The tide brings it back.",
      ],
      giveup: [
        "You swam out of the mock. The tide comes back.",
        "Blub… that was a rough current. Rest, then return.",
        "Even jellies drift off course. Come back when you're ready.",
      ],
      quit: [
        "Blub… swimming off without a single answer?",
        "Not one answer. That's okay. The questions will float until you're back.",
        "You drifted away early. Grandma says come back soon.",
      ],
      progress: [
        "Blub. Nice swim. Every answer counts.",
        "You made waves today. Rest, then return.",
        "A little closer to the surface. Good session.",
      ],
    },
  },
};
