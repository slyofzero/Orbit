// Small line icons (24×24, stroke = currentColor). Decorative: always paired with a text label or aria-label.

type P = { className?: string };
const Svg = ({ children, className }: P & { children: React.ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {children}
  </svg>
);

export const IconSun = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
);
export const IconMoon = (p: P) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />
  </Svg>
);
export const IconMonitor = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </Svg>
);
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </Svg>
);
export const IconX = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Svg>
);
export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </Svg>
);
export const IconFilter = (p: P) => (
  <Svg {...p}>
    <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" />
  </Svg>
);
export const IconArrowRight = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const IconPlay = (p: P) => (
  <Svg {...p}>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
  </Svg>
);
/** A video on a screen: the "Watch" part of a routine step. */
export const IconWatch = (p: P) => (
  <Svg {...p}>
    <path d="M3 5h18v14H3zM10 9l5 3-5 3z" />
  </Svg>
);
export const IconRefresh = (p: P) => (
  <Svg {...p}>
    <path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" />
  </Svg>
);
export const IconUpload = (p: P) => (
  <Svg {...p}>
    <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
  </Svg>
);

export const IconDownload = (p: P) => (
  <Svg {...p}>
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </Svg>
);

// editor toolbar
export const IconBold = (p: P) => (
  <Svg {...p}>
    <path d="M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z" />
  </Svg>
);
export const IconItalic = (p: P) => (
  <Svg {...p}>
    <path d="M19 4h-9M14 20H5M15 4L9 20" />
  </Svg>
);
export const IconUnderline = (p: P) => (
  <Svg {...p}>
    <path d="M6 4v6a6 6 0 0012 0V4M4 21h16" />
  </Svg>
);
export const IconStrike = (p: P) => (
  <Svg {...p}>
    <path d="M16 6.5A4 4 0 0012 4.5c-2.5 0-4 1.4-4 3.3 0 1.4.8 2.5 2.6 3.2M8 17.5a4.5 4.5 0 004 2c2.3 0 4-1.3 4-3.4 0-.7-.2-1.3-.5-1.8M4 12h16" />
  </Svg>
);
export const IconHeading = (p: P) => (
  <Svg {...p}>
    <path d="M6 4v16M18 4v16M6 12h12" />
  </Svg>
);
export const IconList = (p: P) => (
  <Svg {...p}>
    <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </Svg>
);
export const IconListNumbered = (p: P) => (
  <Svg {...p}>
    <path d="M10 6h11M10 12h11M10 18h11M4 4h1.5v4M3.5 8h3.5M3.5 14.5a1.5 1.5 0 013 0c0 1.5-3 2-3 3.5h3" />
  </Svg>
);
export const IconQuote = (p: P) => (
  <Svg {...p}>
    <path d="M7 7h4v4c0 3-1.5 5-4 6M15 7h4v4c0 3-1.5 5-4 6" />
  </Svg>
);
export const IconCode = (p: P) => (
  <Svg {...p}>
    <path d="M8 8l-4 4 4 4M16 8l4 4-4 4" />
  </Svg>
);
export const IconCodeBlock = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M10 9.5L7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5" />
  </Svg>
);
export const IconLink = (p: P) => (
  <Svg {...p}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
  </Svg>
);
export const IconImage = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.5" />
    <path d="M21 16l-5-5-9 8" />
  </Svg>
);
export const IconCalculator = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" />
  </Svg>
);
export const IconSigma = (p: P) => (
  <Svg {...p}>
    <path d="M18 5H6l6 7-6 7h12" />
  </Svg>
);
export const IconDivider = (p: P) => (
  <Svg {...p}>
    <path d="M3 12h18M8 6h8M8 18h8" />
  </Svg>
);
export const IconSparkle = (p: P) => (
  <Svg {...p}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </Svg>
);
export const IconCalendar = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Svg>
);
export const IconClock = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 3" />
  </Svg>
);
export const IconChevronLeft = (p: P) => (
  <Svg {...p}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);
