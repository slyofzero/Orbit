# Plans: how they are stored and tracked

This is the plan for study plans. It covers **what is stored**, **when a day counts as done** and **how streaks work**. The tables are in `types/tables/plans/` (one file per table).

## 1. What is stored

| Table | Kind | One row per | Holds |
|---|---|---|---|
| `plans` | content | plan | name, description, `starts_on` → `ends_on`, `is_active` (one at a time) |
| `plan_days` | content | date that has something planned | `on_date`, optional `title` and `note` |
| `plan_tasks` | content | task on a day | `body` (markdown + LaTeX), `position` |
| `plan_day_questions` | content | question linked to a day | `question_id`, `position` |
| `plan_task_ticks` | state | ticked task | `done_at` |
| `plan_question_ticks` | state | linked question that got done | the `answer_id` that did it, `done_at` |
| `plan_day_revisits` | state | day whose Revisit was changed | `revisit_on` (null = off; no row = the default, 3 days later or the days set in Settings), `chosen_at` |
| `question_revisits` | state | mistake given its own Revisit date (a day's `"mistakes"`, §2c) | `revisit_on` (null = off), `chosen_at` |
| `plan_day_pending` | state | earlier undone question put on a day to catch up (§2c) | `question_id`, `position` |
| `plan_day_progress` | state (cache) | plan day | counts, `status`, `done_at` |

- **Content vs state.** Editing or re-importing a plan changes content tables only. Ticks survive edits because they point at a task's ID, never at its position.
- **Rest days take no space.** A date in the plan's range with no `plan_days` row has nothing to do. A 6-month plan with Sundays off is about 156 day rows, not 182.
- **Targets are never a separate number.** A day's task target is `COUNT(plan_tasks)` and its question target is `COUNT(plan_day_questions)`, so they can't disagree with what is linked (v2's bug: 65 of 77 days disagreed).
- **`position` is a REAL.** Inserting between 1 and 2 uses 1.5, so nothing is renumbered.

## 2. When a linked question counts as done

A tick is written automatically, in the same transaction as the answer:

- The question gets a **correct or incorrect** answer (a `question_answers` row). **Skipped doesn't count.**
- The answer is given on **that day's own practice page** (`/practice/day?date=`). `question.record` gets the day and ticks the question on that day only. The date doesn't matter: **past, today and future days all work**.
- **Answers given anywhere else tick nothing**: the Practice tab (topics, programming), mocks, or another day that has the same question. So revision the plan repeats is never marked done by accident.
- The day's practice page shows a question as answered only once it is ticked on that day, so its count matches the day's card.
- **Before 7 Dec 2026** (database version 1) a trigger ticked every linked day up to today, wherever the question was answered, and never a future day. Those ticks stay. The upgrade (and restoring a version-1 backup) also ticks questions answered the date just before their day (`lib/db/earlyTicks.ts`).
- A wrong answer still ticks. The plan tracks "did I do it"; whether you got it right belongs to the stats (`docs/STATS.md`).

## 2b. Mistake log

The Planner's **Mistake log** tab (`/planner?tab=mistakes`, `components/planner/MistakeList.tsx`, `lib/mistakes.ts`, queries `mistakes.*`): one card per plan day with questions still wrong, in three parts (`mistakeSections`): the highlighted **To tackle today** panel (earlier days with mistakes due, overdue first), **Today's mistakes** (today's own day), then a separator and the **Other days**, the soonest revisit first, Off last. A card has the day's Revisit list, **Practise mistakes** and its questions. Day cards (dashboard agenda, planner Practice card and Full plan rows) show the date's mistakes on the catch-up card under the main event (§2c): the day's own mistakes still wrong and those that come back on it (only those whose date is exactly that day, not every overdue mistake, so Edit plan decides what a day drills; `mistakes.sitting` `back`, `&mistakes=back`).

- **What is in a day's log:** questions answered on that day's own page (ticked there) whose **latest counted answer is wrong** (the rule in `docs/STATS.md` §4). Nothing is stored; a question leaves as soon as it is answered right, anywhere.
- **Revisit** is **3 days later by default** (the user can pick 1 to 30 days in **Settings → Study**, setting `revisit_days`; the queries read it from the `settings` table): 3 days after the day, or after the date a question was last ticked on it if that is later (so a day done late still comes back). It can be changed per day: Off, or a date 1 to 30 days later (counted from today once the day is past). Only a changed choice is saved (`plan_day_revisits`). On that date they are due, and its day card counts them too. Only the current date is kept, not earlier ones. Rest days work too, and locked days can be set (the plan itself doesn't change).
- **A question on several days** (plans repeat questions for revision) has **one** Revisit date, and counts once in the totals; the tab lists it on each day's card. The day it was last ticked on decides it, or a day whose Revisit was chosen later than that (`chosen_at`; same time: the later day). Every one of those days' cards shows that date, and choosing another on any of them, past days too, moves it everywhere. If a day's mistakes come back on different dates, its list says "Different dates" with the split under it; choosing a date moves them all.
- **Due** means the Revisit date is today or over and the question is still wrong, each counted once (`mistakes.due`). That is the count on the tab, and one button practises them all (`/practice/day?date=<today>&mistakes=due`). A question stays due until it is right, or its day gets a new date or Off; answering it wrong again keeps it. Nothing is carried over (§5).
- **In the export:** Export progress writes the log out for an AI to plan from, as `mistake_log` in `progress.json` and the same on its own, small, as `mistakes.json` in the zip (`mistakesToFile`, `lib/mistakes.ts`): each question once with its topic, text, days, `revisit_on`, `status` on the export date, times wrong and right; plus counts per day and an `about` text that explains the fields. Change the fields and that text together (AGENTS.md rule 9). Importing ignores it. `plan.json` stays a plain plan file.
- **Practise mistakes** opens `/practice/day?date=<date>&mistakes=1` with that day's own mistakes, unanswered again. The list is fixed when the sitting starts. Answers count in the stats but **tick no day**, so progress and streaks don't change. There is no Reset progress there: it would untick the days the questions came from.

## 2c. Catch-up on a day: mistakes and pending questions (Edit plan's JSON)

A day can hold catch-up work besides its own questions: **mistakes** to redo and **pending** questions left undone on earlier days. Both are set per day in **Manage plan → Edit plan → Change days with JSON** (`"mistakes"` and `"pending"` id lists, §5c; migration 10) and shown on the day as one small **catch-up card** under the main event (`components/plan/DayCatchUp.tsx`, same warm gradient frame as the main event, sized for the planner's narrow side column) with two separate rows, each with its own button and sitting: a **mistakes** row in the warm red (got wrong before, so known: **Redo** opens `&mistakes=back`, or `&mistakes=1` when only the day's own are left, plus **This day's** when both) and a **pending** row in the warm amber (left undone earlier, maybe not studied yet: a bar and **Start**, `&pending=1`). It holds questions only: the Mistake log and Pending tabs are on the "Catch up today" card. Its links add `&from=planner` or `&from=dashboard`, so the sitting's Back returns there.

- **Mistakes on a day** = the mistakes whose Revisit date is that day (§2b). A day's `"mistakes"` list gives each listed question **its own Revisit date** (`question_revisits`), which beats its day's date because it is newer (the same "newest choice decides" rule: `decides` in `lib/db/queries/mistakes.ts` takes it when its `chosen_at` is later than the deciding day's choice and the question's last tick). A mistake that came back on the day and is left out of its list (and out of every other day's list in the file) is turned **off**. A later **Revisit** choice for its day on the Mistake log tab, or a newer tick, decides again. Only a mistake of a day before the listed day can be put on it.
- **Pending on a day** (`plan_day_pending`): questions with a link still unticked on an earlier day. They **stay linked to their own day** and count there only, never on the day they are caught up on (so nothing is counted twice; a question the day links itself can't be on its list). **Start** opens `/practice/day?date=<date>&pending=1` (`catchUp.sitting`); a right or wrong answer there (`question.record` with `catchUp`) ticks the question on every earlier day that links it and hasn't ticked it, so it leaves the Pending tab and its day can turn done (late work counts, §3). The card counts what is left and done (`catchUp.day`; a question no earlier day links any more is left out). A question is on one day's list at most: listing it on another day moves it. One already on a day's list stays on it once done, so the day keeps counting it.
- **Reset progress** is off on the catch-up page, as on the Mistake log's (it would untick the days the questions came from).
- Both tables are in Export progress. A plan import (`plan.import`) skips the two lists with a warning (`CATCH_UP_IGNORED`): they only mean something for an existing plan.

## 3. Day status

`plan_day_progress` keeps four counts per day and derives `status` from them:

| Condition | `status` |
|---|---|
| nothing planned (0 tasks, 0 questions) | `null`: rest day |
| everything done | `done` |
| some done | `partial` |
| nothing done | `incomplete` |

Tasks and questions count equally: 3 tasks + 5 questions = 8 items, and doing 6 of 8 is `partial`.

- Every write that adds or removes a task, link or tick updates the day's row in the same transaction.
- **Deleting one question** (Edit dialog or Manage pack, `manage.removeQuestion`) takes it off every day, ticked or not, so the day's count drops at once and matches its practice page. Its answers stay in the stats. Emptying a bank or removing a pack keeps ticked links, so finished days stay finished.
- **Suspending one question** (`docs/STATS.md`, Suspended questions) takes it out of every day's count the same way, but its links and ticks are kept (`suspended_links`): the day's practice page still shows it, dimmed, and **Bring back** puts them back. Meanwhile it can't be linked to a day: a plan file, Link questions and Edit plan leave it out.
- **Future days are shown as "upcoming".** That comes from comparing `on_date` with today (IST), not from a stored value.
- **Late work still counts.** Finishing Monday on Tuesday makes Monday `done`. `done_at` (and each tick's `done_at`) shows it was late, if a screen wants to show that.
- The whole row can be rebuilt by counting the content and tick tables. The rebuild is needed after an import or if the row is ever suspected to be wrong.

## 3b. A day ends at 3 AM, not midnight

People who work late can still finish their day. **The plan's day runs until 3 AM IST the next morning** (`DAY_ENDS_AT`, `lib/dates.ts`). The user can pick another hour in **Settings → Study** (setting `day_ends_at`, `lib/settings.ts`): midnight up to 5 AM. The app frame sets it (`setDayEnd`) before any page renders and starts the page again when it changes; the worker reads the setting itself where it needs today (the backup's mistake log). Below, "3 AM" means that hour. At 1 AM on Wednesday it is still Tuesday for the plan: Tuesday is "Today", it can still reach 70% for the streak, and it only becomes pending at 3 AM.

- **One rule, one place.** Every screen that needs the plan's "today" gets it from `planClock()` / `planToday()` (`lib/dates.ts`), never from `todayIST()`: dashboard, Planner, Manage plan, Edit plan, day practice, Practice topics, the companion and the mistake log in a backup. Queries take `today` as a parameter, so streaks, pending, mistakes due and "upcoming" all follow.
- **The hour keeps counting** from the plan day's own midnight: 1 AM the next morning is hour 25. So "today after 9 AM" stays locked through the late hours (`dayLock`; the hour can be changed in **Settings → Study**, setting `lock_hour`: 6 AM to 11 PM, or never, when only past days lock; the worker's plan-edit checks read the setting themselves), and the calendar day after midnight stays a future day until 3 AM.
- **What stays on calendar days:** times and dates of events (when an answer was given, when a backup was saved, the backup's file name), the Stats page and the dashboard's "Last 7 days" chart. An answer given at 1 AM is still dated that calendar day there, but it ticks the plan day whose page it was given on (§2).
- **The Planner's day clock** (`components/planner/DayClock.tsx`, rules in `lib/dayClock.ts`) sits at the top of the Days tab's side column, always today's whatever day is open: time left until 3 AM, how much of today is done (a bar with a tick at 70%), and one line towards the next goal: the 70% that keeps the streak, then the full day. Amber "Extra hours" after midnight, red in the last hour. At 3 AM it moves the page to the new day. When today has nothing planned it says so. A **Time left | Pomodoro** switch in its corner turns it into a Pomodoro clock (`components/planner/Pomodoro.tsx`, rules `lib/pomodoro.ts`): a stack of rounds, each a focus and a break, run in turn; it stops after the last round's focus (that break isn't played), then **Start again**. The gear beside the time sets the stack: the same focus, break and number of rounds, or each round its own (1–12 rounds, focus 1–180 min, break 1–60 min; default 4 × 25 · 5); saving starts over at round 1. Start / Pause, start again, skip. The choice and the session are kept in the browser (`localStorage` `orbit.planner.clockMode`, `orbit.pomodoro`, shared live with other tabs), so a reload carries on. When a phase ends: a chime, a toast, and the next phase waits paused. A running session shows as a pill on the Time left side.

## 4. Streaks

Streaks are **computed when read, never stored.** "Current streak" changes when the day ends (3 AM, §3b) without any write happening, so a stored number would go stale.

**Current streak:** walk back from today through the active plan's `plan_day_progress`, newest first:

1. **Today** counts +1 once at least 70% of it is done. Until then, skip it; today never ends a streak before it is over.
2. **Rest days** (no row, or `status` null) are skipped. A planned day off doesn't break a streak.
3. **A day with at least 70% done** adds 1 (`STREAK_PART`, `lib/runway.ts`; tasks and questions count equally, §3). Its status can still be `partial`, and what is left stays in Pending. Before 8 Dec 2026 only `done` days counted.
4. Anything less **ends the streak.**

**The dashboard's day track** colours each past day by the same share, from red (0%) through yellow to green, fully green from 90% (`GREEN_PART`). Exam days and rest days are grey.

**Best streak:** the same rule run over every past day of the plan, keeping the longest run.

**Cost:** one indexed read of `(plan_id, on_date)` of at most a few hundred small rows, which is under a millisecond. Nothing to keep in sync.

## 5. Pending work stays on its own day

Unfinished work is **never moved**. A task or linked question that isn't done by the end of its day stays on that day, unticked, and the day stays `missed` until it is done. There is no carry-over: nothing is written when a day ends, and no later day gets extra work. (Until 30 Nov 2026 Orbit spread unfinished work over the next 3 planned days as "bonus work" in a `plan_bonus` table. The owner dropped it: the same work kept reappearing on later days.)

**The Planner's Pending tab** (`/planner?tab=pending`, `components/planner/PendingList.tsx`) is where it is caught up. It replaced the old "Missed" tab.
- **What counts as pending:** every task without a tick and every linked question without a tick on a planned day **before today** (the plan's today, which ends at 3 AM IST, §3b). Today's work isn't pending yet. Exam days never count (as in `dayState`).
- **Mistakes aren't pending work:** they have their own tab (§2b) and don't change a day's status or the streak.
- **The count on the tab** is the number of pending items: `pendingCount` in `lib/planner.ts`, worked out from `planner.days` (each missed day's totals minus what is done), so it shows without opening the tab.
- **The list** comes from `planner.pending` (`lib/db/queries/planner.ts`): one card per past day with something left, oldest first, holding only what is still undone. Its items always add up to `pendingCount` (tested).
- **Ticking a task** there saves it (`plan.tickTask`) and takes it off the list, with Undo on the toast. Once everything on it is done, the day turns `done` (late work still counts, §3), so it leaves the tab and counts toward streaks again.
- **Questions** are listed (id, topic, start of the text, first 5) with **Practise these questions**, which opens that day's practice page (`/practice/day?date=<date>`, `question.day`). Answering one ticks its link on that day, past and future days included (§2), so it leaves the list.

**Old data.** Plan files exported before the change may hold a day's `"bonus"` list and the plan's `"carried_before"`. `parsePlanFile` reads past both, skips them and adds one warning (AGENTS.md rule 3). Backups that hold a `plan_bonus` table or a `plans.carried_before` column still restore: `RETIRED_TABLES` and `RETIRED_COLUMNS` in `lib/backup.ts` skip them, and an export from a browser database made before the change leaves them out. Such a database still has the empty, unused table and column; nothing reads them, so there is no need to clear site data.

## 5b. The plan file (import)

Plans arrive as one JSON file, usually written by an AI chat from the prompt on the dashboard's welcome screen. The format is `"format": "orbit-plan"`, version 1, and it maps straight onto the plan tables:

- **Rules and checks:** `lib/planFile.ts` (`parsePlanFile`). Every rule refuses with a plain-English message naming the field (AGENTS.md rule 5). The `plan.import` query checks the file again inside the worker and writes everything in one transaction, so nothing unchecked is ever saved.
- **The AI prompt:** `lib/prompts/planPrompt.ts`. It asks the user about goal, dates, free time and topics first, then writes the file. Its example must pass the importer (`bun run check`), so **change both together** (rule 9).
- **Shape:** `name`, optional `description`, `starts_on` / `ends_on` (default: first / last day), `milestones` (`name`, `short`, `date`, `note`) and `days`. A day is one `date` or a range `from` / `to` with optional `weekdays` (`"mon"`…`"sun"`), plus `title`, `kind`, `hours`, `tasks`, `note` and `questions` (question ids). An older export's `bonus` and `carried_before` are skipped with a warning (§5).
- **Overlaps:** a single `date` beats any range; a later range beats an earlier one. Dates with no entry are rest days.
- **Forgiving where it's safe:** a missing `format` is only a warning; ``` fences around the JSON are removed; LaTeX backslashes that JSON broke (`rac` read as a form feed) are put back, with a warning.
- **Question links** whose ids aren't in the question bank yet are left out, with a warning (load the pack first to keep them).
- **v1 files** use a different shape (numbered weekdays, `phases`, `links`, a `questions` target count). They need their own converter (rule 3); not built yet.

## 5c. Linking questions to days (Manage plan)

- **Link questions** hands an AI chat the plan's open days (date, kind, hours, title, tasks), the topics with the user's ratings and every practice question (id, topic, type, marks, difficulty, tags, start of the text): `lib/planLinks.ts` `linkPrompt`. Past `PROMPT_LIMIT` characters it offers two files instead (`linkFiles`).
- **The reply** is `{ "days": [ { "date": "YYYY-MM-DD", "questions": ["question id", …] } ] }` (v1's `"practice"` is read too). `parseLinks` drops unknown ids, mock-only questions, dates outside the plan and locked days, each with a warning; nothing usable refuses. The prompt, the files and the checker change together (AGENTS.md rule 9).
- **Applying** replaces the links of every open day (an open day the reply leaves out loses its links). A link that stays is updated in place, so its tick survives.
- **Locked days** (`lib/dashboard.ts` `dayLock`: past days, and today after 9 AM IST) are never changed by Link, Unlink or Edit plan.
- v1 also linked a **mock test** and a short **note** per day; there is no column for either yet (§6), so the reply doesn't carry them.
- **Change days with JSON** (Edit plan, `lib/prompts/patchPrompt.ts`, `plan.checkPatch` / `plan.applyPatch`) changes the links of single days. The prompt shows each open day's linked ids as `"questions"`. A day the reply lists **without** `"questions"` keeps its links; **with** it, the day links exactly that list (add an id to link it, leave one out to unlink it, `[]` unlinks all, move = take it out of one day and put it in another). A link that stays keeps its tick. Ids not in the practice bank are named in a warning at the check step and left out. Before Apply, the screen lists each day whose links change (added / unlinked); the toast repeats the totals. The same file can carry a day's `"mistakes"` and `"pending"` lists (§2c), which work like `"questions"` (left out = kept, written = exactly that list). The prompt shows each open day's current lists, the Mistake log (`mistakePool`: id, topic, day got wrong, Revisit date) and the questions undone on past days (`pendingPool`); ids that can't go on a day are left out with a warning naming them (`catchUpWarning`, `lib/planEdit.ts`), and the preview lists each day whose lists change (`catchUpLine`).

## 5d. Milestones and Unlink this day (dashboard, planner)

- **Milestones** (`milestones`, the dates the plan counts down to) are added, edited and removed on the dashboard (`milestone.*`, `lib/db/queries/milestones.ts`; checks in `lib/milestones.ts`, using the plan file's limits so they export and import back). Editing keeps the short calendar label while the name stays the same and drops it when the name changes.
- **Undo.** Every milestone write returns what it replaced; the toast's Undo hands it back (`milestone.undo`, `milestone.restoreAll`), same ids. Rows put back are checked again first.
- **Reset milestones.** `plan.import` keeps the file's own milestones in `plans.original_milestones` (JSON); `milestone.reset` replaces the plan's milestones with them (with Undo). A plan loaded before this column existed has none kept, and Reset says so.
- **Unlink this day** (planner, open days only): `plan.unlinkDay` removes one day's links and returns them with their ticks; Undo (`plan.relinkDay`) puts both back, skipping questions or answers deleted since. Locked days are refused by both.
- **Your name** for the greeting is the `name` setting (`settings` table, `lib/settings.ts`).

## 5e. Planning with an AI agent (the export zip)

Export progress (and the daily backup) also writes two files for AI chats and agents, so nobody has to feed them `progress.json` (the whole database, far too long):

- **`study-context.json`** (`lib/studyContext.ts` `studyContextToFile`, data from `lib/db/queries/studyContext.ts`, read inside `backup.export`): `as_of` (the plan's today, the time, the day's end, the lock hour and the first date that can change), `plan` with milestones, `summary` (days done / missed, streak, pending, mistakes due), `today`, `pending`, `mistakes`, every day with its tasks and linked questions (`done_on`: the plan day each was done, so late catch-up shows; questions also carry the answer that ticked them), `activity` (per plan day: answers right / wrong / skipped, minutes, answers in mocks, tasks ticked), `topics` (rating, accuracy, skips, minutes per question), `mocks` (latest scores) and the practice bank (status, counts with skips, linked dates, the start of the text). `as_of` also carries `revisit_days`; `summary` the current and best streak (`bestStreak`, `lib/runway.ts`). Written one line per list item (`contextText`), so an agent can grep an id or a date. Left out with neither a plan nor a question.
- **`AGENTS.md`** (`agentGuide`): what each file in the zip is for (start with `study-context.json`; never load `progress.json` whole), a table of what the context file leaves out with the `progress.json` table and columns that hold it (`LEFT_OUT`; the check makes sure each exists), how to pull one table out (jq / Python), the app's rules (day end, locked days, pending stays put, streak, revisits) and how to hand changes back: a day patch for **Edit plan → Change days with JSON** (§5c, `parseDayPatch`), whose `"questions"` set a day's links in order.
- A product feature (AGENTS.md rule 9): change the fields, the `about` text and the guide together; `scripts/checks/studyContext.ts` checks the guide's example passes `parseDayPatch`. Export only: nothing imports these files.

## 5f. Day routines (the Planner's Routine view)

A routine is one day broken into **quests** and a **timeline**, written by an AI chat and pasted into Orbit. The plan says *what* a day holds; the routine says *how* to get through it, hour by hour. **Day** (the plan's own view) stays the default; a routine is made day by day.

- **Where.** Planner → Days tab → the **Day | Routine** switch at the right end of the tabs row (the choice is kept in the browser: `localStorage` `orbit.planner.dayView`, not in the address, since a new query string remounts the page and would drop the picked day). `components/routine/RoutineView.tsx`. In Routine, a button beside the switch hides the side panel (the clock and the timeline) so the routine takes the full width (`orbit.planner.routineSide`).
- **Making one.** A day without a routine shows how: copy the prompt (`lib/prompts/routinePrompt.ts`, data from `routine.promptData`: the plan's name, description, the day's place in it, the milestones ahead and the 3 plan days before (tasks done); the plan day's tasks with ticks; its linked questions and the mistakes due by that date (`dueMistakes`, `lib/db/queries/mistakes.ts`), each with its **whole text and options** (never the answer), its last answer and whether it has a picture; the next 5 plan days with their open tasks and topics; the time now when the date is today; the day's end). The prompt holds everything, so it works in a plain web chat; if it would pass `PROMPT_LIMIT`, question texts are cut step by step, paste the reply or drop the file, preview, save. It asks the AI to research the study material properly (big picture, details, a little practice) and to give the exact part of each video to watch, checked in its transcript, never guessed. Real videos with `from` / `to` are required (at least one per learning step); search links may come only in addition, unless the AI can't browse, which it must say before planning. It must put **every** question linked to the day in a step, so the quests cover all of the day's questions and topics; `routine.check` warns about any it left out. **Study style** (a button in the Planner's header, above the week strip; a dialog, `components/routine/RoutineStyle.tsx`) keeps how videos in Orbit start (speed, captions on or off, caption size: settings `video_speed`, `video_captions`, `video_caption_size`, read by `videoDefaults` in `lib/video.ts`) and the user's own words on how to build a routine (sources, techniques, session lengths…) as the setting `routine_style` (at most 3000 characters, in the backup); every prompt carries it as HOW I LIKE TO STUDY, which wins over the prompt's defaults but never over the format, the honest-links rule or the no-answers rule. The prompt tells the AI to ask first when the user starts and stops, what is fixed that day, what else they want to do and how they feel. **Plan again** opens the same steps in a dialog; the prompt then carries the saved routine, so the AI changes it rather than starting over.
- **The file** (`orbit-routine`, `lib/routineFile.ts`): a title and intro; quests (id, title, about, `extra` for work outside the plan), each with 1 to 12 steps (title, minutes, **how to tackle it**, links with a title for the whole video and its `parts` (each `from`, optional `to`, M:SS or H:MM:SS, `optional: true` for a part worth watching but skippable, and its own note; the old link-level `from` / `to` still reads as one part). One link per video: links to the same YouTube video in a step are merged into one (`mergeVideos`; saved routines too, `readSavedRoutine`). A YouTube video plays inside the step in Orbit's own player, `VideoClip`: it starts at the first part, marks every part on the bar (main yellow, optional pink), keeps playing past a part's end with a notice offering the next or optional part, and has Previous / Next part; the step lists the parts to jump to. Other links open in a new tab at the first part's `from`, `linkAt`) and a note on what to watch, key points, self-checks `{q, a}`, question ids, a prompt to copy); an optional `schedule` of time slots (work slots point at a quest's step, numbered from 1 in the file; others are break / meal / event / free); `notes` (the AI's choices and guesses). Times are HH:MM; a time earlier than the slot before it is read as after midnight (kept counting past 24:00). Refused with plain errors (and **Copy how to fix this**, `lib/importFix.ts` kind `routine`); question ids not in the bank are dropped with a warning; overlapping slots, steps with no slot and a file made for another date warn. The prompt, the checker, the fix-it schema and their example change together (AGENTS.md rule 9; `scripts/checks/routine.ts`, `importFix.ts`).
- **Stored** per date, not per plan day (migration 8): `day_routines` (the checked routine as JSON) and `day_routine_ticks` (`<quest id>:<step index>`). Any date works, with or without a plan, and a routine stays when the plan is replaced. Planning again keeps the ticks of steps still there (same quest id and step number) and drops the rest. Remove has Undo (`routine.restore`). Both tables are in Export progress.
- **Questions.** A step doesn't list its questions: it shows their counts (latest answer **since the routine's date began**, any screen, so an answer from weeks ago doesn't show as done) and buttons. The day's practice page groups **only the day's own linked questions**: when a date has a routine, `question.day` puts them in the routine's order, one group per step, named by the step's `"group"` (at most 4 words, checked on import; routines saved before it show "Quest · Step") (`routineGroups`, `lib/routineFile.ts`; a question two steps name goes in the first; steps with none of the day's questions have no group), then the day's questions no step names as "Not in the routine". The palette shows the groups as titled runs, numbered straight through (`QuestionPalette` `groups`), and the group is named above the question. **Practise these** opens that page on the step's group (`/practice/day?date=<date>&group=<quest id>:<step index>`, on its first question not answered yet). Questions a step names that the day doesn't link (mistakes due, extras; `linked` in `routine.get`) aren't on that page: the step offers **Mistakes due** (`&mistakes=due`) instead. The prompt tells the AI all this: mistakes due in steps of their own with no group, a group name of at most 4 words that says what it drills and no catch-all group, questions named by number, never id.
- **Ticks** on steps change nothing else: no plan ticks, no streak, no stats.

## 6. Not in this design yet (add with a migration when needed)

- **Phases** (the v1 coloured stretches). Milestones exist now (§5d).
- **Day kinds** (study / light / mock…) and a mock test linked to a day.
- **Topics per day.** These can be derived from the linked questions' `topic_id`.
