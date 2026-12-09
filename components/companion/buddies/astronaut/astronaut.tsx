import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

export const Astronaut = () => (
  <>
    <g className="body float">
      <rect x="14" y="45" width="10" height="30" rx="4" fill="#c5ced9" />
      <ellipse cx="22" cy="90" rx="0" ry="0" />
      <ellipse className="wing wl" cx="19" cy="60" rx="6.5" ry="13" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <ellipse className="wing wr" cx="61" cy="60" rx="6.5" ry="13" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <rect x="22" y="46" width="36" height="34" rx="14" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <rect x="32" y="54" width="16" height="11" rx="3" fill="#3a86ff" />
      <circle className="led l1" cx="37" cy="59.5" r="1.9" fill="#fff" />
      <circle className="led l2" cx="43" cy="59.5" r="1.9" fill="#ffc933" />
      <ellipse cx="32" cy="82" rx="7.5" ry="8" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <ellipse cx="48" cy="82" rx="7.5" ry="8" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <ellipse cx="32" cy="88" rx="8" ry="4" fill="#ff6b6b" />
      <ellipse cx="48" cy="88" rx="8" ry="4" fill="#ff6b6b" />
      <line x1="60" y1="16" x2="64" y2="6" stroke="#cfd8e3" strokeWidth="2" />
      <circle cx="64" cy="5" r="3" fill="#ff9a3c" />
      <circle cx="40" cy="30" r="22" fill="#f2f5f9" stroke="#cfd8e3" strokeWidth="1.4" />
      <ellipse cx="40" cy="31" rx="16.5" ry="13.5" fill="#14213d" />
      <path d="M28 25q6-6 14-5" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.4" />
      <g className="pupils">
        <circle cx="34" cy="32" r="4" fill="#fff" />
        <circle cx="46" cy="32" r="4" fill="#fff" />
        <circle cx="34.6" cy="32.4" r="2" fill="#14213d" />
        <circle cx="46.6" cy="32.4" r="2" fill="#14213d" />
      </g>
      <ellipse className="lid" cx="40" cy="31" rx="16.5" ry="13.5" fill="#14213d" />
      <Extras hat={[40, 8]} />
    </g>
  </>
);

