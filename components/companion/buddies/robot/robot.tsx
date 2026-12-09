import type { Buddy } from "@/components/companion/types";
import { Extras } from "@/components/companion/buddies/extras";

export const Robot = () => (
  <>
    <ellipse cx="40" cy="91" rx="31" ry="5" fill="#1f8a82" />
    <rect x="22" y="88" width="36" height="3" rx="1.5" fill="#5ef2e0" opacity="0.7" />
    <g className="body">
      <rect x="29" y="72" width="8" height="15" rx="3" fill="#5b7a99" />
      <rect x="43" y="72" width="8" height="15" rx="3" fill="#5b7a99" />
      <rect x="20" y="46" width="40" height="30" rx="9" fill="#8fb3d6" />
      <rect x="30" y="54" width="20" height="13" rx="3" fill="#263a52" />
      <circle className="led l1" cx="36" cy="60" r="2.2" fill="#5ef2e0" />
      <circle className="led l2" cx="41" cy="60" r="2.2" fill="#ffc933" />
      <circle className="led l3" cx="46" cy="60" r="2.2" fill="#ff5d73" />
      <rect x="9" y="50" width="9" height="22" rx="4.5" fill="#7a9bbd" />
      <rect className="wing wr" x="62" y="50" width="9" height="22" rx="4.5" fill="#7a9bbd" />
      <line x1="40" y1="12" x2="40" y2="3" stroke="#7a9bbd" strokeWidth="2.5" strokeLinecap="round" />
      <circle className="beacon" cx="40" cy="2" r="3.4" fill="#ff5d73" />
      <rect x="15" y="11" width="50" height="36" rx="13" fill="#a9c7e4" />
      <rect x="21" y="17" width="38" height="24" rx="9" fill="#0d1b2a" />
      <g className="pupils">
        <circle cx="31.5" cy="28" r="5" fill="#5ef2e0" />
        <circle cx="48.5" cy="28" r="5" fill="#5ef2e0" />
        <circle cx="32.8" cy="26.6" r="1.4" fill="#fff" />
        <circle cx="49.8" cy="26.6" r="1.4" fill="#fff" />
      </g>
      <path d="M35 35q5 3 10 0" stroke="#5ef2e0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <rect className="lid" x="21" y="17" width="38" height="24" rx="9" fill="#0d1b2a" />
      <Extras hat={[40, 12]} />
    </g>
  </>
);

