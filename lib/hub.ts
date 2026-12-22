// Orbit Hub: the ready-made plans and question banks that ship with the app (static files in public/hub/, no server).
//   public/hub/plans/*.json      plan files ("orbit-plan", lib/planFile.ts)
//   public/hub/questions/*.json  question files ("orbit-questions", lib/questionFile.ts)
//   public/hub/index.json        the list the Hub page shows, written by `bun run hub` (scripts/hub.ts)
// To publish something: put its file in one of the two folders and run `bun run hub`. Counts, size and hash come from
// the file; the description, `tags`, `group`, `origin` and `dates` can be edited in index.json and are kept on the
// next run, unless the file has its own `"hub": { … }` with them (GATE/tools/hub_export.py writes one).
// Every piece is its own file (a plan, one mock test, one bank) with where it came from (`origin`). A plan may link
// questions of the other hub files by their id: its entry's `uses` lists those files, so the page can offer them with it.
// The page (components/hub/HubPage.tsx) fetches a file when it is clicked and imports it with the same checked
// mutations as an upload (plan.import, pack.import). Tests: scripts/checks/hub.ts.

import { addDays, daysBetween, formatDate, isIsoDate, type IsoDate } from "@/lib/dates";
import type { HubShelf } from "@/lib/hubShelves";
import { parsePlanFile, planSummary } from "@/lib/planFile";
import { parseQuestionFile, questionSummary } from "@/lib/questionFile";

export const HUB_FORMAT = "orbit-hub";
export const HUB_VERSION = 1;
export const HUB_INDEX = "/hub/index.json";
export const HUB_KINDS = ["plan", "questions"] as const;
export type HubKind = (typeof HUB_KINDS)[number];
export const HUB_FOLDER: Record<HubKind, string> = { plan: "plans", questions: "questions" };

interface EntryBase {
  file: string; // inside public/hub/, e.g. "plans/maths-8-weeks.json"
  name: string;
  description: string;
  tags: string[]; // what the page filters by: the exam it is for first ("GATE"), then the kind ("Previous papers")
  group: string | null; // who it is from, in a word or two (on the card, and a filter)
  origin: string | null; // where it came from, in a sentence (in its details)
  added: IsoDate;
  bytes: number;
  hash: string; // SHA-256 of the file's text (hubText), the same one a pack stores as packs.file_hash
}
export interface HubPlan extends EntryBase {
  kind: "plan";
  /** "any": the plan can start on any day, all its dates move together. "fixed": its dates are real (an exam date). */
  dates: "any" | "fixed";
  starts_on: IsoDate;
  ends_on: IsoDate;
  days: number; // planned days
  span: number; // days from the first to the last
  tasks: number;
  questions: number; // different questions linked to its days
  uses: HubUse[]; // the hub files those questions are in, and the mock tests its tasks name
}
/** A hub file a plan uses; `questions` = how many of its questions the plan links (0: a mock its tasks name). */
export interface HubUse {
  file: string;
  questions: number;
}
export interface HubQuestions extends EntryBase {
  kind: "questions";
  shelf: "bank" | "mock"; // mock = one mock test and only its questions
  probe: string[]; // a few of its question ids: all of them here = the bank is already in this Orbit
  practice: number;
  programming: number;
  mockQuestions: number;
  mocks: number;
  topics: number;
  subjects: string[];
}
export type HubEntry = HubPlan | HubQuestions;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** An id Orbit itself gave a question: unique everywhere, so a hub file's copy can be found again by it. */
export const isOrbitId = (id: string | null): id is string => id !== null && /^q_[0-9a-f]{12}$/.test(id);
const PROBES = 8;
const FILE = /^(plans|questions)\/[a-z0-9][a-z0-9._-]*\.json$/;

/** A hub file's text as it is hashed and imported. Git on Windows may write other line endings than the host serves. */
export const hubText = (raw: string): string => raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