export const IconChevronRight = (p: P) => (
  <Svg {...p}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
export const IconChevronDown = (p: P) => (
  <Svg {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);
export const IconHelp = (p: P) => (
  <Svg {...p}>
    <path d="M9.2 9.2a2.9 2.9 0 015.6 1c0 1.9-2.8 2.4-2.8 4" />
    <path d="M12 18h.01" />
  </Svg>
);
/** A question mark in a ring: questions to practise. */
export const IconQuestions = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.6a2.5 2.5 0 014.9.8c0 1.7-2.5 2-2.5 3.5" />
    <path d="M12 17h.01" />
  </Svg>
);
export const IconInfo = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.5h.01" />
  </Svg>
);
export const IconAlert = (p: P) => (
  <Svg {...p}>
    <path d="M10.3 4.2L2.6 17.5A2 2 0 004.3 20.5h15.4a2 2 0 001.7-3L13.7 4.2a2 2 0 00-3.4 0z" />
    <path d="M12 9.5v4M12 17h.01" />
  </Svg>
);
export const IconStop = (p: P) => (
  <Svg {...p}>
    <path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z" />
    <path d="M12 8v5M12 16.5h.01" />
  </Svg>
);
export const IconPlanet = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="5.5" />
    <path d="M7.3 14.9C3.6 16.9 1.6 18.8 2.2 19.8c.9 1.6 6.6-.3 12.6-4.1s10.1-8.3 9.2-9.9c-.6-1-3.4-.6-7 .9" />
  </Svg>
);
export const IconCompass = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </Svg>
);
export const IconFlag = (p: P) => (
  <Svg {...p}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </Svg>
);
export const IconBox = (p: P) => (
  <Svg {...p}>
    <path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
    <path d="M3 8l9 5 9-5M12 13v8" />
  </Svg>
);
export const IconCopy = (p: P) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 012-2h9" />
  </Svg>
);
export const IconHome = (p: P) => (
  <Svg {...p}>
    <path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" />
  </Svg>
);
export const IconLines = (p: P) => (
  <Svg {...p}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </Svg>
);
export const IconStar = (p: P) => (
  <Svg {...p}>
    <path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" />
  </Svg>
);
/** Six dots: drag handle for reordering. */
export const IconGrip = (p: P) => (
  <Svg {...p}>
    <circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);
