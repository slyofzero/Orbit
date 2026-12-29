/** Pure layout and drawing maths for Today's moons, lamps, lanterns, diyas and clock. */

export const LAMP_SWAY = [22, 46, 30, 54, 20, 42] as const;

/** Round to two decimals so server and browser produce the same SVG strings. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** SVG path for a lit moon disc filling from the right edge according to `fraction` (0..1). */
export function moonPhasePath(fraction: number, radius = 13): { kind: "empty" | "full" | "arc"; path: string } {
  const clamped = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  if (clamped <= 0) return { kind: "empty", path: "" };
  if (clamped >= 1) return { kind: "full", path: "" };
  const xRadius = round2(Math.abs(1 - 2 * clamped) * radius);
  const sweep = clamped < 0.5 ? 0 : 1;
  return {
    kind: "arc",
    path: `M0 ${-radius}A${radius} ${radius} 0 0 1 0 ${radius}A${xRadius} ${radius} 0 0 ${sweep} 0 ${-radius}Z`,
  };
}

/** Progress ring and little planet coordinates around the big Today moon. */
export function moonOrbitPoint(done: number, total: number, radius = 47, center = 50) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const safeDone = Number.isFinite(done) ? Math.max(0, done) : 0;
  const fraction = safeTotal > 0 ? Math.max(0, Math.min(1, safeDone / safeTotal)) : 0;
  const circumference = round2(2 * Math.PI * radius);
  const dash = round2(fraction * circumference);
  const angle = fraction * 2 * Math.PI - Math.PI / 2;
  const planetX = round2(center + radius * Math.cos(angle));
  const planetY = round2(center + radius * Math.sin(angle));
  return { fraction: round2(fraction), circumference, dash, planetX, planetY };
}

/** How many task lamps show at once for a given viewport width (two strings on desktop, one column on phones). */
export function lampCapacity(width: number): number {
  if (width < 900) return 6;
  if (width < 1150) return 8;
  return 10;
}

/** How many task lamps hang on each horizontal string. */
export function lampsPerRow(width: number): number {
  if (width < 900) return 1;
  if (width < 1150) return 4;
  return 5;
}

/** Starting index of the non-overlapping set containing `index`. */
export function lampSet(index: number, total: number, capacity: number): number {
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(capacity) || capacity <= 0) return 0;
  const safeCapacity = Math.max(1, Math.floor(capacity));
  const safeTotal = Math.floor(total);
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.min(safeTotal - 1, Math.floor(index))) : 0;
  return Math.floor(safeIndex / safeCapacity) * safeCapacity;
}

/** Every non-overlapping page slice `[start, end)` for `total` tasks with page size `capacity`. */
export function lampSetRanges(total: number, capacity: number): Array<{ start: number; end: number }> {
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(capacity) || capacity <= 0) return [];
  const safeTotal = Math.floor(total);
  const safeCapacity = Math.max(1, Math.floor(capacity));
  const ranges: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < safeTotal; start += safeCapacity) {
    ranges.push({ start, end: Math.min(safeTotal, start + safeCapacity) });
  }
  return ranges;
}

/** Sagging wire path (in 0..100 x 0..110 viewBox) and per-lamp drop offsets for one horizontal task string. */
export function lampWireRow(count: number, rowIndex: number): { wirePath: string; drops: number[] } {
  const safeCount = Math.max(0, Math.floor(count));
  const mid = rowIndex % 2 ? 57 : rowIndex ? 44 : 50;
  const yAt = (xPercent: number) => 46 - 78 * ((xPercent - mid) / 80) ** 2;
  const leftY = round2(yAt(-60));
  const rightY = round2(yAt(160));
  const controlY = round2(yAt(-60) + (110 * 2 * 78 * (60 + mid)) / 6400);
  const wirePath = `M-60 ${leftY}Q50 ${controlY} 160 ${rightY}`;
  const drops = Array.from({ length: safeCount }, (_, slot) => round2(yAt(((slot + 0.5) / safeCount) * 100)));
  return { wirePath, drops };
}

/** Vertical swaying wire segment for one task lamp on a phone. */
export function lampPhoneWire(itemIndex: number, hasNext: boolean): { x: number; wirePath: string } {
  const safeIndex = Math.max(0, Math.floor(itemIndex));
  const startX = LAMP_SWAY[safeIndex % LAMP_SWAY.length];
  const endX = hasNext ? LAMP_SWAY[(safeIndex + 1) % LAMP_SWAY.length] : startX;
  const leadIn = safeIndex === 0 ? `M${startX - 14} -40Q${startX - 12} -14 ${startX} 0` : "";
  const segment = hasNext ? `C${startX - 16} 36 ${endX - 16} 64 ${endX} 100` : "";
  return { x: startX, wirePath: `${leadIn}M${startX} 0${segment}` };
}

/** Wire path and per-week drop offsets for the row of small plan-week lamps. */
export function weekWirePoints(
  weekCount: number,
  unitWidth = 100,
): { width: number; wirePath: string; drops: number[] } {
  const safeCount = Math.max(0, Math.floor(weekCount));
  if (safeCount === 0) return { width: 0, wirePath: "", drops: [] };
  const half = Math.ceil(safeCount / 2);
  const secondHalf = safeCount - half;
  const width = safeCount * unitWidth;

  const firstSegments = [-4, -3, -2, -1, 0].map(
    (step) => `Q${round2((step + 0.5) * half * unitWidth)} 58 ${round2((step + 1) * half * unitWidth)} 6`,
  );
  const secondSegments =
    secondHalf > 0
      ? [0, 1, 2, 3, 4].map(
          (step) =>
            `Q${round2((half + (step + 0.5) * secondHalf) * unitWidth)} 58 ${round2((half + (step + 1) * secondHalf) * unitWidth)} 6`,
        )
      : [];

  const wirePath = `M${round2(-4 * half * unitWidth)} 6${firstSegments.join("")}${secondSegments.join("")}`;
  const drops = Array.from({ length: safeCount }, (_, index) => {
    const fraction = index < half ? (index + 0.5) / half : (index - half + 0.5) / Math.max(1, secondHalf);
    return round2(6 + 4 * fraction * (1 - fraction) * 26);
  });
  return { width, wirePath, drops };
}

/** Clock hand angles and remaining-time wedge sweep (0..360 degrees) for `DayClockFace`. */
export function dayClockGeometry(minutesNow: number, minutesLeft: number) {
  const safeNow = Number.isFinite(minutesNow) ? minutesNow : 0;
  const safeLeft = Number.isFinite(minutesLeft) ? Math.max(0, minutesLeft) : 0;
  const hourAngle = round2(((((safeNow % 720) + 720) % 720) / 720) * 360);
  const minuteAngle = round2((((safeNow % 60) + 60) % 60) * 6);
  const arcSweep = round2(Math.min(360, safeLeft / 2));
  return { hourAngle, minuteAngle, arcSweep };
}

/** Compact duration label like "45 min", "2 hr", or "2 hr 15 min". */
export function formatMinutesShort(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} hr`;
  return `${hours} hr ${mins} min`;
}
