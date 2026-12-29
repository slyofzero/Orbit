// The bottom menu's icons and the two corner buttons beside it: plain line drawings of things on and around the rooftop.
// 24x24, lines in the text colour. Decorative: always beside a label.

const DockSvg = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

/** An open book. */
export const DockToday = () => (
  <DockSvg d="M4 5.5C7 4 10 4 12 6C14 4 17 4 20 5.5V19C17 17.6 14 17.6 12 19.4C10 17.6 7 17.6 4 19ZM12 6V19" />
);

/** Three steps, one after the other. */
export const DockRoutine = () => (
  <DockSvg d="M6 4a2 2 0 1 0 0 4a2 2 0 0 0 0-4ZM6 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4ZM6 8v8M12 6h8M12 12h5M12 18h8" />
);

/** A calendar with a tick. */
export const DockPlan = () => <DockSvg d="M4 6H20V20H4ZM4 10.5H20M8 3.5V7.500M16 3.5V7.500M8 15L11 17.500L16 13" />;

/** Books on a shelf, one leaning. */
export const DockPractice = () => <DockSvg d="M4 20V5H8V20ZM8 20V8H12V20ZM13.4 8.6L17 7.4L21 19L17.3 20.2ZM3 20H21" />;

/** A plant in a pot. */
export const DockProgress = () => (
  <DockSvg d="M7 15H17L15.6 21H8.4ZM12 15V8M12 11C8 11 6 9 6 5C10 5 12 7 12 11ZM12 9C12 5.5 14 3.6 18 3.6C18 7.4 16 9 12 9Z" />
);

/** A market stall. */
export const DockHub = () => (
  <DockSvg d="M4 9L6 4H18L20 9M5 9V20H19V9M4 9A2.7 2.7 0 0 0 9.300 9A2.7 2.7 0 0 0 14.700 9A2.7 2.7 0 0 0 20 9M9.500 20V14H14.500V20" />
);

/** A glass of chai, steaming. */
export const DockFocus = () => (
  <DockSvg d="M8 8H16L15 20H9ZM8.4 12H15.6M10.5 5C9.7 4 11.3 3.4 10.5 2.2M13.8 5C13 4 14.6 3.4 13.8 2.2" />
);

/** A gear. */
export const DockSettings = () => (
  <DockSvg d="M10.43 5.18L10.47 2.32L13.53 2.32L13.57 5.18L15.71 6.06L17.76 4.07L19.93 6.24L17.94 8.29L18.82 10.43L21.68 10.47L21.68 13.53L18.82 13.57L17.94 15.71L19.93 17.76L17.76 19.93L15.71 17.94L13.57 18.82L13.53 21.68L10.47 21.68L10.43 18.82L8.29 17.94L6.24 19.93L4.07 17.76L6.06 15.71L5.18 13.57L2.32 13.53L2.32 10.47L5.18 10.43L6.06 8.29L4.07 6.24L6.24 4.07L8.29 6.06ZM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6" />
);

/** Mountains with a small sun: the places. */
export const DockPlaces = () => (
  <DockSvg d="M2 19.500L9 8L13.500 15L16 11.500L22 19.500ZM17.500 4a1.800 1.800 0 1 0 0 3.600a1.800 1.800 0 0 0 0-3.600" />
);

/** A crescent moon: make it night. */
export const DockMoon = () => <DockSvg d="M20.5 14.500A8.700 8.700 0 1 1 9.500 3.500A7 7 0 0 0 20.500 14.500Z" />;

/** A sun: make it day. */
export const DockSun = () => (
  <DockSvg d="M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5" />
);

/** A music note. */
export const DockSounds = () => (
  <DockSvg d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M20 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0" />
);
