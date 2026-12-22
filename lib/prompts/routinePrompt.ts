// The prompt the Planner's Routine view hands to an AI chat: it gets one day of the plan (tasks, linked questions,
// mistakes due) and writes back an `orbit-routine` file (lib/routineFile.ts) that fills every part of the view: the
// quests and their steps (how to tackle each, links, key ideas, self-checks, questions, a prompt to copy) and the
// timeline. A product feature (AGENTS.md rule 9): it must describe parseRoutineFile exactly, and
// scripts/checks/routine.ts checks that its example passes. Change both together. Nothing here may assume a
// particular exam or subject.
// Self-contained: it is pasted into a plain web AI chat that can't reach Orbit or any file, so it carries every
// question in full (text and options, never the answer) and the next plan days. Past PROMPT_LIMIT characters the
// question texts are shortened, never dropped.

import { WEEKDAYS_SHORT, daysBetween, formatLong, weekday, type IsoDate } from "@/lib/dates";
import { PROMPT_LIMIT } from "@/lib/planLinks";
import { ROUTINE_FORMAT, ROUTINE_LIMITS as L, ROUTINE_VERSION, routineToFile, type Routine } from "@/lib/routineFile";

/** One question as the AI sees it: in full, but never its answer. */
export interface RoutinePromptQuestion {
  id: string;
  subject: string;
  topic: string;
  type: string;
  difficulty: string;
  marks: number;
  text: string; // its whole text (markdown + LaTeX)
  options: string[]; // mcq / msq options, in order (A, B, …); [] for other types
  picture: boolean; // it has a picture the AI can't see
  result: "right" | "wrong" | null; // the latest answer, if any
}
/** A later plan day, so the AI can say where something that doesn't fit belongs. */
export interface RoutinePromptDay {
  date: IsoDate;
  title: string | null;
  kind: string;
  hours: number | null;
  tasks: string[]; // still to do
  topics: string[]; // of its linked questions, with counts: "Trees (4)"
}
/** The plan the day belongs to, so the AI knows what I am working towards. */
export interface RoutinePromptPlan {
  name: string;
  description: string | null; // what the plan is for, in the user's words
  startsOn: IsoDate;
  endsOn: IsoDate;
  milestones: { name: string; date: IsoDate; note: string | null }[]; // from the date on
}
/** A plan day just before the date: what came before, and how much of it got done. */
export interface RoutinePromptRecent {
  date: IsoDate;
  title: string | null;
  done: number; // tasks ticked
  tasks: number;
}
export interface RoutinePromptInput {
  date: IsoDate;
  today: IsoDate;
  now: string | null; // "14:20" (India time) when the date is today, else null
  dayEnd: number; // the plan's day ends at this hour the next morning (0 = midnight)
  day: {
    title: string | null;
    kind: string;
    hours: number | null;
    note: string | null;
    tasks: { text: string; done: boolean }[];
  } | null; // null = the date isn't a day of the plan (or there is no plan)
  plan: RoutinePromptPlan | null; // the active plan; null = none
  recent: RoutinePromptRecent[]; // the few plan days before, oldest first
  questions: RoutinePromptQuestion[]; // linked to the day, in the plan's order
  mistakes: RoutinePromptQuestion[]; // still wrong and due back by this date
  upcoming: RoutinePromptDay[]; // the next few plan days
  current: Routine | null; // the routine already saved on this date, to change rather than start over
  savedAt?: number | null; // when it was saved (Unix ms): an edit file names it (lib/routineEdit.ts)
  style: string; // how I like to study, in my words (setting routine_style); "" = nothing said
}

