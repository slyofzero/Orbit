// Link questions (v1's "Improve plan" / LinkPlan, lib/links.ts): hand an AI chat the plan and the question bank,
// it picks questions for each day, and its reply is pasted back. Every date and id in the reply is checked against
// the real plan and bank before anything is saved (AGENTS.md rule 5), so a made-up id can never get in.
// Pure functions; the data comes from the plan.linkInput query, the reply is saved by plan.applyLinks.
// The reply shape is { "days": [ { "date": "YYYY-MM-DD", "groups": [ { "name": "…", "questions": ["id", …] } ], "questions": ["id", …] } ] }
// (groups optional; "questions" = ids in no group):
// a day's questions in named groups (shown as titled runs on the day's practice page; migration 11). A plain
// "questions" list (the field a plan file's days use, lib/planFile.ts) is still read: those ids go in no group. A product feature (rule 9): the prompt, the files
// and parseLinks change together; scripts/checks/planner.ts tests them. Nothing here may assume a particular exam.

import type { IsoDate } from "@/lib/dates";
import { GROUP_LIMITS, groupName, groupedIds, LIMITS } from "@/lib/planFile";
import type { SittingGroup } from "@/lib/routineFile";
import type { PlanDayKind, QuestionType, TopicRating } from "@/types/tables";

/** A group's name on the day's practice page: short, like a routine step's "group" (lib/routineFile.ts). */
export { GROUP_LIMITS, groupName };

/** One day's links: the ids in order, and the group each is in (ids not in `groupOf` are in none). */
export interface DayLinks {
  date: IsoDate;
  questions: string[];
  groupOf?: Record<string, string>;
}

/** A day's links in the reply shape, for showing the AI what is there: groups in order, then ids in no group. */
export function asGroups(l: DayLinks): {
  date: IsoDate;
  groups?: { name: string; questions: string[] }[];
  questions?: string[];
} {
  return { date: l.date, ...groupedIds(l.questions, l.groupOf) };
}

export interface LinkInput {
  plan: { name: string; description: string | null };
  days: { date: IsoDate; kind: PlanDayKind; hours: number | null; title: string | null; tasks: string[] }[];
  topics: { id: string; name: string; subject: string; rating: TopicRating | null }[];
  questions: {
    id: string;
    topic_id: string;
    type: QuestionType;
    marks: number;
    difficulty: string;
    tags: string[];
    text: string;
  }[];
  /** the links there are now, per day (only days that have some), with their groups */
  current: DayLinks[];
  /** days whose links can't change: past days, and today after the lock hour (lib/dashboard.ts dayLock) */
  locked: IsoDate[];
}

/** Past this many characters a prompt is too long to paste into most AI chats, so two files are offered instead. */
export const PROMPT_LIMIT = 100_000;
export const isTooLong = (text: string): boolean => text.length > PROMPT_LIMIT;
const TEXT_CHARS = 90;

/** A question's text shortened to one line: pictures and code blocks become [picture] / [code]. */
export function clip(s: string, n = TEXT_CHARS): string {
  const t = s
    .replace(/!\[[^\]\n]*\]\([^)\s]+\)/g, "[picture]")
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

const feel = (r: TopicRating | null) => (r === "no_idea" ? "no idea" : (r ?? "not rated"));
/** The days the AI may change: not locked. */
const openDays = (x: LinkInput) => {
  const locked = new Set(x.locked);
  return x.days.filter((d) => !locked.has(d.date));
};
const dayRow = (d: LinkInput["days"][number]) => ({
  date: d.date,
  kind: d.kind,
  hours: d.hours,
  title: d.title,
  tasks: d.tasks.map((t) => clip(t, 160)),
});

const GROUPS_RULE = `You MAY put a day's questions into GROUPS, in the order I should practise them: a group is a short run of questions that drill ONE thing (usually 2 to 8 questions), ordered from warm-up to hardest. Groups are optional: use them where they help, and put any question that fits no group in the day's plain "questions" list instead (it may be the whole day). Give every group a "name" of AT MOST ${GROUP_LIMITS.words} WORDS saying what it drills (for example "Bayes rule basics", "SQL joins", "Matrix rank by hand"). Never a catch-all group ("Other", "Mixed", "Rest", "Misc"): use "questions" for those. Put a question in ONE place of a day only.`;

