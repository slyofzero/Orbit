// Tracks which wrong or skipped questions a learner has marked as reviewed for a given day.
// Stored only in localStorage per plan date (no database table or migration needed).

import { isIsoDate, type IsoDate } from "@/lib/dates";

export const REVIEWED_KEY = "orbit.review.marked";

/** Parses the stored JSON map of date -> question IDs, dropping anything malformed. */
export function parseReviewedMap(raw: string | null): Record<string, string[]> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [date, value] of Object.entries(parsed)) {
      if (!isIsoDate(date) || !Array.isArray(value)) continue;
      const ids = Array.from(new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0)));
      if (ids.length > 0) out[date] = ids;
    }
    return out;
  } catch {
    return {};
  }
}

/** Pure toggle: returns a new Set with `questionId` added if absent, or removed if present. */
export function toggleReviewedId(ids: ReadonlySet<string>, questionId: string): Set<string> {
  const next = new Set(ids);
  if (next.has(questionId)) next.delete(questionId);
  else next.add(questionId);
  return next;
}

export function readReviewedIds(date: IsoDate): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const map = parseReviewedMap(window.localStorage.getItem(REVIEWED_KEY));
    return new Set(map[date] ?? []);
  } catch {
    return new Set();
  }
}

export function saveReviewedIds(date: IsoDate, ids: ReadonlySet<string>): void {
  if (typeof window === "undefined") return;
  try {
    const map = parseReviewedMap(window.localStorage.getItem(REVIEWED_KEY));
    if (ids.size > 0) map[date] = Array.from(ids);
    else delete map[date];
    if (Object.keys(map).length > 0) window.localStorage.setItem(REVIEWED_KEY, JSON.stringify(map));
    else window.localStorage.removeItem(REVIEWED_KEY);
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function toggleReviewed(date: IsoDate, questionId: string): Set<string> {
  const next = toggleReviewedId(readReviewedIds(date), questionId);
  saveReviewedIds(date, next);
  return next;
}