/** A small valid reply: two quests, a schedule and a note. scripts/checks/routine.ts parses it. */
export function exampleRoutine(date: IsoDate) {
  return {
    format: ROUTINE_FORMAT,
    version: ROUTINE_VERSION,
    date,
    title: "Matrices, then the project report",
    intro: "The day's two matrix tasks and their 4 questions first, then 1 hour of the report. Planned from **09:00**.",
    quests: [
      {
        id: "eigen",
        title: "Eigenvalues and eigenvectors",
        about: "Finding them by hand, and what they say about a matrix.",
        steps: [
          {
            title: "Learn",
            minutes: 30,
            how: "Watch the parts in order, pausing to write each definition down, then work the example **on paper** before checking it.",
            links: [
              {
                title: "Eigenvalues and eigenvectors: the idea and how to find them",
                url: "https://www.youtube.com/watch?v=VIDEO_ID_1",
                parts: [
                  {
                    from: "2:10",
                    to: "14:30",
                    note: "Big picture: what an eigenvector is and why $\\det(A - \\lambda I) = 0$. Skip the recap before 2:10.",
                  },
                  {
                    from: "14:30",
                    to: "19:05",
                    optional: true,
                    note: "Optional: why a rotation has no real eigenvectors.",
                  },
                  {
                    from: "21:40",
                    to: "28:00",
                    note: "Details: the characteristic polynomial of a $2 \\times 2$ matrix, step by step.",
                  },
                ],
              },
              {
                title: "Worked example: eigenvalues of a 3 × 3 matrix",
                url: "https://www.youtube.com/watch?v=VIDEO_ID_2",
                parts: [
                  {
                    from: "0:45",
                    to: "9:20",
                    note: "Practice: pause at 3:00 and finish the characteristic polynomial yourself before watching on.",
                  },
                ],
              },
            ],
            points: [
              "$A\\mathbf{v} = \\lambda \\mathbf{v}$ with $\\mathbf{v} \\neq 0$.",
              "The eigenvalues are the roots of $\\det(A - \\lambda I) = 0$.",
            ],
            checks: [{ q: "Eigenvalues of a triangular matrix?", a: "Its diagonal entries" }],
          },
          {
            title: "Practise",
            minutes: 25,
            how: "Write the characteristic polynomial before anything else. Check each answer with trace = sum of eigenvalues.",
            questions: ["q_example1", "q_example2"],
            group: "Eigenvalues by hand",
          },
          {
            title: "Explain it out loud",
            minutes: 10,
            how: "Copy the prompt into a chat and explain the idea in your own words; it asks you short questions.",
            points: ["Why must an eigenvector be non-zero?"],
            prompt:
              "Quiz me for 10 minutes on eigenvalues and eigenvectors. I explain first; ask one short question at a time and tell me plainly when I am wrong.",
          },
        ],
      },
      {
        id: "report",
        title: "Project report: results section",
        extra: true,
        steps: [{ title: "Draft", minutes: 60, how: "Write the results first, figures second. Don't polish yet." }],
      },
    ],
    schedule: [
      { start: "09:00", end: "09:30", quest: "eigen", step: 1 },
      { start: "09:30", end: "09:35", kind: "break", title: "Stand up, water" },
      { start: "09:35", end: "10:00", quest: "eigen", step: 2 },
      { start: "10:00", end: "10:10", quest: "eigen", step: 3 },
      { start: "10:10", end: "10:25", kind: "break", title: "Rest" },
      { start: "10:25", end: "11:00", kind: "event", title: "Lab meeting" },
      { start: "11:00", end: "12:00", quest: "report", step: 1 },
      { start: "12:00", end: "12:45", kind: "meal", title: "Lunch" },
    ],
    notes: [{ title: "Start time", body: "A guess: you didn't say when you start." }],
  };
}

/** A question for the prompt: a header line, its text, its options. `max` = how much of the text to keep. */
export function questionBlock(q: RoutinePromptQuestion, max: number): string {
  const head = [
    q.id,
    `${q.subject} / ${q.topic}`,
    q.type,
    q.difficulty,
    `${q.marks} mark${q.marks === 1 ? "" : "s"}`,
    ...(q.result ? [`my last answer: ${q.result}`] : []),
    ...(q.picture ? ["has a picture you can't see"] : []),
  ].join(" · ");
  const opts = q.options.map((o, i) => `(${String.fromCharCode(65 + i)}) ${cut(o, Math.max(80, max / 4))}`);
  return `--- ${head}\n${cut(q.text, max)}${opts.length ? `\nOptions: ${opts.join("   ")}` : ""}`;
}