const RULES = `RULES
1. Use only dates that appear in MY PLAN and only ids that appear in MY QUESTIONS. Never invent an id or a date.
2. A question may appear on more than one day (for revision), but never twice on the same day. Repeat only when it helps: for example, bring back a question from an earlier day on a later revision day.
3. For a study day, choose questions whose topic matches the day's title and tasks. Aim for about 3 questions per planned hour (if "hours" is empty, about 6). Give fewer if there are not enough matching questions. Never pad with unrelated topics.
4. Order the work like a learner: easier and lower-mark questions on the first pass of a topic, harder and higher-mark questions on later revision days. Topics I feel "no idea" or "shaky" about deserve more days and more questions than "know" topics.
5. Leave exam days, mock test days and light taper days without questions, unless their tasks ask for practice.
6. At most ${LIMITS.questions} questions on one day.
7. ${GROUPS_RULE}
8. Reply with ONLY one JSON object (no explanation, no markdown fence) in exactly this shape. List only days that get questions:
{ "days": [ { "date": "YYYY-MM-DD", "groups": [ { "name": "Short group name", "questions": ["question-id", "question-id"] } ], "questions": ["question-id"] } ] }
Leave out "groups" or "questions" when a day has none of that kind.`;

const intro = (improving: boolean) =>
  `I have a study plan and a question bank. Match them: give every study day specific practice questions from my bank. The result becomes my day-by-day plan of what to solve.${
    improving
      ? `\n\nI ALREADY HAVE LINKS (see MY CURRENT LINKS). Improve them instead of starting over: keep what is good, fix what is weak, and fill days that have nothing. Your reply is the COMPLETE new list and replaces my current links, so include every day that should keep its questions, even if unchanged.`
      : ""
  }
`;

/** One piece of text to paste into an AI: the instructions, the plan's open days and the question bank. */
export function linkPrompt(x: LinkInput): string {
  const days = openDays(x);
  const open = new Set(days.map((d) => d.date));
  const current = x.current.filter((c) => open.has(c.date));
  const topics = x.topics.map((t) => `${t.id} | ${t.name} | subject: ${t.subject} | I feel: ${feel(t.rating)}`);
  const questions = x.questions.map((q) =>
    [q.id, q.topic_id, q.type, `${q.marks}m`, q.difficulty, q.tags.join(",") || "-", clip(q.text)].join(" | "),
  );
  return `${intro(current.length > 0)}
${RULES}

${x.plan.description ? `ABOUT MY PLAN (in my own words)\n${x.plan.description}\n\n` : ""}MY PLAN (${days.length} days, JSON)
${JSON.stringify(days.map(dayRow))}
${current.length ? `\nMY CURRENT LINKS (${current.length} days, JSON)\n${JSON.stringify(current.map(asGroups))}\n` : ""}
MY TOPICS (id | name | subject | how I feel)
${topics.join("\n") || "(none)"}

MY QUESTIONS (${x.questions.length}; id | topic id | type | marks | difficulty | tags | start of the question)
${questions.join("\n") || "(none)"}
`;
}

/** The two-files route, for banks too big to paste: plan.json and question-bank.json, plus a short prompt. */
export function linkFiles(x: LinkInput) {
  const days = openDays(x);
  const open = new Set(days.map((d) => d.date));
  const current = x.current.filter((c) => open.has(c.date));
  return {
    plan: {
      file: "plan",
      name: x.plan.name,
      ...(x.plan.description ? { description: x.plan.description } : {}),
      days: days.map(dayRow),
      ...(current.length ? { currentLinks: current.map(asGroups) } : {}),
    },
    bank: {
      file: "question-bank",
      questionCount: x.questions.length,
      topics: x.topics.map((t) => ({ id: t.id, name: t.name, subject: t.subject, feel: feel(t.rating) })),
      questions: x.questions.map((q) => ({
        id: q.id,
        topic: q.topic_id,
        type: q.type,
        marks: q.marks,
        difficulty: q.difficulty,
        tags: q.tags,
        text: q.text,
      })),
    },
    prompt: filesPrompt(current.length > 0),
  };
}

