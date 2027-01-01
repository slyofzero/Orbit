// Left over as undelivered post (components/planner/PendingList.tsx): how the past days share the pigeonholes. A hole is
// a day, then a week, then a month as the backlog grows, so the rack never holds more than HOLES_MAX. Pure.

import { MONTHS, addDays, formatShort, parseIso, type IsoDate } from "@/lib/dates";
import { weekStart, type PendingDay } from "@/lib/planner";

/** The rack never has more pigeonholes than this. */
export const HOLES_MAX = 12;
/** A full pigeonhole shows this many envelopes. */
const ENVELOPES = 8;

export interface PostHole {
  key: string; // "all", a date, the Monday of a week, "2026-11" or "earlier"
  name: string;
  days: PendingDay[];
  left: number; // tasks and questions in it
}
export interface PostRack {
  unit: "day" | "week" | "month";
  holes: PostHole[];
}

/** How much is still undone on these days. */
export const leftOn = (days: readonly PendingDay[]): number =>
  days.reduce((n, day) => n + day.tasks.length + day.questions.length, 0);

function weekName(monday: IsoDate, today: IsoDate): string {
  const sunday = addDays(monday, 6);
  const end = sunday < today ? sunday : addDays(today, -1);
  if (end <= monday) return formatShort(monday);
  const from = monday.slice(0, 7) === end.slice(0, 7) ? String(parseIso(monday).d) : formatShort(monday);
  return `${from} to ${formatShort(end)}`;
}

/** The rack for the days with something left on them (oldest first, as `planner.pending` gives them). The newest hole
 *  comes first; with a hole per day, "All days" leads. */
export function postRack(days: readonly PendingDay[], today: IsoDate): PostRack {
  const group = (keyOf: (date: IsoDate) => string, nameOf: (key: string) => string): PostHole[] => {
    const holes = new Map<string, PendingDay[]>();
    for (const day of [...days].reverse()) {
      const key = keyOf(day.on_date);
      holes.set(key, [...(holes.get(key) ?? []), day]);
    }
    return [...holes].map(([key, list]) => ({ key, name: nameOf(key), days: list, left: leftOn(list) }));
  };
  if (days.length < HOLES_MAX) {
    const holes = group((date) => date, formatShort);
    if (holes.length > 1) holes.unshift({ key: "all", name: "All days", days: [...days], left: leftOn(days) });
    return { unit: "day", holes };
  }
  const weeks = group(weekStart, (monday) => weekName(monday, today));
  if (weeks.length <= HOLES_MAX) return { unit: "week", holes: weeks };
  const months = group(
    (date) => date.slice(0, 7),
    (key) => MONTHS[Number(key.slice(5)) - 1],
  );
  if (months.length <= HOLES_MAX) return { unit: "month", holes: months };
  const earlier = months.slice(HOLES_MAX - 1).flatMap((hole) => hole.days);
  return {
    unit: "month",
    holes: [
      ...months.slice(0, HOLES_MAX - 1),
      { key: "earlier", name: "Earlier", days: earlier, left: leftOn(earlier) },
    ],
  };
}

/** How many envelopes stick out of a hole, against the fullest one on the rack. */
export const envelopesIn = (left: number, most: number): number =>
  left <= 0 ? 0 : Math.max(1, Math.round(ENVELOPES * Math.sqrt(left / Math.max(most, left))));
