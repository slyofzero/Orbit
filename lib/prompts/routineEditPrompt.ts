// The prompt Planner → Routine → Edit with JSON copies for any AI chat: the part of the day's routine to change as an
// "orbit-routine-edit" file (lib/routineEdit.ts), an outline of the rest, and the day's questions. A product feature
// (AGENTS.md rule 9): it must describe applyRoutineEdit exactly, and scripts/checks/routineEdit.ts checks that its
// example passes. Nothing here may assume a particular exam or subject. Self-contained, like routinePrompt: past
// PROMPT_LIMIT the question texts are shortened, never dropped.

import { formatLong, type IsoDate } from "@/lib/dates";
import { PROMPT_LIMIT } from "@/lib/planLinks";
import { questionBlock, type RoutinePromptInput } from "@/lib/prompts/routinePrompt";
import { ROUTINE_EDIT_FORMAT, ROUTINE_EDIT_VERSION, routineEditFile, type RoutineEditScope } from "@/lib/routineEdit";
import { ROUTINE_LIMITS as L, fileTime, type Routine } from "@/lib/routineFile";

/** A small reply for the routine in routinePrompt's `exampleRoutine`: a longer step, a new step between two, a new
 *  quest in second place. */
export function exampleRoutineEdit(date: IsoDate, savedAt: number) {
  return {
    format: ROUTINE_EDIT_FORMAT,
    version: ROUTINE_EDIT_VERSION,
    date,
    saved_at: savedAt,
    quests: [
      {
        id: "eigen",
        steps: [
          { was: 1 },
          {
            title: "Worked example",
            minutes: 15,
            how: "Find the eigenvalues of a $2 \\times 2$ matrix by hand, then check them with the trace.",
            points: ["The trace is the sum of the eigenvalues."],
            checks: [{ q: "What is the product of the eigenvalues?", a: "The determinant" }],
          },
          { was: 2, minutes: 35 },
          { was: 3 },
        ],
      },
      {
        id: "recap",
        position: 2,
        title: "Recap of yesterday",
        steps: [{ title: "Recall", minutes: 10, how: "Write down what you remember before opening your notes." }],
      },
    ],
  };
}

/** The whole routine in short: every quest and step with its number, and the timeline. */
function outline(r: Routine): string {
  const quests = r.quests.map(
    (q, i) =>
      `Quest ${i + 1}: "${q.id}" · ${q.title}${q.extra ? " · extra" : ""}\n${q.steps
        .map((s, j) => `  step ${j + 1}: ${s.title}${s.minutes !== null ? ` · ${s.minutes} min` : ""}`)
        .join("\n")}`,
  );
  const slots = r.schedule.map(
    (s) =>
      `${fileTime(s.start)}-${fileTime(s.end)} ${s.kind === "work" ? `"${s.quest}" step ${(s.step ?? 0) + 1}` : `${s.kind}${s.title ? `: ${s.title}` : ""}`}`,
  );
  return `${quests.join("\n")}\n\nTimeline:\n${slots.length ? slots.join("\n") : "(none)"}`;
}

const PART: Record<RoutineEditScope["kind"], string> = {
  all: "the whole routine",
  timeline: "its timeline",
  quest: "one quest of it",
  step: "one step of it (the quest's other steps are there by number and title only)",
};

/** The prompt, or "" when the day has no saved routine. */
export function routineEditPrompt(x: RoutinePromptInput, scope: RoutineEditScope): string {
  if (!x.current || x.savedAt == null) return "";
  let text = "";
  for (const max of [Infinity, 1200, 500, 200, 80]) {
    text = build(x, x.current, x.savedAt, scope, max);
    if (text.length <= PROMPT_LIMIT) break;
  }
  return text;
}

