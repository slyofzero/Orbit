// The Courses app's rules, as pure functions: ids, codes, links, limits, marking, due dates and the words for where an
// assignment stands. Tests: scripts/checks/courses.ts.

import { addDays, daysBetween, formatDate, todayIST, weekday, type IsoDate } from "@/lib/dates";
import { gradeMcq, gradeMsq, gradeNat, gradeStr, marksFor, type Verdict } from "@/lib/grade";
import { safeHref } from "@/lib/markdown";
import type {
  CourseAnswer,
  CourseItemRow,
  CourseMarkRow,
  CourseQuestionRow,
  CourseSubmissionRow,
  NoteLabel,
} from "@/types/platform/courses";

/** Lengths and sizes everything is checked against: forms, files and online data alike. */
export const COURSE_LIMITS = {
  name: 120,
  about: 2000,
  person: 60,
  title: 200,
  topic: 100,
  note: 20_000,
  post: 10_000,
  comment: 5_000,
  quote: 4_000,
  url: 2_000,
  code: 100_000, // a typed answer
  items: 500,
  questions: 200, // in one assignment
  attachments: 10,
  posts: 5_000,
  students: 1_000,
} as const;
/** The biggest PDF a course takes. Lecture notes and papers are far below it; it keeps backups and free online
 *  space from filling up with scans. */
export const MAX_PDF_BYTES = 15 * 1024 * 1024;

