// Shared drawn kite graphic used by mock sheets, history chart, attempt stubs, and attempt review.

export const KITE_INKS: readonly (readonly [string, string])[] = [
  ["#d4593a", "#f6b64b"],
  ["#3f7f9e", "#fff0d0"],
  ["#77496c", "#f3b26b"],
  ["#3b6a54", "#ffd98a"],
  ["#574a88", "#f0a37c"],
];

export const KITE_SKIES: readonly (readonly [string, string, string, string])[] = [
  ["#f3b26b", "#f8c98a", "#a4604f", "#6f3f48"],
  ["#7fb8c4", "#d9e6c8", "#5d8d80", "#3d6467"],
  ["#6d5a94", "#e2a08c", "#5b4270", "#3c2c52"],
  ["#8fc3b0", "#f6e2b0", "#6f9a72", "#41654f"],
  ["#33457c", "#b77f94", "#4b3f6c", "#2f2a50"],
];

export function kiteInk(paletteIndex: number): readonly [string, string] {
  return KITE_INKS[((paletteIndex % KITE_INKS.length) + KITE_INKS.length) % KITE_INKS.length];
}

export function kiteSky(paletteIndex: number): readonly [string, string, string, string] {
  return KITE_SKIES[((paletteIndex % KITE_SKIES.length) + KITE_SKIES.length) % KITE_SKIES.length];
}

export function kiteHash(text: string): number {
  let sum = 0;
  for (let i = 0; i < text.length; i++) {
    sum = (sum + text.charCodeAt(i) * (i + 1)) % 1000;
  }
  return sum % KITE_INKS.length;
}

/** Inner kite SVG shapes centered at (0, 0) for viewBox="-54 -56 108 134". */
export function KitePaths({
  paletteIndex = 0,
  label,
  cut = false,
}: {
  paletteIndex?: number;
  label?: string | number | null;
  cut?: boolean;
}) {
  const [main, top] = cut ? (["#8b8290", "#c9bfc4"] as const) : kiteInk(paletteIndex);
  const showLabel = label !== undefined && label !== null && label !== "";
  return (
    <>
      <path d="M0-52L48 0L0 52L-48 0Z" fill={main} />
      <path d="M0-52L48 0H-48Z" fill={top} />
      <path d="M0-52V52M-48 0Q0-34 48 0" fill="none" stroke="#3a261f" strokeOpacity={0.45} strokeWidth={2} />
      <path d="M0 50L-15 74L0 66L15 74Z" fill={top} />
      {cut && <path d="M8-52L-4-26L10-8L-2 14" fill="none" stroke="#3a261f" strokeWidth={3} />}
      {showLabel && (
        <>
          <circle r={27} fill="#fff8ea" />
          <text y={9} textAnchor="middle" fill="#3a261f" className="font-display text-[24px] font-semibold">
            {label}
          </text>
        </>
      )}
    </>
  );
}

/** Standalone kite SVG with optional score label, tear for unscored attempts, and tail string. */
export function KiteSvg({
  paletteIndex = 0,
  label,
  cut = false,
  tail = false,
  rotate = 0,
  className,
}: {
  paletteIndex?: number;
  label?: string | number | null;
  cut?: boolean;
  tail?: boolean;
  rotate?: number;
  className?: string;
}) {
  return (
    <svg viewBox={tail ? "-60 -60 120 180" : "-54 -56 108 134"} className={className} aria-hidden="true">
      {tail && <path d="M0 0Q26 70 60 150" fill="none" className="stroke-on-sky-2" strokeWidth={1.6} />}
      <g transform={rotate ? `rotate(${rotate})` : undefined}>
        <KitePaths paletteIndex={paletteIndex} label={label} cut={cut} />
      </g>
    </svg>
  );
}