/** Reads index.json. An entry this Orbit can't read is left out, so one bad entry never empties the page.
 *  null = not a hub index at all. */
export function parseHubIndex(data: unknown): HubEntry[] | null {
  if (!isObj(data) || data.format !== HUB_FORMAT || data.version !== HUB_VERSION || !Array.isArray(data.entries))
    return null;
  const num = (v: unknown) => typeof v === "number" && isFinite(v) && v >= 0;
  const date = (v: unknown) => typeof v === "string" && isIsoDate(v);
  const words = (v: unknown) => v === null || typeof v === "string";
  const texts = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === "string");
  return data.entries.filter((e): e is HubEntry => {
    if (!isObj(e) || typeof e.file !== "string" || !FILE.test(e.file)) return false;
    if (typeof e.name !== "string" || !e.name || typeof e.description !== "string") return false;
    if (!texts(e.tags) || !words(e.group) || !words(e.origin)) return false;
    if (!date(e.added) || !num(e.bytes) || typeof e.hash !== "string" || !/^[0-9a-f]{64}$/.test(e.hash)) return false;
    if (e.kind === "plan")
      return (
        e.file.startsWith("plans/") &&
        (e.dates === "any" || e.dates === "fixed") &&
        date(e.starts_on) &&
        date(e.ends_on) &&
        [e.days, e.span, e.tasks, e.questions].every(num) &&
        Array.isArray(e.uses) &&
        e.uses.every((u) => isObj(u) && typeof u.file === "string" && num(u.questions))
      );
    return (
      e.kind === "questions" &&
      e.file.startsWith("questions/") &&
      [e.practice, e.programming, e.mockQuestions, e.mocks, e.topics].every(num) &&
      (e.shelf === "bank" || e.shelf === "mock") &&
      texts(e.probe) &&
      texts(e.subjects)
    );
  });
}

/** The questions the other hub files hold, for a plan's links: question id → the file it is in, and mock name → file. */
export interface HubContents {
  questions: Map<string, string>;
  mocks: Map<string, string>;
}

/** One index entry from a file in public/hub/ (`bun run hub`). `old` = its entry so far: hand-written words are kept.
 *  `has` = what the question files hold (a plan may only link those). Refuses a file a new user couldn't import whole. */