/** A new random id: "ci_" and 16 hex characters. */
export function newId(prefix: string): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return `${prefix}_${[...b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
export const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(v);

/** Letters that can't be mistaken for one another on a blackboard (no I, L or O). */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
export function newCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(5));
  return [...b].map((x) => CODE_LETTERS[x % CODE_LETTERS.length]).join("");
}
export const isCode = (s: string) => /^[A-Z]{5}$/.test(s);
/** A code as typed, or an invite link with one in it (`…?course=ABCDE`); null = neither. */
export function readCode(typed: string): string | null {
  const s = typed.trim();
  const m = /[?&](?:course|code)=([a-z]{5})(?![a-z])/i.exec(s) ?? /^([a-z]{5})$/i.exec(s.replace(/[\s-]/g, ""));
  return m ? m[1].toUpperCase() : null;
}
export const inviteLink = (origin: string, code: string) => `${origin}/?course=${code}`;

/** A web address people may be sent to: http or https with a real host. Adds https:// when it was left out. */
export function webUrl(typed: string): string | null {
  const s = typed.trim();
  if (!s || s.length > COURSE_LIMITS.url || /\s/.test(s)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || u.username || u.password) return null;
    return safeHref(u.href);
  } catch {
    return null;
  }
}
export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** "2:10", "1:02:10" or "130" → seconds. "" → null; anything else → undefined. */
export function readTime(typed: string): number | null | undefined {
  const s = typed.trim();
  if (!s) return null;
  if (!/^\d{1,5}$|^\d{1,3}(:[0-5]\d){1,2}$/.test(s)) return undefined;
  return s.split(":").reduce((a, b) => a * 60 + Number(b), 0);
}

export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
export const isPdf = (bytes: Uint8Array): boolean => {
  // the mark may come after a few stray bytes
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  return head.includes("%PDF-");
};

export const KIND_LABEL = {
  pdf: "PDF",
  video: "Video",
  link: "Article",
  page: "Page",
  assignment: "Assignment",
} as const;
export const NOTE_LABELS: { value: NoteLabel; name: string }[] = [
  { value: "key", name: "Key point" },
  { value: "method", name: "Method" },
  { value: "result", name: "Result" },
  { value: "question", name: "Question" },
];
export const labelName = (l: NoteLabel) => NOTE_LABELS.find((x) => x.value === l)!.name;

// ---------------------------------------------------------------------------------------------------------- marking

export const answered = (a: CourseAnswer | undefined): boolean =>
  !!a && ((a.choice?.length ?? 0) > 0 || (a.typed ?? "").trim() !== "");

/** What a question earns by itself. `marks` null = a person has to mark it (code), or the right answer isn't here. */
export function autoMark(
  q: CourseQuestionRow,
  a: CourseAnswer | undefined,
  key = q.answer,
): { verdict: Verdict; marks: number | null } {
  if (!answered(a)) return { verdict: null, marks: 0 };
  if (!key || q.type === "code") return { verdict: null, marks: null };
  let verdict: Verdict;
  if (q.type === "mcq") verdict = gradeMcq(key.correct as number, a!.choice?.[0] ?? null);
  else if (q.type === "msq") verdict = gradeMsq(key.correct as number[], a!.choice ?? []);
  else if (q.type === "nat") verdict = gradeNat(key.value!, key.tolerance ?? 0, a!.typed ?? "");
  else verdict = gradeStr(q.body.match ?? "exact", !!q.body.case_sensitive, key.accepted ?? [], a!.typed ?? "");
  return { verdict, marks: marksFor(verdict, q.marks, q.negative_marks) };
}

export interface QuestionScore {
  marks: number | null; // null = still to be marked
  verdict: Verdict;
  byHand: boolean;
  feedback: string | null;
}
export interface Score {
  total: number;
  max: number;
  waiting: number; // questions still to be marked
  by: Record<string, QuestionScore>;
}
/** A piece of work's marks: the ones set by hand, else the automatic ones. */
export function scoreOf(
  questions: readonly CourseQuestionRow[],
  answers: Record<string, CourseAnswer>,
  mark: Pick<CourseMarkRow, "marks" | "keys"> | null | undefined,
): Score {
  const out: Score = { total: 0, max: 0, waiting: 0, by: {} };
  for (const q of questions) {
    const auto = autoMark(q, answers[q.id], q.answer ?? mark?.keys?.[q.id] ?? null);
    const hand = mark?.marks[q.id];
    const byHand = hand?.marks != null;
    const marks = byHand ? hand.marks! : auto.marks;
    out.by[q.id] = { marks, verdict: auto.verdict, byHand, feedback: hand?.feedback ?? null };
    out.max += q.marks;
    if (marks === null) out.waiting++;
    else out.total += marks;
  }
  out.total = +out.total.toFixed(2);
  out.max = +out.max.toFixed(2);
  return out;
}
export const fmtScore = (n: number) => (Number.isInteger(n) ? String(n) : String(+n.toFixed(2)));

// ------------------------------------------------------------------------------------------------- dates and standing

/** Work counts as on time until the end of its due day (IST). */
export const isLate = (due: IsoDate | null, submittedAt: number | null): boolean =>
  !!due && submittedAt !== null && todayIST(submittedAt) > due;

/** "Due today", "Due tomorrow", "Due in 3 days", "Was due Mon, 21 Dec 2026". */
export function dueText(due: IsoDate | null, today: IsoDate): string {
  if (!due) return "No due date";
  const n = daysBetween(today, due);
  if (n < 0) return `Was due ${formatDate(due)}`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return n < 7 ? `Due in ${n} days` : `Due ${formatDate(due)}`;
}

export type Tone = "neutral" | "accent" | "green" | "red" | "amber" | "blue";
export interface Standing {
  text: string;
  tone: Tone;
}
/** Where a student stands with an assignment. Honest about delivery: "Handed in" only when it is known to have
 *  arrived. */
export function standing(p: {
  item: Pick<CourseItemRow, "on_date" | "results">;
  questions: number;
  submission: Pick<CourseSubmissionRow, "submitted_at" | "sent_at"> | null;
  returned: boolean;
  ticked: boolean;
  online: boolean; // an online course: sent means it arrived. Else it only means "in the file you saved"
  today: IsoDate;
}): Standing {
  const past = !!p.item.on_date && p.item.on_date < p.today;
  if (p.returned) return { text: "Marked", tone: "green" };
  if (p.submission?.submitted_at)
    return p.submission.sent_at
      ? p.online
        ? { text: "Handed in", tone: "accent" }
        : { text: "In your hand-in file", tone: "blue" }
      : { text: "Finished, not sent yet", tone: "amber" };
  if (p.ticked) return { text: "Finished", tone: "accent" };
  if (p.submission) return past ? { text: "Late, in progress", tone: "red" } : { text: "In progress", tone: "blue" };
  return past ? { text: "Past its date", tone: "red" } : { text: "Not started", tone: "neutral" };
}

/** Items in the order they are read: by topic (in the order the topics first appear), then their own order. */
export function groupByTopic<T extends { topic: string; position: number }>(items: readonly T[]) {
  const groups: { topic: string; items: T[] }[] = [];
  for (const it of [...items].sort((a, b) => a.position - b.position)) {
    const g = groups.find((x) => x.topic === it.topic);
    if (g) g.items.push(it);
    else groups.push({ topic: it.topic, items: [it] });
  }
  return groups;
}

export const mondayOf = (d: IsoDate): IsoDate => addDays(d, -weekday(d));

export interface Dated {
  on_date: IsoDate | null;
}
/** The dated thing to jump to from a day with nothing: the next one, else the last one before. */
export function nearest<T extends Dated>(items: readonly T[], day: IsoDate): T | null {
  const dated = items.filter((i) => i.on_date).sort((a, b) => (a.on_date! < b.on_date! ? -1 : 1));
  return dated.find((i) => i.on_date! > day) ?? dated.filter((i) => i.on_date! < day).pop() ?? null;
}

/** The weeks that have something in them, named after it: "21 Dec to 27 Dec: Attention, A tour of heads". Monday first. */
export function weeksOf(items: readonly (Dated & { name: string })[]) {
  const weeks = new Map<IsoDate, { first: IsoDate; names: string[] }>();
  for (const i of items.filter((x) => x.on_date).sort((a, b) => (a.on_date! < b.on_date! ? -1 : 1))) {
    const monday = mondayOf(i.on_date!);
    const w = weeks.get(monday) ?? { first: i.on_date!, names: [] };
    w.names.push(i.name);
    weeks.set(monday, w);
  }
  return [...weeks].map(([monday, w]) => ({ monday, sunday: addDays(monday, 6), ...w }));
}

/** "Week 3" → "Week 4"; anything else stays, for the next item of the same topic. */
export const nextTopic = (t: string) =>
  t.replace(/^(week|day|unit|part|module)\s+(\d+)$/i, (_, w, n) => `${w} ${+n + 1}`);