export function filesPrompt(improving: boolean): string {
  return `${intro(improving)}
I have attached two JSON files:
- plan.json: MY PLAN (a "days" list, and a "description" in my own words about what the plan is for${improving ? ', plus my current links in "currentLinks"' : ""}).
- question-bank.json: MY TOPICS ("topics") and MY QUESTIONS ("questions": id, topic, type, marks, difficulty, tags, text).
Read both files completely before you answer. question-bank.json starts with "questionCount": the "questions" list must have exactly that many entries, so use all of them, not just the first part of the file. If you cannot read the whole file, say so instead of guessing. In the rules below, "MY PLAN", "MY TOPICS" and "MY QUESTIONS" mean those parts of the files.
${RULES}
`;
}

/** Reads the text an AI sent back: strips a code fence and, when the answer was cut off, adds the missing brackets. */
export function readAnswer(text: string): { value: unknown; errors: string[]; warnings: string[] } {
  const t = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  try {
    return { value: JSON.parse(t), errors: [], warnings: [] };
  } catch (e) {
    // walk the text and note which brackets are still open
    const open: string[] = [];
    let str = false;
    let esc = false;
    for (const c of t) {
      if (str) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') str = false;
        continue;
      }
      if (c === '"') str = true;
      else if (c === "{") open.push("}");
      else if (c === "[") open.push("]");
      else if (c === "}" || c === "]") open.pop();
    }
    if (!str && open.length > 0) {
      const fixed = `${t.replace(/,\s*$/, "")}${[...open].reverse().join("")}`;
      try {
        return {
          value: JSON.parse(fixed),
          errors: [],
          warnings: [
            `The answer ended too early, so the missing ${[...new Set(open)].join(" and ")} were added at the end. If days look missing, ask the AI to send the full answer again.`,
          ],
        };
      } catch {
        /* fall through */
      }
    }
    const m = /line (\d+) column (\d+)/.exec(e instanceof Error ? e.message : "");
    return {
      value: null,
      errors: [
        `The answer is not valid JSON${m ? ` (near line ${m[1]}, column ${m[2]})` : ""}. Ask the AI: "Reply again with only the JSON, nothing else", then paste the new reply.`,
      ],
      warnings: [],
    };
  }
}

export interface LinkCheck {
  /** the links to save, one entry per day that gets questions, in the AI's order (null = refused) */
  links: DayLinks[] | null;
  errors: string[];
  warnings: string[];
  days: number;
  questions: number; // different questions
  groups: number; // named groups, over all days
}

/** What the reply is checked against: the plan's dates, the ids that may be linked, and the locked days. */
export interface LinkRules {
  dates: Set<IsoDate>;
  practice: Set<string>; // question ids that can be linked (practice pool, not retired)
  mock: Set<string>; // ids of mock-only questions: reported apart, they can't be linked
  locked: Set<IsoDate>;
}