export const ROBOT_BUDDY: Buddy = {
  id: "robot",
  name: "Bit the robot",
  scene: "matrix",
  special: { from: 13, to: 14, name: "Overclock" },
  // sleeps never: the city sleeps around it
  sleeps: [],
  art: Robot,
  lore: "Bit is convinced the world is a simulation and keeps filing glitch reports to admins who never answer. Every odd thing is a rendering bug, a patch or a copy-paste. Bit's one certainty: your study progress is real, the only save file that matters.",
  react: {
    aurora: [
      "Aurora surge. Colour shader running hot.",
      "Glitch report: the sky changed colour without a patch note.",
      "Charged particles, they say. Looks like a shader bug to me.",
    ],
    saturn: [
      "Ring count: zero. Unplanned disassembly.",
      "Saturn's rings despawned. Somebody deleted an asset.",
      "Glitch report: planet lost its rings mid-frame. Filing it.",
    ],
    impact: [
      "Impact registered. Systems nominal. Mostly.",
      "Collision detected. Physics engine working as intended. Sadly.",
      "Glitch report: large object clipped into Earth.",
    ],
    solarStorm: [
      "Solar storm detected. Shielding my circuits.",
      "Lag spike from the sun. The servers are struggling.",
      "Particle effects overloaded. Lowering my graphics settings.",
    ],
    eclipse: [
      "Light level: 0%. Switching to night vision.",
      "Two sprites overlapped perfectly. Too perfectly. Suspicious.",
      "The sun texture failed to load. Waiting for it to stream in.",
    ],
    blackHole: [
      "Black hole overhead. Do not divide by zero.",
      "That's a missing texture. A big one.",
      "Glitch report: hole in the map. Please do not walk into it.",
    ],
    pulsar: [
      "Pulsar clock skipped a beat. Recalibrating.",
      "That star's frame rate just jumped. A live patch?",
      "That star blinks on a perfect timer. Like a script.",
    ],
    nebula: [
      "New star online. Welcome to the network.",
      "New object spawned. Spawn count: one star.",
      "A star just loaded in. Somebody's running an update.",
    ],
    meteorShower: [
      "Meteor count: too many. Wishes queued.",
      "Particle system stress test in progress.",
      "So many streaks. They're testing the renderer.",
    ],
    galaxies: [
      "Two galaxies colliding. Calculating… beautiful.",
      "Two objects merging. Collision boxes off, apparently.",
      "Glitch report: galaxies passing through each other.",
    ],
    merger: [
      "Merge complete. No conflicts. Very rare.",
      "Two assets merged into one. Saves memory. Clever.",
      "Bright flash. Probably a shader compiling.",
    ],
    transit: [
      "Brightness dip detected. Planet confirmed.",
      "Small object drawn in front of a big one. Draw order correct.",
      "That planet moves at a perfectly constant speed. Scripted.",
    ],
    constellation: [
      "Pattern recognised. Stars connected.",
      "Stars joined by lines. That's a wireframe. I knew it.",
      "A debug overlay on the sky! Lines between objects! Proof!",
    ],
    satellites: [
      "Satellite train. My cousins say hi.",
      "Objects in a perfect line. Copy-pasted, clearly.",
      "They went dark in order. Being unloaded one by one.",
    ],
    rocket: [
      "Liftoff. Thrust exceeds weight. Physics works.",
      "Rocket leaving the map. Is there an edge? Report back.",
      "If that rocket finds the edge of the world, I want photos.",
    ],
  },
  lines: {
    chat: [
      "Glitch report #4,021: the same pigeon walked past twice. Logged.",
      "I think this world is a simulation. Your progress still saves, though.",
      "If this is a simulation, studying is how you level up your character.",
      "Running motivation.exe. All systems go.",
      "Bug found: you haven't practised today. Patching now?",
      "The admins never answer my tickets. I keep filing them.",
      "Time complexity of procrastination: O(infinity).",
      "Déjà vu means they changed something. Revision means you changed something.",
      "Sorting your tasks by priority. Start with the top one.",
      "Real or simulated, a solved problem stays solved.",
    ],
    sleep: [
      "standby mode… 01111010 01111010…",
      "zzz… defragmenting dreams… are dreams simulated too…",
      "Low power. Glitch log saved. zzz…",
      "bzzt… no input… zzz…",
    ],
    night: [
      "Night mode. Fewer users online. Fewer glitches. Better focus.",
      "Reading at low power. Watching the world for bugs.",
      "Lamp online. Studying in progress. Progress: real.",
      "Evening session: one solved problem, then log off.",
    ],
    party: [
      "All tasks complete. Dance protocol started.",
      "Celebration mode: ON. If this is a simulation, it's a good one.",
      "Checklist: 100%. Confetti: rendered. Mostly.",
      "Achievement unlocked. Someone up there saw that, surely.",
    ],
    special: [
      "Overclock engaged. Processing faster than the simulation. Looking for seams.",
      "Afternoon boost: full speed. Glitches can't keep up.",
      "Temperature rising. Productivity too.",
    ],
    outcomes: {
      right: [
        "Answer verified. Correct.",
        "Correct. Saved to the only file that matters.",
        "Output: correct. No glitch detected.",
      ],
      wrong: [
        "Error detected. Debug the explanation.",
        "Mismatch. Not a glitch. A learning step.",
        "Wrong output. Logging it to your mistakes list.",
      ],
      skip: [
        "Question skipped. Added to the backlog.",
        "Null answer received. I'll flag it.",
        "Skipped. It'll respawn later.",
      ],
      giveup: [
        "Process terminated early. Review, then reboot.",
        "Mock aborted. No hard feelings. Restart when ready.",
        "Exit detected. The save point is still there.",
      ],
      quit: [
        "Session closed with zero answers. Suspicious. A glitch?",
        "No input detected. The questions are still loaded.",
        "Exited before the first answer. Reload when ready.",
      ],
      progress: [
        "Session saved. Progress logged. Well done.",
        "Answers committed. Real progress, in any simulation.",
        "Questions answered: more than zero. Efficiency up.",
      ],
    },
  },
};
