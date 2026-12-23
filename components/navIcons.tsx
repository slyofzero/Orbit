// The side rail's icons, its foot (RailDock) included: an everyday thing with one odd idea from space, and one gold part that moves on hover
// (styles/animations/nav-icons.css). Why they look like this and how to draw another: VIBE.md, "Sidebar icons".
// 32×32, lines in the text colour, `BODY` = its faint fill, `GOLD` = the starlight part. Decorative: always beside a label.
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";

type P = { className?: string };

const NavSvg = ({ children, className }: P & { children: ReactNode }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={cx("nav-icon", className)}
  >
    {children}
  </svg>
);

const BODY = { fill: "currentColor", fillOpacity: 0.16 };
const GOLD = { fill: "var(--hi)" };
const DOT = { fill: "currentColor", stroke: "none" };

/** Today: a sun peeking over the edge of a planet. */
export const NavToday = (p: P) => (
  <NavSvg {...p}>
    <clipPath id="nav-today-sky">
      <path d="M0 0h32v25.5h-3a21 21 0 00-26 0H0z" />
    </clipPath>
    <path className="nav-rays" d="M16 5.2V3M8.4 8.4L6.8 6.8M23.6 8.4l1.6-1.6M5.2 16H3M26.8 16H29" />
    <g clipPath="url(#nav-today-sky)">
      <g className="nav-sun">
        <circle cx="16" cy="16" r="7" {...GOLD} />
        <g className="nav-eyes" {...DOT}>
          <circle cx="13.4" cy="16" r="1.25" />
          <circle cx="18.6" cy="16" r="1.25" />
        </g>
      </g>
    </g>
    <path d="M3 25.5a21 21 0 0126 0" />
    <path d="M3 25.5a21 21 0 0126 0q-2 3.5-6 3.5H9q-4 0-6-3.5z" {...BODY} stroke="none" />
    <path d="M10 27.5h4M19 26.5h2" />
  </NavSvg>
);

/** Planner: a calendar with a flight path to a star. */
export const NavPlanner = (p: P) => (
  <NavSvg {...p}>
    <rect x="4" y="6" width="24" height="22" rx="5" {...BODY} />
    <path d="M4 12.5h24M11 3.5v4.5M21 3.5v4.5" />
    <path d="M9 24c4.5.5 3-5 7-5" strokeDasharray="0.1 3.3" />
    <path
      className="nav-star"
      d="M21.5 14.8l1.2 2.7 2.7 1.2-2.7 1.2-1.2 2.7-1.2-2.7-2.7-1.2 2.7-1.2z"
      {...GOLD}
      strokeWidth="1.4"
    />
  </NavSvg>
);

/** Practice: a pencil that is also a rocket. */
export const NavPractice = (p: P) => (
  <NavSvg {...p}>
    <g transform="rotate(45 16 16)">
      <g className="nav-rocket">
        <path className="nav-flame" d="M12.8 24.5c0 3 1.7 4.4 3.2 6.5 1.5-2.1 3.2-3.5 3.2-6.5z" {...GOLD} />
        <path d="M11 15.5l-4 4.7v3.6l4-1.8M21 15.5l4 4.7v3.6l-4-1.8" {...BODY} />
        <path d="M16 0l5 9v15.5H11V9z" {...BODY} />
        <path d="M11 9q2.5 1.8 5 0 2.5 1.8 5 0" />
        <path d="M16 0l1.7 3.1h-3.4z" fill="currentColor" />
        <path d="M16 13.5v3M11 20.5h10" />
      </g>
    </g>
  </NavSvg>
);

