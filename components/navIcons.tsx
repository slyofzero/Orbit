// The Hub's own icon: a UFO with one gold part that moves on hover (styles/animations/nav-icons.css).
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