/** Checks what the AI sent back. Anything not found is dropped and reported; nothing usable at all refuses. */
export function parseLinks(input: unknown, r: LinkRules): LinkCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (): LinkCheck => ({ links: null, errors, warnings, days: 0, questions: 0, groups: 0 });
  const o =
    typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
  const list = Array.isArray(input) ? input : o && Array.isArray(o.days) ? o.days : null;
  if (!list) {
    errors.push(
      'The answer must be a JSON object like { "days": [ { "date": "2026-11-08", "groups": [ { "name": "Group", "questions": ["id"] } ], "questions": ["id"] } ] } ("groups" is optional).',
    );
    return fail();
  }

  const byDate = new Map<IsoDate, string[]>();
  const groupOf = new Map<IsoDate, Record<string, string>>();
  const longNames: string[] = [];
  const used = new Set<string>();
  const unknown: string[] = [];
  const inMock: string[] = [];
  const badDates: string[] = [];
  const lockedDates: string[] = [];
  let cut = 0;

  list.forEach((raw, i) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw))
      return void warnings.push(`days[${i}] is not an object, so it was skipped.`);
    const d = raw as Record<string, unknown>;
    const date = typeof d.date === "string" ? d.date.trim() : "";
    if (!r.dates.has(date)) return void badDates.push(date || `days[${i}]`);
    if (r.locked.has(date)) return void lockedDates.push(date);
    const asked = d.questions ?? d.practice; // v1 replies said "practice"
    if (asked !== undefined && !Array.isArray(asked))
      return void warnings.push(`${date}: "questions" must be a list of ids, so it was skipped.`);
    if (d.groups !== undefined && !Array.isArray(d.groups))
      return void warnings.push(`${date}: "groups" must be a list of groups, so it was skipped.`);
    const q = byDate.get(date) ?? [];
    const of = groupOf.get(date) ?? {};
    const take = (list: unknown, group: string | null) => {
      for (const raw of Array.isArray(list) ? (list as unknown[]) : []) {
        if (typeof raw !== "string") continue;
        const id = raw.trim();
        if (r.mock.has(id)) inMock.push(id);
        else if (!r.practice.has(id)) unknown.push(id);
        else if (q.includes(id)) continue;
        else if (q.length >= LIMITS.questions) cut++;
        else {
          q.push(id);
          used.add(id);
          if (group) of[id] = group;
        }
      }
    };
    for (const g of (d.groups as unknown[] | undefined) ?? []) {
      if (typeof g !== "object" || g === null || Array.isArray(g)) continue;
      const o = g as Record<string, unknown>;
      take(o.questions, groupName(o.name, longNames));
    }
    take(asked, null);
    if (q.length) byDate.set(date, q);
    if (Object.keys(of).length) groupOf.set(date, of);
  });

  const n = (a: string[]) => new Set(a).size;
  const sample = (a: string[]) => `${[...new Set(a)].slice(0, 6).join(", ")}${n(a) > 6 ? ", …" : ""}`;
  const was = (a: string[], one: string, many: string) => (n(a) === 1 ? one : many);
  if (badDates.length)
    warnings.push(
      `${n(badDates)} date${was(badDates, " is", "s are")} not in your plan and ${was(badDates, "was", "were")} skipped: ${sample(badDates)}.`,
    );
  if (lockedDates.length)
    warnings.push(
      `${n(lockedDates)} day${was(lockedDates, " is", "s are")} locked (over, or today after the lock hour), so ${was(lockedDates, "it keeps its", "they keep their")} links: ${sample(lockedDates)}.`,
    );
  if (unknown.length)
    warnings.push(
      `${n(unknown)} question id${was(unknown, " does", "s do")} not exist in your question bank and ${was(unknown, "was", "were")} dropped: ${sample(unknown)}.`,
    );
  if (inMock.length)
    warnings.push(
      `${n(inMock)} id${was(inMock, " belongs", "s belong")} to a mock test, not practice, and ${was(inMock, "was", "were")} dropped: ${sample(inMock)}.`,
    );
  if (cut) warnings.push(`${cut} question(s) were left out: a day holds at most ${LIMITS.questions}.`);
  if (longNames.length)
    warnings.push(
      `${n(longNames)} group name${was(longNames, " was", "s were")} longer than ${GROUP_LIMITS.words} words and ${was(longNames, "was", "were")} cut short: ${sample(longNames)}.`,
    );

  if (byDate.size === 0) {
    errors.push("Nothing usable was found: no open day of your plan got a question from your bank.");
    return fail();
  }
  const links: DayLinks[] = [...byDate].map(([date, questions]) => {
    const of = groupOf.get(date);
    return of ? { date, questions, groupOf: of } : { date, questions };
  });
  const groups = links.reduce((sum, l) => sum + new Set(Object.values(l.groupOf ?? {})).size, 0);
  return { links, errors, warnings, days: links.length, questions: used.size, groups };
}

// Add questions to a locked day (issue #203). A locked day's links never change, but more practice can still be
// added after them: append-only, from the planner's Practice card. The same reply shape as Link questions, with
// one date; parseAdd keeps only new ids for that date. Two prompts: addBackupPrompt (the backup is in the chat)
// and addPrompt (everything pasted in). Saved by plan.addLinks, which checks the day is locked.

/** How many questions the add prompt asks for when the user names no number in the chat. */
export const ADD_DEFAULT = 10;

const addIntro = (date: IsoDate) =>
  `I have a study plan and a question bank. The day ${date} already has practice questions, and I want MORE practice questions for that same day, picked from my bank. They are added after the ones the day already has.
`;