function build(x: RoutinePromptInput, r: Routine, savedAt: number, scope: RoutineEditScope, max: number): string {
  const block = (qs: RoutinePromptInput["questions"]) =>
    qs.length ? qs.map((q) => questionBlock(q, max)).join("\n\n") : "(none)";
  const tasks = x.day?.tasks.length
    ? x.day.tasks.map((t) => `- ${t.done ? "[done] " : ""}${t.text}`).join("\n")
    : "(none)";
  const only =
    scope.kind === "all" ? "" : " Change only that part, unless what I ask for needs something else to change too.";
  return `You are helping me change ONE day's study routine in Orbit, my study app. A routine is a set of quests, each split into steps, plus a timeline of the day. Orbit reads back a JSON file you write that holds only what changes.

THE DAY: ${formatLong(x.date)} (${x.date}).${x.now ? ` It is ${x.now} now (India time).` : ""}

THE ROUTINE NOW, in short:
${outline(r)}

THE PART TO CHANGE: ${PART[scope.kind]}, in full, as JSON ("${ROUTINE_EDIT_FORMAT}" format).${only}
\`\`\`json
${JSON.stringify(routineEditFile(r, x.date, savedAt, scope), null, 1)}
\`\`\`

MY TASKS THAT DAY
${tasks}

THE DAY'S PRACTICE QUESTIONS, to use by id. Each starts with a "---" line: id · subject / topic · type · difficulty · marks. Then its text and options${max === Infinity ? "" : " (long texts are cut to fit this message)"}. The answers are left out on purpose.
${block(x.questions)}

MISTAKES DUE: questions I got wrong before that come back on this day, in the same form.
${block(x.mistakes)}
${x.style.trim() ? `\nHOW I LIKE TO STUDY, in my own words:\n"""\n${x.style.trim()}\n"""\n` : ""}
STEP 1: ASK ME FIRST. Unless I already said what I want, ask me in one short message what to change: add, change, move or take out a quest or a step, its videos and links, key ideas, self-checks or questions, or the times. Wait for my answer. Everything you need is in this message: you can't open Orbit.

STEP 2: WRITE THE EDIT. Reply with ONLY one JSON object, in one \`\`\`json code block, nothing before or after it.

How the edit file works:
- "format": "${ROUTINE_EDIT_FORMAT}", "version": ${ROUTINE_EDIT_VERSION}, "date": "${x.date}", "saved_at": ${savedAt}. Copy these exactly.
- Write ONLY what changes. A quest or a field you leave out stays as it is. null (or [] for a list) clears an optional field. A list you do write ("links", "points", "checks", "questions") replaces the old list, so write all of it.
- "quests": the quests you change, add or delete.
  - Change one: its "id" exactly as it is now, plus the fields that change: "title", "about", "extra" (true for work outside the plan), "steps".
  - Add one: a new "id" (letters, digits, - or _, at most ${L.questId} characters), "title", "steps", and "position": its place among the quests, from 1 (left out = last).
  - Move one: its "id" and "position".
  - Delete one: { "id": "…", "delete": true }.
- "steps", when you write it, is that quest's WHOLE list of steps, in the new order (1 to ${L.steps}):
  - A step that is there now has "was": its number now. { "was": 2 } alone keeps step 2 exactly as it is; add only the fields that change. ALWAYS give "was" for a step that stays, even if it moves: my tick and its time slots follow it.
  - A new step has no "was" and needs "title" and "how".
  - A step you leave out of the list is taken out.
- A step's fields: "title" (short, at most ${L.stepTitle} characters), "minutes", "how" (how to tackle it, at most ${L.how} characters), "links" (at most ${L.links}, one per video or page: "title", "url", optional "note", and for a video "parts" in order: "from" and "to" ("12:40" or "1:02:05"), optional "optional": true, "note"), "points" (key ideas, at most ${L.points}), "checks" (self-checks, at most ${L.checks}: "q", "a"), "questions" (question ids), "group" (at most ${L.groupWords} words: the name of its group of the day's questions on my practice page), "prompt" (text I copy into an AI chat for that step).
- "schedule": leave it out unless the times change: the slots of steps that stay follow them by themselves, and those of a step you take out go. When you write it, it is the WHOLE timeline, in order: work slots { "start": "13:00", "end": "13:25", "quest": "<id>", "step": <the step's NEW number, from 1> }, others { "start", "end", "kind": "break" | "meal" | "event" | "free", "title" }. After midnight keep counting ("24:30"). A new step needs a slot, so write the timeline when you add one, unless there is no timeline.
- "title", "intro" and "notes" (each { "title", "body" }) of the whole day can change too.

Rules:
- Give a video address and its "from" / "to" ONLY if you opened that video and checked the times in its transcript or chapters. Never guess an address or a time. If you can't browse here, say so before you write the edit.
- One link per video, with all its parts in "parts".
- Use only question ids from this message. A question goes in one step only. Never put a question's answer anywhere, and in any text name a question by its place ("question 3 of this step"), never by its id.
- Text may use markdown and LaTeX maths ($x^2$). In JSON every backslash is written twice: "$\\\\frac{a}{b}$".
- Valid JSON only: double quotes, no comments, no trailing commas.

An example of the shape (for a different routine, whose quest "eigen" has 3 steps): it keeps steps 1 and 3, makes step 2 longer, puts a new step before it, and adds a quest in second place.
\`\`\`json
${JSON.stringify(exampleRoutineEdit(x.date, savedAt), null, 2)}
\`\`\`
`;
}