/** Stats: bars with a small ringed planet on the tallest. */
export const NavStats = (p: P) => (
  <NavSvg {...p}>
    <rect x="3" y="22.5" width="6.5" height="6.5" rx="1.8" {...BODY} />
    <rect x="12" y="18" width="6.5" height="11" rx="1.8" {...BODY} />
    <rect x="21" y="13.5" width="6.5" height="15.5" rx="1.8" {...BODY} />
    <g className="nav-hopper">
      <circle cx="24.2" cy="7.4" r="3.6" {...GOLD} />
      <path d="M20.8 8.6c-1.6 1-2.4 1.9-2.1 2.3.5.8 3.7-.3 7-2.3s5.5-4.2 5-5c-.3-.4-1.5-.2-3.2.5" strokeWidth="1.6" />
    </g>
  </NavSvg>
);

/** Hub: a UFO beaming up a crate, the way one click brings a thing into your Orbit. */
export const NavHub = (p: P) => (
  <NavSvg {...p}>
    <path className="nav-beam" d="M11.5 17h9L25 30H7z" fill="var(--hi)" fillOpacity="0.55" stroke="none" />
    <rect className="nav-crate" x="12.7" y="21" width="6.6" height="6.6" rx="1.5" {...GOLD} />
    <g className="nav-ufo">
      <path d="M10.5 8.7V8a5.5 5.5 0 0111 0v.7" {...BODY} />
      <g className="nav-eyes" {...DOT}>
        <circle cx="14" cy="6.2" r="1.15" />
        <circle cx="18" cy="6.2" r="1.15" />
      </g>
      <ellipse cx="16" cy="12.7" rx="13" ry="4.3" {...BODY} />
      <path d="M9 13h.01M16 14h.01M23 13h.01" />
    </g>
  </NavSvg>
);

/** Cosmic event: a little comet, as startled as you are. */
export const NavCosmic = (p: P) => (
  <NavSvg {...p}>
    <g className="nav-comet">
      <path d="M6.2 15.2L28 4 16.8 25.8" {...BODY} />
      <circle cx="11.5" cy="20.5" r="7.5" {...GOLD} />
      <g className="nav-eyes" {...DOT}>
        <circle cx="8" cy="20" r="1.3" />
        <circle cx="12.6" cy="22.6" r="1.3" />
      </g>
    </g>
    <path className="nav-streaks" d="M13 5l3-1.5M27 19l1.5-3" />
  </NavSvg>
);

/** Settings: a gear with its own moon. */
export const NavSettings = (p: P) => (
  <NavSvg {...p}>
    <g className="nav-gear">
      <path
        d="M21.9 20.6L24.7 21.7M17.6 24.9L18.7 27.7M11.4 24.9L10.3 27.7M7.1 20.6L4.3 21.7M7.1 14.4L4.3 13.3M11.4 10.1L10.3 7.3M17.6 10.1L18.7 7.3M21.9 14.4L24.7 13.3"
        strokeWidth="4"
        strokeLinecap="butt"
      />
      <circle cx="14.5" cy="17.5" r="7.5" {...BODY} />
      <circle cx="14.5" cy="17.5" r="2.4" />
    </g>
    <g className="nav-moon">
      <path d="M15.0 2.5A15 15 0 0120.1 3.6M28.4 11.9A15 15 0 0129.5 17.0" strokeWidth="1.6" />
      <circle cx="25.1" cy="6.9" r="3" {...GOLD} />
    </g>
  </NavSvg>
);

// ---- Courses (components/courses/nav.tsx)

/** Courses: a planet that has just graduated. Its tassel swings. */
export const NavCourses = (p: P) => (
  <NavSvg {...p}>
    <circle cx="16" cy="20" r="9" {...BODY} />
    <g className="nav-eyes" {...DOT}>
      <circle cx="13" cy="20.5" r="1.3" />
      <circle cx="19" cy="20.5" r="1.3" />
    </g>
    <path d="M16 3L3 8.5 16 14l13-5.5z" fill="var(--sheet)" stroke="none" />
    <path d="M16 3L3 8.5 16 14l13-5.5z" {...BODY} />
    <g className="nav-tassel">
      <path d="M26 10v5.5" strokeWidth="1.6" />
      <circle cx="26" cy="17.5" r="2.2" {...GOLD} strokeWidth="1.6" />
    </g>
  </NavSvg>
);