const addRules = (date: IsoDate, room: number) => `RULES
1. Use only ids that appear in MY QUESTIONS. Never invent an id.
2. Never pick an id listed in ALREADY ON THIS DAY, and never the same id twice.
3. Choose questions whose topic matches the day's title and tasks (THE DAY). If the day's own topics run out, take related topics I feel "no idea" or "shaky" about. Never pad with unrelated topics.
4. Unless I ask for a different number in this chat, pick about ${Math.min(ADD_DEFAULT, room)} questions, mixing easier and harder ones. Never more than ${room}.
5. ${GROUPS_RULE} To add to a group the day already has (see ALREADY ON THIS DAY), use its exact name; the new questions still come after the ones the day has.
6. Reply with ONLY one JSON object (no explanation, no markdown fence) in exactly this shape:
{ "days": [ { "date": "${date}", "groups": [ { "name": "Short group name", "questions": ["question-id", "question-id"] } ], "questions": ["question-id"] } ] }
Leave out "groups" or "questions" when there is none of that kind.`;

/** Room left on a day for more questions (LIMITS.questions in all). */
export const addRoom = (have: number): number => Math.max(0, LIMITS.questions - have);

/** The day's links for the prompt, one line per group ("name: id, id"), then the ids in no group. */
export function haveText(l: DayLinks): string {
  const g = asGroups(l);
  const lines = [
    ...(g.groups ?? []).map((x) => `- group "${x.name}": ${x.questions.join(", ")}`),
    ...(g.questions?.length ? [`- in no group: ${g.questions.join(", ")}`] : []),
  ];
  return lines.join("\n") || "(none)";
}

const addParts = (x: LinkInput, date: IsoDate) => {
  const day = x.days.find((d) => d.date === date);
  const links = x.current.find((c) => c.date === date) ?? { date, questions: [] };
  const skip = new Set(links.questions);
  return { day: day ? dayRow(day) : { date }, links, questions: x.questions.filter((q) => !skip.has(q.id)) };
};

/** One piece of text to paste into an AI: the day, the questions it has, the topics and the rest of the bank. */
export function addPrompt(x: LinkInput, date: IsoDate): string {
  const { day, links, questions } = addParts(x, date);
  const topics = x.topics.map((t) => `${t.id} | ${t.name} | subject: ${t.subject} | I feel: ${feel(t.rating)}`);
  const rows = questions.map((q) =>
    [q.id, q.topic_id, q.type, `${q.marks}m`, q.difficulty, q.tags.join(",") || "-", clip(q.text)].join(" | "),
  );
  return `${addIntro(date)}
${addRules(date, addRoom(links.questions.length))}

${x.plan.description ? `ABOUT MY PLAN (in my own words)\n${x.plan.description}\n\n` : ""}THE DAY (JSON)
${JSON.stringify(day)}

ALREADY ON THIS DAY (${links.questions.length} ids, by group)
${haveText(links)}

MY TOPICS (id | name | subject | how I feel)
${topics.join("\n") || "(none)"}

MY QUESTIONS (${rows.length}; id | topic id | type | marks | difficulty | tags | start of the question)
${rows.join("\n") || "(none)"}
`;
}

/** The short route, for a chat that already has the user's Orbit backup (folder or zip): the AI looks the day,
 *  the topics and the bank up there (the backup's AGENTS.md says how; lib/studyContext.ts agentGuide). Only the
 *  date and the day's links right now are in the prompt, since the backup may be older than them. */
/** lib/studyContext.ts CONTEXT_FILE (not imported: that file imports this one; the check keeps them equal). */
export const BACKUP_CONTEXT = "study-context.json";

export function addBackupPrompt(links: DayLinks): string {
  const { date } = links;
  return `${addIntro(date)}
My Orbit backup is attached to this chat (a folder or zip with AGENTS.md, ${BACKUP_CONTEXT} and questions.json). Read its AGENTS.md first and follow it to look things up. In the rules below:
- THE DAY is the entry for ${date} in "days" of ${BACKUP_CONTEXT} (its title and tasks).
- MY TOPICS is "topics" there (how I feel about each, and how my answers went).
- MY QUESTIONS is "questions" there: the practice bank. Prefer questions I have never tried or got wrong over ones I already got right.
- ALREADY ON THIS DAY is this list, my links right now by group (the backup may be older, so this list wins):
${haveText(links)}
If you cannot open the backup, say so instead of guessing.

${addRules(date, addRoom(links.questions.length))}
`;
}