export function hubEntry(
  kind: HubKind,
  file: string,
  text: string,
  hash: string,
  today: IsoDate,
  old?: HubEntry,
  has?: HubContents,
): { entry: HubEntry | null; errors: string[]; warnings: string[] } {
  if (!FILE.test(file))
    return { entry: null, errors: ["Name the file with small letters, digits and dashes only."], warnings: [] };
  const own = hubWords(text); // the file's own words win over the ones in index.json
  const base = {
    file,
    tags: own.tags ?? old?.tags ?? [],
    group: own.group ?? old?.group ?? null,
    origin: own.origin ?? old?.origin ?? null,
    added: old?.added ?? today,
    bytes: new TextEncoder().encode(text).length,
    hash,
  };
  if (kind === "plan") {
    const { plan, errors, warnings } = parsePlanFile(text);
    if (!plan) return { entry: null, errors, warnings };
    const s = planSummary(plan);
    const links = new Set(plan.days.flatMap((d) => d.questions));
    const lost = [...links].filter((id) => !isOrbitId(id) || !has?.questions.has(id));
    if (lost.length)
      return {
        entry: null,
        errors: [
          `It links ${lost.length} questions that are in no hub question file (e.g. "${lost[0]}"), so nobody else could get them. Add their file, or take them out of the days.`,
        ],
        warnings,
      };
    const uses = new Map<string, number>();
    for (const id of links) uses.set(has!.questions.get(id)!, (uses.get(has!.questions.get(id)!) ?? 0) + 1);
    const tasks = plan.days.flatMap((d) => d.tasks).join("\n");
    for (const [name, f] of has?.mocks ?? []) if (tasks.includes(name) && !uses.has(f)) uses.set(f, 0);
    return {
      entry: {
        kind,
        name: plan.name,
        description: own.description ?? (old?.description || plan.description || ""),
        ...base,
        dates: own.dates ?? (old?.kind === "plan" ? old.dates : "fixed"),
        starts_on: plan.starts_on,
        ends_on: plan.ends_on,
        days: s.days,
        span: s.span,
        tasks: s.tasks,
        questions: links.size,
        uses: [...uses].map(([file, questions]) => ({ file, questions })).sort((a, b) => b.questions - a.questions),
      },
      errors: [],
      warnings,
    };
  }
  const { file: pack, errors, warnings } = parseQuestionFile(text);
  if (!pack) return { entry: null, errors, warnings };
  if (pack.bankRefs.length)
    return {
      entry: null,
      errors: [
        `Its mocks use ${pack.bankRefs.length} questions that are not in the file. Export them with their questions.`,
      ],
      warnings,
    };
  const s = questionSummary(pack);
  const inMocks = new Set(pack.mocks.flatMap((m) => m.sections.flatMap((x) => x.questions)));
  const ids = pack.questions.map((q) => q.ref).filter(isOrbitId);
  const subjects = new Map(pack.questions.map((q) => [q.subject.toLowerCase(), q.subject]));
  return {
    entry: {
      kind,
      name: pack.name,
      description: own.description ?? old?.description ?? "",
      ...base,
      shelf: pack.mocks.length === 1 && pack.questions.every((q) => q.ref && inMocks.has(q.ref)) ? "mock" : "bank",
      // spread over the file, and only when every question has an Orbit id
      probe:
        ids.length === pack.questions.length
          ? ids.filter((_, i) => i % Math.ceil(ids.length / PROBES) === 0).slice(0, PROBES)
          : [],
      practice: s.practice,
      programming: s.programming,
      mockQuestions: s.mockQuestions,
      mocks: s.mocks,
      topics: s.topics,
      subjects: [...subjects.values()],
    },
    errors: [],
    warnings,
  };
}

/** The words a hub file carries about itself: `"hub": { "group", "origin", "tags": […], "description", "dates" }`. */
function hubWords(text: string) {
  const data: unknown = JSON.parse(text);
  const h = isObj(data) && isObj(data.hub) ? data.hub : {};
  const word = (k: string) => (typeof h[k] === "string" ? (h[k] as string).trim() : undefined);
  const dates = word("dates");
  return {
    tags: Array.isArray(h.tags) ? h.tags.filter((t): t is string => typeof t === "string") : undefined,
    group: word("group"),
    origin: word("origin"),
    description: word("description"),
    dates: dates === "any" || dates === "fixed" ? (dates as "any" | "fixed") : undefined,
  };
}

// ---- finding things on the page ----

export const hubShelf = (e: HubEntry): HubShelf => (e.kind === "plan" ? "plan" : e.shelf);

/** The subjects of an entry; a plan has those of the files it uses. */
export function hubSubjects(e: HubEntry, all: HubEntry[]): string[] {
  if (e.kind === "questions") return e.subjects;
  const files = new Set(e.uses.map((u) => u.file));
  return [...new Set(all.flatMap((x) => (x.kind === "questions" && files.has(x.file) ? x.subjects : [])))];
}

export type HubFacet = { value: string; label: string; count: number };
/** The values an entry answers to in the filter: "tag:GATE", "subject:Linear Algebra", "from:NPTEL". */
const facetsOf = (e: HubEntry, all: HubEntry[]) => ({
  tag: e.tags,
  subject: hubSubjects(e, all),
  from: e.group ? [e.group] : [],
});

/** Every choice of the filter with how many entries it has: tags in the order they first appear, subjects and sources
 *  by size. With `shelf`, only what that shelf holds. */