/** Readings: an open book with a moon rising out of it. */
export const NavReadings = (p: P) => (
  <NavSvg {...p}>
    <circle className="nav-sun" cx="16" cy="9" r="5" {...GOLD} />
    <path d="M16 15c-3-2.5-7.5-3-13-2.5v14c5.5-.5 10 0 13 2.5z" {...BODY} />
    <path d="M16 15c3-2.5 7.5-3 13-2.5v14c-5.5-.5-10 0-13 2.5z" {...BODY} />
    <path d="M7 17.5c1.8 0 3.5.2 5 .8M25 17.5c-1.8 0-3.5.2-5 .8" strokeWidth="1.5" />
  </NavSvg>
);

/** Assignments: a sheet of paper that earned its star. */
export const NavAssignments = (p: P) => (
  <NavSvg {...p}>
    <path d="M7 3h13l5 5v18a3 3 0 01-3 3H7a3 3 0 01-3-3V6a3 3 0 013-3z" {...BODY} />
    <path d="M20 3v5h5M9 11h6M9 16h9" />
    <path
      className="nav-star"
      d="M22.5 16.5l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z"
      {...GOLD}
      strokeWidth="1.6"
    />
  </NavSvg>
);

/** Discussion: a speech bubble with an antenna: somebody out there has a question. */
export const NavDiscussion = (p: P) => (
  <NavSvg {...p}>
    <g className="nav-antenna">
      <path d="M20 9l3-5" />
      <circle cx="24" cy="3.5" r="2.3" {...GOLD} strokeWidth="1.6" />
    </g>
    <path d="M7 9h18a4 4 0 014 4v7a4 4 0 01-4 4h-9l-7 5v-5H7a4 4 0 01-4-4v-7a4 4 0 014-4z" {...BODY} />
    <g className="nav-eyes" {...DOT}>
      <circle cx="11.5" cy="16.5" r="1.5" />
      <circle cx="20.5" cy="16.5" r="1.5" />
    </g>
    <path d="M14.5 18.8c.9.8 2.1.8 3 0" strokeWidth="1.6" />
  </NavSvg>
);

/** Content: a pile of books, the top one weightless. */
export const NavContent = (p: P) => (
  <NavSvg {...p}>
    <rect x="4" y="23" width="24" height="6" rx="2" {...BODY} />
    <rect x="7" y="16" width="19" height="6" rx="2" {...BODY} />
    <g className="nav-float">
      <rect x="8" y="5" width="16" height="6" rx="2" transform="rotate(-9 16 8)" {...GOLD} />
    </g>
    <path d="M9 26h4M12 19h3" strokeWidth="1.5" />
  </NavSvg>
);

/** Handed-in work: a tray that catches falling pages. */
export const NavWork = (p: P) => (
  <NavSvg {...p}>
    <rect className="nav-drop" x="10" y="3" width="12" height="13" rx="2" {...GOLD} />
    <path d="M3 18h7l2 4h8l2-4h7v8a3 3 0 01-3 3H6a3 3 0 01-3-3z" fill="var(--sheet)" stroke="none" />
    <path d="M3 18h7l2 4h8l2-4h7v8a3 3 0 01-3 3H6a3 3 0 01-3-3z" {...BODY} />
    <path d="M3 18l3-6M29 18l-3-6" />
  </NavSvg>
);

/** Share: a dish that has found somebody to talk to. */
export const NavShare = (p: P) => (
  <NavSvg {...p}>
    <path d="M5 11a11.5 11.5 0 0016 16z" {...BODY} />
    <path d="M13 19l5.5-5.5M9 26l-2 3.5M9 26l4 3.5" />
    <circle cx="20" cy="12" r="2.6" {...GOLD} />
    <g className="nav-waves">
      <path d="M21 5.5a6.5 6.5 0 015.5 5.5M22 1.5a10.5 10.5 0 018.5 8.5" />
    </g>
  </NavSvg>
);