export interface AddCheck {
  /** the new ids to add after the day's own, in the AI's order (null = refused) */
  add: string[] | null;
  /** the group each new id goes in (ids not here: in none) */
  groupOf: Record<string, string>;
  errors: string[];
  warnings: string[];
}

/** Checks a reply for one locked day: only `date` counts, ids it already has are skipped, the day's limit holds.
 *  Also takes a bare { "questions": [...] } or a list of ids. Nothing new at all refuses. */
export function parseAdd(input: unknown, r: LinkRules, date: IsoDate, have: string[]): AddCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const o =
    typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
  let list: unknown[] | null = null;
  if (Array.isArray(input) && input.every((v) => typeof v === "string")) list = [{ date, questions: input }];
  else if (Array.isArray(input)) list = input;
  else if (o && Array.isArray(o.days)) list = o.days;
  else if (o && (Array.isArray(o.questions) || Array.isArray(o.groups))) list = [{ ...o, date }];
  if (!list) {
    errors.push(
      `The answer must be a JSON object like { "days": [ { "date": "${date}", "groups": [ { "name": "Group", "questions": ["id"] } ], "questions": ["id"] } ] } ("groups" is optional).`,
    );
    return { add: null, groupOf: {}, errors, warnings };
  }
  const others = new Set<string>();
  const mine = list.filter((raw) => {
    const d = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>).date : undefined;
    const ok = typeof d === "string" && d.trim() === date;
    if (!ok) others.add(typeof d === "string" && d.trim() ? d.trim() : "(no date)");
    return ok;
  });
  if (others.size)
    warnings.push(`Only ${date} can get questions here, so these were skipped: ${[...others].slice(0, 6).join(", ")}.`);
  if (!mine.length) {
    errors.push(`The answer has no entry for ${date}.`);
    return { add: null, groupOf: {}, errors, warnings };
  }
  const p = parseLinks({ days: mine }, { ...r, dates: new Set([date]), locked: new Set() });
  warnings.push(...p.warnings.filter((w) => !w.includes("a day holds at most")));
  const asked = p.links?.[0]?.questions ?? [];
  const had = new Set(have);
  const fresh = asked.filter((id) => !had.has(id));
  const dup = asked.length - fresh.length;
  if (dup) warnings.push(`${dup} question(s) are already on this day and were skipped.`);
  const room = addRoom(have.length);
  const add = fresh.slice(0, room);
  if (fresh.length > room)
    warnings.push(`${fresh.length - room} question(s) were left out: a day holds at most ${LIMITS.questions}.`);
  const groupOf: Record<string, string> = {};
  for (const id of add) if (p.links?.[0]?.groupOf?.[id]) groupOf[id] = p.links[0].groupOf[id];
  if (!add.length) {
    errors.push(
      room ? "Nothing new to add: no usable question from your bank." : `This day already holds ${LIMITS.questions}.`,
    );
    return { add: null, groupOf: {}, errors, warnings };
  }
  return { add, groupOf, errors, warnings };
}

/** The order of a day's practice page from its link groups (when the date has no routine; lib/routineFile.ts
 *  routineGroups wins otherwise): each group in the order its first question comes, its questions in the day's order
 *  (so questions added later to a group join it), then the questions in no group as "Other questions". No group at
 *  all = the day's order and no groups. `keep` drops ids (questions deleted since). */
export function linkGroups(
  linked: readonly { id: string; group: string | null }[],
  keep: (id: string) => boolean = () => true,
): { ids: string[]; groups: SittingGroup[] } {
  const live = linked.filter((l) => keep(l.id));
  if (!live.some((l) => l.group)) return { ids: live.map((l) => l.id), groups: [] };
  const names = [...new Set(live.map((l) => l.group).filter((g): g is string => !!g))];
  const ids: string[] = [];
  const groups: SittingGroup[] = [];
  const add = (key: string | null, title: string, list: string[]) => {
    if (list.length) groups.push({ key, title, start: ids.length, size: list.length });
    ids.push(...list);
  };
  names.forEach((name, k) =>
    add(
      `link:${k}`,
      name,
      live.filter((l) => l.group === name).map((l) => l.id),
    ),
  );
  add(
    null,
    "Other questions",
    live.filter((l) => !l.group).map((l) => l.id),
  );
  return { ids, groups };
}