/** Pictures become [picture]; text past `max` characters is cut, and says so. */
function cut(text: string, max: number): string {
  const t = text.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "[picture]").trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()} … (cut)` : t;
}

/** The full prompt text. Every question's text is kept whole when it fits in PROMPT_LIMIT, else shortened step by step. */
export function routinePrompt(x: RoutinePromptInput): string {
  let text = "";
  for (const max of [Infinity, 1200, 500, 200, 80]) {
    text = build(x, max);
    if (text.length <= PROMPT_LIMIT) break;
  }
  return text;
}

function build(x: RoutinePromptInput, max: number): string {
  const isToday = x.date === x.today;
  const ends = x.dayEnd === 0 ? "midnight" : `${x.dayEnd}:00 the next morning`;
  const day = x.day;
  const tasks = day?.tasks.length
    ? day.tasks.map((t, i) => `${i + 1}. ${t.done ? "[done] " : ""}${t.text}`).join("\n")
    : "(none)";
  const qs = x.questions.length ? x.questions.map((q) => questionBlock(q, max)).join("\n\n") : "(none)";
  const mistakes = x.mistakes.length ? x.mistakes.map((q) => questionBlock(q, max)).join("\n\n") : "(none)";
  const upcoming = x.upcoming.length
    ? x.upcoming
        .map(
          (d) =>
            `- ${d.date} (${WEEKDAYS_SHORT[weekday(d.date)]}) · ${d.title ?? "(no title)"} · ${d.kind}${d.hours !== null ? ` · ${d.hours} h` : ""}${d.tasks.length ? `\n  Tasks still to do: ${d.tasks.join("; ")}` : ""}${d.topics.length ? `\n  Questions linked, by topic: ${d.topics.join(", ")}` : ""}`,
        )
        .join("\n")
    : "(none)";

  const plan = x.plan;
  const planText = plan
    ? [
        `MY PLAN: ${plan.name} · ${plan.startsOn} to ${plan.endsOn}${
          x.date >= plan.startsOn && x.date <= plan.endsOn
            ? ` · this is day ${daysBetween(plan.startsOn, x.date) + 1} of ${daysBetween(plan.startsOn, plan.endsOn) + 1}`
            : ""
        }`,
        plan.description ? `What it is for, in my words: ${plan.description}` : "",
        plan.milestones.length
          ? `Milestones ahead:\n${plan.milestones
              .map(
                (m) =>
                  `- ${m.date} · ${m.name} (${m.date === x.date ? "that day" : `in ${daysBetween(x.date, m.date)} days`})${m.note ? ` · ${m.note}` : ""}`,
              )
              .join("\n")}`
          : "",
        x.recent.length
          ? `The days just before:\n${x.recent
              .map((d) => `- ${d.date} · ${d.title ?? "(no title)"} · tasks done: ${d.done} of ${d.tasks}`)
              .join("\n")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "I have no study plan in Orbit right now.";

  return `You are helping me plan ONE day of my studies, hour by hour, as a set of quests. Orbit, my study app, will show your answer as an interactive page: quest cards, each quest's steps with how to tackle them, links, key ideas, flip-card self-checks, its questions as groups on my practice page, and a timeline of the day.

${planText}
Use this to judge what matters most today and how deep to go.

THE DAY: ${formatLong(x.date)} (${x.date}).${isToday && x.now ? ` It is ${x.now} now (India time), so plan from now on.` : ""} My plan's day ends at ${ends}.
${day ? `Plan for the day: ${day.title ?? "(no title)"} · type: ${day.kind}${day.hours !== null ? ` · ${day.hours} hours of study planned` : ""}\n${day.note ? `Note: ${day.note}\n` : ""}` : "This date isn't a day of my study plan, so there are no tasks or questions from the plan.\n"}
TASKS
${tasks}

PRACTICE QUESTIONS LINKED TO THE DAY, in my plan's order. Each starts with a "---" line: id · subject / topic · type · difficulty · marks. Then its text and options${max === Infinity ? "" : " (long texts are cut to fit this message)"}. The answers are left out on purpose.
${qs}

MISTAKES DUE: questions I got wrong before that come back on this day, in the same form.
${mistakes}

THE NEXT DAYS OF MY PLAN (so you can tell me where something that doesn't fit today belongs)
${upcoming}

Everything you need is in this message: you can't open Orbit, and you don't need any file of mine.
IF YOU CAN SEE FILES, though (you work in a folder on my computer, or I attached files here), look for an Orbit export and use it to plan better: the unzipped orbit-backup-YYYY-MM-DD.zip, or any of its files on their own: AGENTS.md (read it first: it says what each file is), study-context.json, mistakes.json, plan.json, questions.json, progress.json. They show how I have done on each topic, my past answers and mistakes, and the whole plan. Start with study-context.json and mistakes.json; progress.json is the whole database and very long, so read only the parts you need. Where a file and this message differ, this message is newer and wins. The files hold answers: never copy one into the routine.
${
  x.current
    ? `
I ALREADY HAVE A ROUTINE FOR THIS DAY (below). Change it the way I ask: keep the quest ids of quests that stay, so my ticks stay with them, and reply with the whole routine again.
\`\`\`json
${JSON.stringify(routineToFile(x.current))}
\`\`\`
`
    : ""
}
${
  x.style.trim()
    ? `HOW I LIKE TO STUDY, in my own words. These are my standing preferences for every routine: where they differ from the defaults in HOW TO PLAN THE DAY and THE TIMELINE below, mine win. They never change the answer's format, the rules about honest links, or the rule never to put an answer anywhere. Don't ask me again about anything they already say.
"""
${x.style.trim()}
"""

`
    : ""
}BEFORE YOU WRITE ANYTHING, ask me in ONE short message:
1. When I start and when I stop (or wake and sleep).
2. What else is fixed that day, with clock times: classes, meetings, meals, travel, exercise.
3. What else I have to do that day that is not in the plan above (Orbit only knows my study plan): other subjects, assignments, work, chores, errands, anything. For each, roughly how long and whether it has a fixed time.
4. How I am feeling: a normal day, a low-energy day, a day to push.
If you can't search the web or read video transcripts here, say so in that same message, so I can move to a chat that can before you plan.
Then wait for my answer. If I say "just plan it", assume a normal day and say what you assumed in "notes".

