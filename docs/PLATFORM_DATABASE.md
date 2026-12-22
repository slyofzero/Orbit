# The platform database

The database for Orbit as **several apps in one shell** (exam first; documents, assignments… later). **The app runs on it** (branch `new-database`, 22 Dec 2026). The first database, `db/schema.sql` + `db/migrations/` (`docs/STORAGE.md`), is only used to read old data and backups.

| What | Where |
| --- | --- |
| Shared core: apps, items, tags, files, links, plans, tasks, routines, settings | `db/platform/core.sql`, `types/platform/core.ts` |
| Exam app: subjects, questions, mocks, answers, practice sets | `db/platform/exam.sql`, `types/platform/exam.ts` |
| Moving today's data in | `lib/platform/moveData.ts` |
| Proving nothing was lost | `lib/platform/compareData.ts` |
| Tests | `scripts/checks/platform.ts`, and the whole app on it in `scripts/checks/flows/` |

## Filling it from a backup

`bun run db:fill` reads the newest `orbit-backup-*` folder or zip next to the repo and saves `db/local/orbit.sqlite`. Another export or output: `bun run db:fill <folder | .zip | progress.json> [output]`. The export is only read.

1. The export is restored in memory with the app's own code, so old versions are checked and repaired as usual.
2. `moveData` copies it into the new tables. `routines.json` fills the day routines when `progress.json` leaves them out.
3. `compareData` compares every row of both databases, and the file is saved only if all match.

`db/local/` holds personal data and is gitignored. Never commit it.

## The rules

- **An app refers to the core and to its own tables only.** The core never names an app's table.
- **One database, not one per app**, so one backup holds everything and Today can read every app at once.
- **An item** is anything that can be found, tagged, linked, planned or have files: a mock, a question bank, later a paper or an assignment. Its name and dates are in `items`; the rest is in the app's own table under the same id. Questions are not items: there are thousands.
- **Today and the planner read only `v_tasks`.** An app with its own kind of work puts a task there and keeps `task_steps` up to date with triggers ("12 of 20"). Such a task is done when its steps are; it can't be ticked by hand.
- **One active plan per app.** A task can also have no plan, or no date.
- **Ids are text and never counters**, so two devices can't make the same one. `stableId` names moved rows, so moving the same backup twice gives the same ids. A plan's day is `(plan_id, on_date)`.

## Where today's tables went

| Today | Platform |
| --- | --- |
| `packs` | `items` (kind `bank`) + `question_banks` |
| `mocks` | `items` (kind `mock`) + `mocks` |
| `images` | `files` (any type of file) |
| `questions.suspended_*`, `bookmark*` | `question_suspensions`, `question_bookmarks` |
| `plan_days.kind` | `plan_day_kinds` (exam only) |
| `plan_tasks`, `plan_task_ticks` | `tasks`, `task_ticks` |
| `plan_day_questions`, its groups | one `practice_sets` task per group, `practice_set_questions` |
| `plan_question_ticks` | `practice_set_ticks` |
| everything else | the same, with text ids and `(plan_id, on_date)` instead of `day_id` |

## Adding an app

Write `db/platform/<app>.sql`: its `apps` row, its `item_kinds`, its tables (ids that reference `items(id)`), and triggers for `task_steps` if its tasks have steps. Add its types in `types/platform/<app>.ts` and load it in `platformDb` (`scripts/checks/helpers.ts`), after `core.sql`.

## How the app uses it

- **Opening** (`lib/platform/open.ts`): the worker opens `/orbit-<profile>-platform.sqlite3`. A new file gets the schema and, in the same transaction, everything in the browser's first database (`/orbit-<profile>.sqlite3`), compared row by row. If anything differs, nothing is saved and an error shows. The first file is only read (after its own migrations) and is never deleted, so an older Orbit still opens it, without what was done since. Its restore points are not moved.
- **Reading**: queries read the views at the end of `exam.sql` (`v_days`, `v_day_questions`, `v_questions`…), which put the exam's data back together. A plan day's id there is `plan_id@on_date`. Join `questions` itself when suspended or bookmarked doesn't matter: a `LEFT JOIN v_questions` reads the whole bank.
- **Writing**: through the helpers in `lib/db/queries/rows.ts` where one thing spans several tables (a mock and its item, a day's sets and their ticks). A query's `tables` list names the real tables, never a view.
- **Loading a lot at once** (import, rollback, the first move): inside `bulkLoad` (`lib/platform/bulk.ts`), which works the counts out once at the end.
- **Backups keep their format.** `progress.json` still has the first database's tables (`schema_version` 14; `oldTables.ts` writes them), because the owner's planning tools and older Orbits read it. An import goes the other way: into an old database in memory (`oldRestore.ts`), then `moveData`. So `db/schema.sql` and `db/migrations/` are still needed; they no longer change.
- **Restore points** hold the new tables as they are (`orbit-copy`), not a backup.

## Still to do

- Data of new apps must be added to the export when the first one is built: today's format only has room for the exam app.
- A size limit for files, or daily backups grow with every PDF.
- Changes to these tables after this ships need migrations of their own; `PLATFORM_VERSION` 1 has none yet.