/** Three lines: a menu that opens. */
export const IconMenu = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
);
export const IconBars = (p: P) => (
  <Svg {...p}>
    <path d="M5 20V11M12 20V4M19 20v-6" />
  </Svg>
);
export const IconLock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </Svg>
);
export const IconLockOpen = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 017.7-1.5" />
  </Svg>
);
export const IconPause = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 9v6M14 9v6" />
  </Svg>
);
export const IconPencil = (p: P) => (
  <Svg {...p}>
    <path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </Svg>
);
/** A bookmark ribbon; `filled` = bookmarked. */
export const IconBookmark = ({ filled = false, ...p }: P & { filled?: boolean }) => (
  <Svg {...p}>
    <path d="M6 3.5h12v17l-6-4.2-6 4.2z" fill={filled ? "currentColor" : "none"} />
  </Svg>
);
export const IconUnlink = (p: P) => (
  <Svg {...p}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
    <path d="M3 3l18 18" />
  </Svg>
);
export const IconSettings = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
  </Svg>
);
// Video player (components/ui/VideoClip.tsx)
export const IconQuality = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
);
export const IconPauseFill = (p: P) => (
  <Svg {...p}>
    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconVolume = (p: P) => (
  <Svg {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11" />
  </Svg>
);
export const IconVolumeLow = (p: P) => (
  <Svg {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 010 6" />
  </Svg>
);
export const IconVolumeMute = (p: P) => (
  <Svg {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </Svg>
);
export const IconEye = (p: P) => (
  <Svg {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </Svg>
);
export const IconFullscreen = (p: P) => (
  <Svg {...p}>
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
  </Svg>
);
export const IconFullscreenExit = (p: P) => (
  <Svg {...p}>
    <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
  </Svg>
);
/** Back 10 seconds: a circular arrow turning left. */
export const IconBack10 = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 12a7.5 7.5 0 107.5-7.5H8.5M11 1.8L8.3 4.5 11 7.2" />
    <text x="12" y="15.6" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="currentColor" stroke="none">
      10
    </text>
  </Svg>
);
/** Forward 10 seconds: a circular arrow turning right. */
export const IconForward10 = (p: P) => (
  <Svg {...p}>
    <path d="M19.5 12A7.5 7.5 0 1112 4.5h3.5M13 1.8l2.7 2.7L13 7.2" />
    <text x="12" y="15.6" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="currentColor" stroke="none">
      10
    </text>
  </Svg>
);
/** Captions ("CC" in a box); `filled` = captions are on (a solid box, the letters cut out). */
export const IconCaptions = ({ filled = false, ...p }: P & { filled?: boolean }) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" fill={filled ? "currentColor" : "none"} />
    <path
      d="M10.5 10.2a2.2 2.2 0 100 3.6M17 10.2a2.2 2.2 0 100 3.6"
      stroke={filled ? "var(--color-black)" : "currentColor"}
    />
  </Svg>
);
/** Repeat / loop arrows; optional `mode` adds Spotify-style state: `off` = plain, `all` = active dot, `one` = `1` + dot. */
export const IconRepeat = ({ mode, ...p }: P & { mode?: "off" | "all" | "one" }) => (
  <Svg {...p}>
    <path d="M4 11V9a3 3 0 013-3h12M16 3l3 3-3 3M20 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3" />
    {mode === "one" && (
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fill="currentColor"
        stroke="none"
        fontFamily="system-ui, sans-serif"
      >
        1
      </text>
    )}
    {(mode === "all" || mode === "one") && <circle cx="12" cy="21.5" r="1.25" fill="currentColor" stroke="none" />}
  </Svg>
);
/** Shuffle arrows; optional `on` adds a Spotify-style active dot underneath. */
export const IconShuffle = ({ on, ...p }: P & { on?: boolean }) => (
  <Svg {...p}>
    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    {on && <circle cx="12" cy="21.5" r="1.25" fill="currentColor" stroke="none" />}
  </Svg>
);
export const IconExternal = (p: P) => (
  <Svg {...p}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4" />
  </Svg>
);
/** A window with a column on the right: the side panel. `open` fills the column. */
export const IconSidebar = ({ open = true, ...p }: P & { open?: boolean }) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
    <path d="M15 4.5v15" />
    {open && <path d="M15 4.5h3.5a2.5 2.5 0 012.5 2.5v10a2.5 2.5 0 01-2.5 2.5H15z" fill="currentColor" stroke="none" />}
  </Svg>
);
/** Skip to the next one: a play arrow against a bar. */
export const IconSkip = (p: P) => (
  <Svg {...p}>
    <path d="M6 5.5v13l9.5-6.5z" fill="currentColor" />
    <path d="M18.5 5.5v13" />
  </Svg>
);
/** IconSkip the other way: back to the previous one (the video player's previous part). */
export const IconSkipBack = (p: P) => (
  <Svg {...p}>
    <path d="M18 5.5v13L8.5 12z" fill="currentColor" />
    <path d="M5.5 5.5v13" />
  </Svg>
);
/** A tomato (the Pomodoro clock), in its own colours: red body, green leaves. */
export const IconTomato = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={p.className}>
    <path
      d="M12 6.2c-4.9 0-8.5 3.2-8.5 7.4 0 4.3 3.8 7.4 8.5 7.4s8.5-3.1 8.5-7.4c0-4.2-3.6-7.4-8.5-7.4z"
      fill="var(--color-red)"
    />
    <path
      d="M7.4 10.4c.5-1 1.4-1.8 2.5-2.2"
      fill="none"
      stroke="var(--color-white)"
      strokeOpacity=".45"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M12 7.4 9.2 5.6l2.2.1L12 3.5l.6 2.2 2.2-.1L12 7.4zM12 7.4 8.6 8.6M12 7.4l3.4 1.2"
      fill="var(--color-green)"
      stroke="var(--color-green)"
      strokeWidth="1.3"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <path
      d="M12 3.6c0-.9.4-1.6 1.2-2"
      fill="none"
      stroke="var(--color-green)"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);
export const IconPalette = (p: P) => (
  <Svg {...p}>
    <path d="M12 3a9 9 0 000 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 005-5c0-3.9-4-7.2-9-7.2z" />
    <circle cx="7.5" cy="11.5" r="1" />
    <circle cx="10" cy="7.5" r="1" />
    <circle cx="15" cy="7.5" r="1" />
  </Svg>
);
export const IconBook = (p: P) => (
  <Svg {...p}>
    <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 006.5 23H20v-5" />
  </Svg>
);
export const IconDatabase = (p: P) => (
  <Svg {...p}>
    <ellipse cx="12" cy="5" rx="8" ry="3" />
    <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
    <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
  </Svg>
);
export const IconHeadphones = (p: P) => (
  <Svg {...p}>
    <path d="M4 15v-3a8 8 0 0116 0v3" />
    <rect x="3" y="14" width="4.5" height="7" rx="1.8" />
    <rect x="16.5" y="14" width="4.5" height="7" rx="1.8" />
  </Svg>
);
export const IconMusic = (p: P) => (
  <Svg {...p}>
    <path d="M9 17.5V6l10-2v11.5" />
    <circle cx="6.5" cy="17.5" r="2.5" />
    <circle cx="16.5" cy="15.5" r="2.5" />
  </Svg>
);
export const IconLeaf = (p: P) => (
  <Svg {...p}>
    <path d="M6 18C2.5 10 9 4 20 4c.5 11-5.5 17.5-14 14z" />
    <path d="M4 20.5C7 15 10 12 14.5 9.5" />
  </Svg>
);
/** Sound as uneven bars around a middle line. */
export const IconSoundWave = (p: P) => (
  <Svg {...p}>
    <path d="M3 10.5v3M7.5 7v10M12 4v16M16.5 8v8M21 10.5v3" />
  </Svg>
);
export const IconKeyboard = (p: P) => (
  <Svg {...p}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6" />
  </Svg>
);
export const IconCrop = (p: P) => (
  <Svg {...p}>
    <path d="M6 2v14a2 2 0 002 2h14" />
    <path d="M18 22V8a2 2 0 00-2-2H2" />
  </Svg>
);
// Settings row icons matching the rooftop mockup (kit.js lineIcons)
export const IconFourStar = (p: P) => (
  <Svg {...p}>
    <path d="M12 3Q13 11 21 12Q13 13 12 21Q11 13 3 12Q11 11 12 3Z" />
  </Svg>
);
export const IconCat = (p: P) => (
  <Svg {...p}>
    <path d="M5 20V6l4 3h6l4-3v14ZM9 14h.1M15 14h.1M11 17h2" />
  </Svg>
);
export const IconBell = (p: P) => (
  <Svg {...p}>
    <path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4ZM10 21h4" />
  </Svg>
);
export const IconGauge = (p: P) => (
  <Svg {...p}>
    <path d="M4 18a9 9 0 1 1 16 0M12 15l4-6" />
  </Svg>
);
export const IconText = (p: P) => (
  <Svg {...p}>
    <path d="M5 6h14M12 6v13M9 19h6" />
  </Svg>
);
export const IconFolder = (p: P) => (
  <Svg {...p}>
    <path d="M3 6h7l2 3h9v11H3ZM3 9h9" />
  </Svg>
);
export const IconDisk = (p: P) => (
  <Svg {...p}>
    <path d="M4 4h13l3 3v13H4ZM8 4v5h7V4M8 20v-6h8v6" />
  </Svg>
);
export const IconSpeed = (p: P) => (
  <Svg {...p}>
    <path d="M4 18a9 9 0 1 1 16 0M12 15l4-6" />
  </Svg>
);
export const IconMedal = (p: P) => (
  <Svg {...p}>
    <path d="M12 9a6 6 0 1 0 0 12a6 6 0 0 0 0-12M8 9L5 3M16 9l3-6M12 13v4" />
  </Svg>
);
export const IconBack = (p: P) => (
  <Svg {...p}>
    <path d="M4 5v5h5M5 10a8 8 0 1 1-1 5" />
  </Svg>
);
export const IconGitHub = (p: P) => (
  <Svg {...p}>
    <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
  </Svg>
);