HOW TO PLAN THE DAY
- Quests are the heart of it. A quest is one main thing to do (usually one topic, or one piece of work outside the plan). Group the tasks and the questions into quests by what they are about. Put the most demanding quest early.
- Break every quest into steps, in the order to do them. A topic usually works well as: learn it (a short video or reading, then the key ideas and self-checks), practise (its questions), explain it out loud to an AI chat (a step with talking points and a "prompt" to copy), then write down only what was new. Adapt this to the task: not every quest needs every step, and work outside the plan gets steps that fit it.
- Every step's "how" says concretely how to tackle it: what to do first, what to watch for, when to move on. Write it for me, not in general.
- STUDY MATERIAL matters most: research it properly, don't just name a famous video. If you can search the web and open videos, do it for every topic of the day. Together, a topic's learning steps cover three layers: the big picture (what it is, why it matters, the intuition), the details (definitions, the method step by step, derivations, edge cases, worked examples) and a little practice (a worked problem or two to try before the questions). Prefer the exact parts of good lectures over whole videos: read each video's transcript (or its chapters) and give the parts to watch, each with "from" and "to" (M:SS or H:MM:SS), usually 5 to 25 minutes each. Several short parts beat one long stretch.
- ONE LINK PER VIDEO, NOT PER PART: the study material is the video itself. When a step uses several parts of the same video, give that video ONCE, with all its parts in its "parts" list, in order; never repeat the same video as several links. Orbit plays it in one player with every part marked on its progress bar and buttons to skip to the next or previous part. Give each video a "title" of your own for the whole of what to watch in it (what it teaches, not the video's file name and not a time range), and a "note" for the video as a whole if useful. Each part has its own "note": what that part covers, which layer it is, and what to do while watching (pause here, try this first).
- OPTIONAL PARTS: a part that is worth watching only if there is time (a tangent, a deeper proof, a recap) gets "optional": true. Orbit shows it in pink, the main parts in yellow, and offers to skip to it. Never put the optional material in a separate link; it is a part of its video.
- VIDEOS ARE REQUIRED: every learning step must have real video links with "parts" ("from" and "to"), at least one and better two or three, and the routine as a whole at least a few. A search link (for example https://www.youtube.com/results?search_query=…) may come IN ADDITION to them, never instead. Articles, notes and book chapters are welcome too: name the section to read in "note".
- Be honest about links: give a video address and its parts' "from" / "to" ONLY if you opened that video and checked the times in its transcript or chapters. Never guess an address or a time. Only if you really can't browse (and told me so before planning): give search links with no "parts", say in each "note" what to look for, and say in "notes" that the links are searches.
- "points": short key ideas (or, for an explain-it-out-loud step, the talking points). "checks": short questions with short answers, to answer before flipping. Both must be correct; keep them to what the day needs.
- "questions": use ids from the lists above, each in the step where it belongs, in a sensible order. EVERY question linked to the day goes in a step: leave none out (unless it belongs to one of THE NEXT DAYS, below). Build the quests around them: together they must cover every question of the day and every topic those questions test. If you have questions.json, you may add a few more ids from it for a topic I am weak on (say which and why in "notes"); never take questions that belong to a later day. You have each question's text: group them by what they really test (a topic label can be wrong), and guess the minutes each needs from its text and type. Never solve them or put an answer anywhere.
- The questions LINKED TO THE DAY in each step become one GROUP on my day's practice page in Orbit, in your order; the groups come in the order of the quests and steps. Give every such step a "group": the group's name, AT MOST ${L.groupWords} WORDS, saying what it drills (for example "Sample variance divisors", "SQL joins", "PCA by hand"); Orbit refuses a longer one. Do not make a catch-all group ("Other", "Mixed", "Rest", "Not in the routine"): every group is about one thing. Mistakes due are not on that page (I practise them from Orbit's mistakes page), so keep them in steps of their own, with no "group", never mixed into a step with the day's questions. So: put a question in ONE step only; order the questions inside a step from warm-up to hardest; split a big set into two steps when they test different things.
- I see questions by their number, never their id. In any text I read ("intro", "about", "how", "points", "notes"), name a question by its place, "question 3 of this step", or by a few words of it, never by its id. Ids go only in "questions".
- A question or task that really belongs to one of THE NEXT DAYS: leave it out and say in "notes" which date it fits and why. I move it myself in Orbit.
- Put the mistakes due into a quest of their own (or into the quest of their topic) unless I say to leave them for another day.
- Tasks marked [done] are already done: don't plan them again.

THE TIMELINE ("schedule")
- From when I start to when I stop. Each work slot points at one quest step ("quest" = its id, "step" = its number, from 1). A long step can be split over several slots.
- Focus blocks of 25 to 50 minutes. A 5 minute break after up to 25 minutes of work, 10 to 15 after longer ones, and a longer break (30 to 45 minutes) after about 2 hours of work.
- My fixed things go in as slots with "kind": "meal" or "event" and a "title". Keep 10 minutes free before every fixed event.
- Breaks are "kind": "break", free time "kind": "free", each with a short "title" (for example "Stand up, water, no screen").
- Write times as HH:MM, in order. After midnight, keep counting ("24:30") or write "00:30": Orbit reads a time earlier than the slot before it as after midnight.
- Every step should have at least one slot. If everything doesn't fit, leave the least important steps out of the timeline and say so in "notes".

YOUR ANSWER is only one JSON object, in one \`\`\`json code block, nothing before or after it:
- "format": "${ROUTINE_FORMAT}", "version": ${ROUTINE_VERSION}, "date": "${x.date}".
- "title" (at most ${L.title} characters) and "intro" (a few sentences: what the day covers and what moved elsewhere).
- "quests": at most ${L.quests}. Each: "id" (short, letters, digits, - or _, unique), "title", optional "about" (why this quest), optional "extra": true for work outside the plan, "steps" (1 to ${L.steps}).
- Each step: "title" (short, like "Learn" or "Practise"), "minutes", "how" (at most ${L.how} characters), and any of "links" (at most ${L.links}, one per video or page: "title" (your own title for what to watch or read in it), "url", optional "note", and for a video "parts" (at most ${L.parts}, in order: "from" and "to" ("12:40" or "1:02:05"), optional "optional": true, "note"; Orbit plays YouTube videos inside the app with every part marked)), "points" (at most ${L.points}), "checks" (at most ${L.checks}: "q", "a"), "questions" (ids), "group" (at most ${L.groupWords} words: the name of its group of the day's questions), "prompt" (text I copy into an AI chat for that step).
- "schedule": the time slots, as above.
- "notes": the choices you made and guesses I should check, each { "title", "body" }.
- All text may use markdown (**bold**, lists, \`code\`) and LaTeX maths ($x^2$). In JSON every backslash is written twice: "$\\\\frac{a}{b}$".

An example of the shape (a different day; make yours from MY day):
\`\`\`json
${JSON.stringify(exampleRoutine(x.date), null, 2)}
\`\`\`
`;
}
