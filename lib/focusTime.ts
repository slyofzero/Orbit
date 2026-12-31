// Daily focus timer totals kept in the `settings` table under `focus_time` (a JSON map of IST day → milliseconds).
// Stored in `settings` so no schema migration is needed and Export / Import progress carries it automatically.
// Pure helpers only: reading, checking, adding and merging with daily `question_answers` activity.

import { isIsoDate, type IsoDate } from "@/lib/dates";
import type { DayActivity } from "@/lib/stats";

/** Keep at most five years of daily focus totals so the setting stays compact. */
export const FOCUS_TIME_KEEP_DAYS = 5 * 366;
const MAX_DAY_MS = 24 * 60 * 60_000;

export type FocusTimeMap = Record<IsoDate, number>;

/** `"2026-12-29": 600000` anywhere in a text */
const DAY_ENTRY = /"(\d{4}-\d{2}-\d{2})"\s*:\s*(\d+(?:\.\d+)?)(?=\s*[,}]|\s*$)/g;

/** Parses the stored `focus_time` setting. One bad entry never costs the others: a bad day is left out, too long a day
 *  counts as 24 h, and from a broken text every day that can still be read is kept. Null = nothing of ours in it. */
export function parseFocusTime(raw: string): FocusTimeMap | null {
  let entries: [string, unknown][];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    entries = Object.entries(parsed);
  } catch {
    entries = [...raw.matchAll(DAY_ENTRY)].map((m) => [m[1], Number(m[2])]);
    if (!entries.length) return null;
  }
  const out: FocusTimeMap = {};
  for (const [day, v] of entries) {
    if (!isIsoDate(day) || typeof v !== "number" || !Number.isFinite(v)) continue;
    const ms = Math.min(MAX_DAY_MS, Math.round(v));
    if (ms > 0) out[day] = ms;
  }
  return out;
}

/** Reads the stored `focus_time` setting, falling back to an empty map for blank or unreadable text. */
export function readFocusTime(raw: string): FocusTimeMap {
  return parseFocusTime(raw) ?? {};
}

/** Serializes a focus time map, keeping the newest `FOCUS_TIME_KEEP_DAYS` days. Empty map → "". */
export function writeFocusTime(map: FocusTimeMap): string {
  const keys = Object.keys(map)
    .filter((k) => isIsoDate(k) && map[k] > 0)
    .sort()
    .slice(-FOCUS_TIME_KEEP_DAYS);
  if (keys.length === 0) return "";
  const out: FocusTimeMap = {};
  for (const k of keys) out[k] = Math.min(MAX_DAY_MS, Math.round(map[k]));
  return JSON.stringify(out);
}

/** Adds `ms` of focus timer time to `day` (clamped to 24 h per day) and returns the updated setting value. */
export function addFocusTime(raw: string, day: IsoDate, ms: number): string {
  if (!isIsoDate(day) || !Number.isFinite(ms) || ms <= 0) return raw;
  const map = readFocusTime(raw);
  map[day] = Math.min(MAX_DAY_MS, (map[day] ?? 0) + Math.round(ms));
  return writeFocusTime(map);
}

/** Adds recorded focus timer milliseconds to each day's `time_ms` (alongside practice UI question time). */
export function mergeDayFocus(days: readonly DayActivity[], focusMap: FocusTimeMap): DayActivity[] {
  return days.map((d) => {
    const extra = focusMap[d.day] ?? 0;
    return extra > 0 ? { ...d, time_ms: d.time_ms + extra } : d;
  });
}
