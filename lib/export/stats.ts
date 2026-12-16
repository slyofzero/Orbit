// stats.json in the export zip (lib/export/zip.ts), when "Stats file" is on (lib/export/options.ts): what the Stats
// page shows (query `stats.summary`, rules in lib/stats.ts and docs/STATS.md), written out to read: totals, the last
// 14 days, every subject and topic, and the strongest / weakest topics. Times in minutes, shares in %. For reading
// only (an AI chat or a person): nothing imports it; progress.json holds every answer it is worked out from.

import type { IsoDate } from "@/lib/dates";
import { MASTERED_STREAK, type StatsGroup, type StatsSummary, type StatsTopic } from "@/lib/stats";

export const STATS_FILE = "stats.json";
export const STATS_FORMAT = "orbit-stats";
export const STATS_VERSION = 1;

/** a / b as a whole %, or null when b is 0. */
const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : null);
/** ms → minutes, one decimal. */
const min = (ms: number) => Math.round(ms / 6000) / 10;

/** A subject or topic, to read. */
function group(g: StatsGroup) {
  const answered = g.correct + g.incorrect;
  return {
    id: g.id,
    name: g.name,
    questions: g.total,
    tried: g.tried,
    right_now: g.q_right,
    wrong_now: g.q_wrong,
    only_skipped: g.q_skipped,
    never_shown: Math.max(0, g.total - g.q_right - g.q_wrong - g.q_skipped),
    answers: answered,
    correct: g.correct,
    incorrect: g.incorrect,
    skipped: g.skipped,
    accuracy_pct: pct(g.correct, answered),
    strength_pct: g.strength === null ? null : Math.round(100 * g.strength),
    minutes: min(g.time_ms),
    avg_min_per_answer: answered ? min(g.answered_ms / answered) : null,
    last_at: g.last_at,
  };
}
const topic = (t: StatsTopic) => ({ ...group(t), subject: t.subject_name });

/** The summary → stats.json's object. Null when nothing was ever answered (the file is then left out). */
export function statsToFile(s: StatsSummary, today: IsoDate, now: number) {
  const t = s.totals;
  if (t.shown === 0) return null;
  const answered = t.correct + t.incorrect;
  return {
    format: STATS_FORMAT,
    version: STATS_VERSION,
    exported_at: now,
    as_of: today,
    about: `Study statistics from Orbit, as its Stats page shows them. \`answers\` counts right + wrong (skips apart); \`accuracy_pct\` = correct / answers; \`strength_pct\` is accuracy weighted towards recent and harder answers, pulled towards the overall level when there are few; \`right_now\` / \`wrong_now\` count questions by their latest answer; \`mastered\` = right ${MASTERED_STREAK} times in a row. Minutes include time on skipped questions. Times in \`last_at\` are Unix milliseconds.`,
    totals: {
      questions: t.total,
      tried: t.tried,
      mastered: t.mastered,
      mistakes: t.mistakes,
      answers: answered,
      correct: t.correct,
      incorrect: t.incorrect,
      skipped: t.skipped,
      in_mocks: t.mock_answers,
      accuracy_pct: pct(t.correct, answered),
      strength_pct: s.overall === null ? null : Math.round(100 * s.overall),
      minutes: min(t.time_ms),
      avg_min_per_answer: answered ? min(t.answered_ms / answered) : null,
      last_at: t.last_at,
    },
    last_14_days: s.days.map((d) => ({
      date: d.day,
      answers: d.answered,
      correct: d.correct,
      accuracy_pct: pct(d.correct, d.answered),
      minutes: min(d.time_ms),
    })),
    strongest_topics: s.strongest.map((x) => x.name),
    weakest_topics: s.weakest.map((x) => x.name),
    subjects: s.subjects.map(group),
    topics: s.topics.map(topic),
  };
}