export function hubFacets(
  all: HubEntry[],
  shelf: HubShelf | null = null,
): Record<"tag" | "subject" | "from", HubFacet[]> {
  const out = { tag: new Map<string, number>(), subject: new Map<string, number>(), from: new Map<string, number>() };
  for (const e of all) {
    if (shelf && hubShelf(e) !== shelf) continue;
    const f = facetsOf(e, all);
    for (const k of ["tag", "subject", "from"] as const) for (const v of f[k]) out[k].set(v, (out[k].get(v) ?? 0) + 1);
  }
  const list = (k: "tag" | "subject" | "from") =>
    [...out[k]].map(([label, count]) => ({ value: `${k}:${label}`, label, count }));
  const bySize = (a: HubFacet, b: HubFacet) => b.count - a.count;
  return { tag: list("tag"), subject: list("subject").sort(bySize), from: list("from").sort(bySize) };
}

/** The entries that match: every typed word is somewhere in its words, and for each kind of filter in use (tag,
 *  subject, from) it has at least one of the picked values. */
export function hubFilter(
  all: HubEntry[],
  { query = "", picked = [], shelf = null }: { query?: string; picked?: string[]; shelf?: HubShelf | null },
): HubEntry[] {
  const need = query.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((e) => {
    if (shelf && hubShelf(e) !== shelf) return false;
    const f = facetsOf(e, all);
    for (const k of ["tag", "subject", "from"] as const) {
      const want = picked.filter((p) => p.startsWith(`${k}:`)).map((p) => p.slice(k.length + 1));
      if (want.length && !want.some((w) => f[k].includes(w))) return false;
    }
    const words = [e.name, e.description, e.origin ?? "", ...f.tag, ...f.subject, ...f.from].join(" ").toLowerCase();
    return need.every((w) => words.includes(w));
  });
}

/** The plan file with every date moved so that its first day is `start`. Weekday rules ("sat" only) stay on their
 *  weekdays. The text must already be a valid plan file. */
export function planStartingOn(text: string, start: IsoDate): string {
  const first = parsePlanFile(text).plan?.starts_on;
  if (!first) return text; // the importer explains what is wrong with it
  const n = daysBetween(first, start);
  if (n === 0) return text;
  const move = (o: unknown, keys: string[]) => {
    if (!isObj(o)) return;
    for (const k of keys) if (typeof o[k] === "string") o[k] = addDays(o[k] as string, n);
  };
  const data = JSON.parse(text) as Record<string, unknown>;
  move(data, ["starts_on", "ends_on"]);
  if (Array.isArray(data.days)) data.days.forEach((d) => move(d, ["date", "from", "to"]));
  if (Array.isArray(data.milestones)) data.milestones.forEach((m) => move(m, ["date"]));
  return JSON.stringify(data);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** The one number on a small card: "91 days", "65 questions". */
export const hubCount = (e: HubEntry): string =>
  e.kind === "plan" ? plural(e.span, "day") : plural(e.practice + e.programming + e.mockQuestions, "question");

/** All its facts (the details), e.g. ["56 days", "96 tasks"]. */
export function hubFacts(e: HubEntry): string[] {
  if (e.kind === "plan")
    return [
      e.dates === "any" ? plural(e.span, "day") : `${formatDate(e.starts_on)} → ${formatDate(e.ends_on)}`,
      plural(e.tasks, "task"),
      ...(e.questions ? [plural(e.questions, "question")] : []),
    ];
  if (e.shelf === "mock") return [plural(e.practice + e.programming + e.mockQuestions, "question")];
  return [
    ...(e.practice ? [plural(e.practice, "practice question")] : []),
    ...(e.programming ? [plural(e.programming, "programming question")] : []),
    ...(e.mocks ? [plural(e.mocks, "mock test")] : []),
    plural(e.topics, "topic"),
  ];
}

/** "28 KB", "4.2 MB" */
export const hubSize = (bytes: number): string =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