export const ASTRONAUT_BUDDY: Buddy = {
  id: "astro",
  name: "Nova the astronaut",
  scene: "space",
  special: { from: 11, to: 12, name: "Spacewalk" },
  // sleeps on station time (GMT), so India's early morning
  sleeps: [[4, 11]],
  art: Astronaut,
  lore: "Nova is out on a very long mission, tethered to a shuttle near a black hole, and radios Mission Control every day. Mission Control never answers, so Nova keeps the mission log anyway and misses small Earth things: rain, toast, grass. Cheerful, a bit lonely, always logging.",
  react: {
    aurora: [
      "Auroras! I've only seen them from above. I miss seeing them from below.",
      "Mission Control, aurora surge spotted. …Fine, I'll log it.",
      "The northern lights. I'd trade a month of space food to stand under them.",
    ],
    saturn: [
      "Saturn lost its rings! I wanted to visit those.",
      "Mission Control, Saturn's rings are coming down! Please advise. …Anyone?",
      "Logged: Saturn, now ringless. Nobody back home will believe me.",
    ],
    impact: [
      "Impact confirmed. Earth, are you okay?",
      "Earth got hit! That's where my toast is!",
      "Mission Control, are you still there?! …Were you ever?",
    ],
    solarStorm: [
      "Solar storm! Into the shielded module, crew. Crew of one.",
      "Radio's full of static. So, no change.",
      "The storm hit Earth's magnetic field. It held. Good planet.",
    ],
    eclipse: [
      "Totality. Even from up here, that gives me chills.",
      "Logged: the Moon covered the Sun. Back home everyone's looking up.",
      "A dark sky at noon. Mission Control, is this why you went quiet?",
    ],
    blackHole: [
      "Black hole overhead. Not on our flight plan.",
      "Logged: black hole, close. Tether: holding. Nerves: less so.",
      "I live next door to one of those. You get used to it. You don't.",
    ],
    pulsar: [
      "That pulsar keeps better time than Mission Control.",
      "A starquake! The pulsar spun up. Logging the new beat.",
      "Its signal is the only one that ever reaches me. Hi, pulsar.",
    ],
    nebula: [
      "A star is born! A stellar nursery, live.",
      "Logged: new star. Name suggestion: Toast.",
      "A baby star. Nobody radios it either. Welcome to the club.",
    ],
    meteorShower: [
      "Meteor shower! Mind the visor.",
      "On the ground you wish on those. Up here you dodge them.",
      "Logged: meteors, many. Wishes: one. Go home.",
    ],
    galaxies: [
      "Two galaxies colliding. Billions of years, live.",
      "Two galaxies, one home. Must be nice.",
      "Logged: galaxies merging. They found each other. I'm happy for them.",
    ],
    merger: [
      "Two dead stars merge. That's where gold comes from.",
      "That flash made gold. I'd trade it all for one rainy day.",
      "Mission Control, big flash on the scopes. Please confirm. …Sigh.",
    ],
    transit: [
      "A planet crossing its star. That's how we find new worlds.",
      "Logged: transit. Maybe someone on that planet is studying too.",
      "A new world, passing by. Not home, though.",
    ],
    constellation: [
      "Sailors used to steer by that one. I steer by it now.",
      "That constellation points home. I check it every night.",
      "Logged: constellation, drawn and named. An old friend.",
    ],
    satellites: [
      "Satellite train! Wave, they might be friends of mine.",
      "Hey, satellites! Is Mission Control's radio broken? Blink twice.",
      "They went dark in Earth's shadow. At least they know where home is.",
    ],
    rocket: [
      "Liftoff! Godspeed, crew.",
      "A rocket! Is it coming to pick me up? …Please?",
      "Fly safe. Tell Mission Control I said hi. Again.",
    ],
  },
  lines: {
    chat: [
      "Mission Control, come in. …Nothing. I'll log it anyway.",
      "Mission log, day 1,402: still no reply. Still studying.",
      "I miss rain. And toast. And grass. You've got all three. Enjoy them, then study.",
      "Mission Control, the student is working hard. Please acknowledge.",
      "Small steps. One giant leap by exam day.",
      "Nobody answers out here, so I answer myself. Try that with flash cards.",
      "From up here Earth looks tiny. Your to-do list, tinier.",
      "Gravity pulls. Discipline pulls back.",
      "If Mission Control ever calls back, I'll tell them about your streak.",
      "Tether checked. Checklist next. One item at a time.",
    ],
    sleep: [
      "floating… zzz… Mission Control… come in… zzz…",
      "zzz… dreaming of rain on a tin roof…",
      "zzz… sleeping bag strapped to the wall… radio on, just in case…",
      "Quiet cabin. Log closed for the night.",
    ],
    night: [
      "Night cycle. Earth's lights are on down there. Hi, everyone.",
      "Mission log, evening: one more topic, then lights out.",
      "I can see your city's lights from here. Probably. Study on.",
      "The radio's quiet. Good for focus. Very good for focus.",
    ],
    party: [
      "Mission complete! Mission Control, did you see that?! …Anyone?",
      "All tasks docked. Zero-g dance party!",
      "Logging this one in capitals: EVERYTHING DONE.",
      "One small step for you. One giant party for me, alone, in orbit. Yay!",
    ],
    special: [
      "Spacewalk time! Tethered to the study plan.",
      "Out on the hull. If the radio crackles, tell me.",
      "Spacewalk in progress. Great view of Earth. And your progress.",
    ],
    outcomes: {
      right: [
        "Mission Control, correct answer! …I'll log it myself.",
        "Perfect landing.",
        "Logged: correct. Best entry today.",
      ],
      wrong: [
        "Small course correction. Read the explanation, then relaunch.",
        "Off target. Even I miss the docking port sometimes.",
        "Logged: wrong. Mission continues.",
      ],
      skip: [
        "Question parked in orbit. We'll circle back.",
        "Skipped. I've noted its coordinates.",
        "Leaving it in orbit for now. Catch it on the next pass.",
      ],
      giveup: [
        "Mission aborted. Debrief on the review page.",
        "Abort logged. The next launch window is whenever you choose.",
        "Even crews scrub a launch. Try again.",
      ],
      quit: [
        "Leaving before a single answer? The mission didn't launch.",
        "No answers logged. The questions are still in orbit.",
        "Scrubbed before liftoff. Next window soon?",
      ],
      progress: [
        "Good orbit today. Progress logged.",
        "Mission segment complete. Resume from here next time.",
        "Log updated. You did more today than Mission Control did.",
      ],
    },
  },
};
