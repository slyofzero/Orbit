<div align="center">

# Orbit

**A personal, exam-agnostic study hub that lives entirely in your browser.**

Day-by-day planner · topic-wise practice · mock tests that copy a real exam screen · mistake log · rich statistics

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![SQLite WASM](https://img.shields.io/badge/SQLite-WASM%20%2B%20OPFS-003b57?logo=sqlite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-runtime-f9f1e1?logo=bun&logoColor=black)
![Hosting](https://img.shields.io/badge/Vercel-free%20tier-000?logo=vercel)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Features](#features) · [Bring your own data](#bring-your-own-data) · [Developing](#developing) · [Docs](#docs)

</div>

---

## Why Orbit

- **Your data never leaves the browser.** No account, no server database, no login. Everything is stored in SQLite inside the browser (OPFS), one file per profile.
- **Nothing is built in.** You upload your own study plan and your own question pack, usually written for you by an AI chat from a prompt Orbit hands you. It works for any exam or course.
- **Free to host.** Static pages and client-side code on Vercel's free plan. No paid APIs, no backend.

> [!NOTE]
> Orbit started as a GATE DA prep tool and was rebuilt to be exam-agnostic. The old localStorage app lives in git history; old v2 exports and localStorage data still import.

## Quick start

```bash
bun install
bun run dev        # http://localhost:3000
```

Then, in the app:

1. **Load a plan** (or press *Skip for now*): copy the AI prompt, paste it into any AI chat, save its reply as a `.json` file, drop it on the page, press **Launch**.
2. **Load a question pack** on `/practice`: same flow, one prompt for practice questions, programming questions and mock tests.
3. Study. Tick tasks, practise, sit mocks, review mistakes, watch the stats.

<details>
<summary><b>Want to try it without writing anything?</b></summary>

<br>

- A sample question pack is in [`samples/questions/sample-full-pack.json`](samples/questions/sample-full-pack.json) (32 practice questions, 7 programming questions, 2 mocks). In dev mode the Topics tab has a button that imports it.
- In dev mode, http://localhost:3000/dev/db has **Load a sample plan**.

</details>

## How it works

```mermaid
flowchart LR
    subgraph Tabs["Browser tabs (any number)"]
        UI1["Screens<br/>useQuery / useMutation"]
        UI2["Another tab"]
    end
    subgraph Worker["Web Worker (leader tab)"]
        Q["Named queries<br/>lib/db/queries/*"]
        DB[("SQLite WASM<br/>OPFS opfs-sahpool")]
    end
    AI["Any AI chat"] -- "plan / question JSON" --> UI1
    UI1 -- "query name + args" --> Q
    UI2 -- "via the leader" --> Q
    Q --> DB
    DB -- "change tracking" --> UI1
    DB -- "change tracking" --> UI2
    UI1 -- "zip backup" --> Disk["Your disk"]
```

- The UI thread **never touches the database.** Screens ask for a query by name; SQL lives only in [`lib/db/queries/`](lib/db/queries/).
- One tab leads and owns the worker; other tabs go through it, so every tab sees the same data live.
- The schema is [`db/schema.sql`](db/schema.sql); every change since is a migration in [`db/migrations/`](db/migrations/).
- Every list has a `LIMIT`; every write is one transaction.

## Features

<details open>
<summary><b>Dashboard</b>: where you stand today</summary>

<br>

- Greeting, shuffled quote banner and a hero **runway**: countdown, a day track coloured by how much each day got done, milestone flags, today's ring and your streak (a day counts from 70% done).
- Calendar and agenda, last 7 days, mock scores, weakest topics, milestones (add, edit, reset, with Undo), and settings & backup.
- A setup guide while the plan or question pack is still missing.

</details>

<details>
<summary><b>Planner</b>: the plan, day by day</summary>

<br>

- **Days**: a week strip, the open day's tasks (tick one or tick all), its linked questions, a **day clock** counting down to the end of the study day (3 AM by default, so late nights still count), and a *Catch up today* card.
- **Full plan** by month and week. **Pending**: what is still undone on past days. **Mistake log**: questions you got wrong, each with a Revisit date, split into *To tackle today*, *Today's mistakes* and *Other days*.
- **Manage plan**: every task in a filterable table; link questions to days with an AI prompt; unlink, export, upload a new plan, or edit days one by one or with JSON. Past days and today after the lock hour are never changed.

</details>

<details>
<summary><b>Practice</b>: topics, programming, mocks, bookmarks</summary>

<br>

- **Topics**: subjects that open into topic rows, each its own progress bar; search, filters and ratings. A practice sitting shows one question at a time with a palette, keeps every attempt, and resumes where you left off. Arrow keys move between questions.
- **Programming**: a code editor beside the statement, self-marked.
- **Mocks**: a full exam screen with instructions, timer, *Save & Next* / *Mark for review*, full-screen mode with a warning on exit, then a full review. Short subject, topic, weak-area and quick tests are built on the fly.
- **Bookmarks**: a ribbon on every question, with an optional note.
- Question types: single choice (`mcq`), multiple choice (`msq`), numeric (`nat`), text (`str`) and `code`. Every piece of text renders **Markdown + LaTeX**, and questions can carry pictures.
- Edit, suspend (with a reason) or delete any question from the screen you are on.

</details>

<details>
<summary><b>Manage pack</b>: the question bank</summary>

<br>

- Banks for Practice, Programming, Mock-only and Suspended questions; search, filter, edit with the importer's own checks, add pictures with a size slider.
- Mock tests: sections and questions in exam order, reorder, rename, add or remove.
- Topics: rename, rate, add, delete unused. Upload: packs table and the AI prompts.
- Export the whole bank (pictures included) as one file that imports back.

</details>

<details>
<summary><b>Statistics</b></summary>

<br>

- **Overview**: totals, time on questions, mastered count, last 14 days, strongest and weakest topics, subjects right / wrong.
- **Subjects & topics**: sortable tables with accuracy, strength and time.
- **Questions**: every question you have seen, sorted in SQL, each with its full history (every sitting, time, practice or mock).

</details>

<details>
<summary><b>Backup and safety</b></summary>

<br>

- **Export progress** downloads a zip: the full backup plus the questions, the plan and the mistake log as separate files (handy for an AI to read).
- **Daily backup** (Chrome / Edge): pick a folder once and the first visit each day saves the zip there.
- Restore from the zip's `progress.json` or an older backup. **Start fresh** wipes everything.

> [!CAUTION]
> **Start fresh**, **Clear stats**, **Delete pack** and clearing site data in the browser delete your local data for good. Export progress first.

</details>

<details>
<summary><b>The look</b>: cosmos, glass and study buddies</summary>

<br>

- A 3D solar system on the home and onboarding pages, ambient stars behind every page, and 15 **cosmic events** (northern lights, a total eclipse, galaxies merging, a rocket to orbit…) drawn in three.js.
- Translucent glass UI in light and dark themes, built only from shared components with theme tokens.
- 8 **study buddies** in the side rail, each with its own scene (neon Tokyo, a coral reef, a haunted mansion…), lines, sleep hours and reactions to cosmic events.
- A Settings dialog for theme, cosmic events, stars, the buddy, your name, when the day ends and when today's plan locks.

</details>

## Bring your own data

Orbit reads two JSON formats. You rarely write them by hand: every upload screen has a **Copy AI prompt** button that asks you a few questions and then writes the file. Imports are checked first and refused with plain-English errors; nothing unchecked is ever saved.

<details>
<summary><b>Plan file</b> (<code>"format": "orbit-plan"</code>)</summary>

<br>

```json
{
  "format": "orbit-plan",
  "version": 1,
  "name": "Linear algebra in 8 weeks",
  "starts_on": "2027-01-04",
  "milestones": [{ "name": "Mock 1", "short": "M1", "date": "2027-02-01" }],
  "days": [
    { "from": "2027-01-04", "to": "2027-01-31", "weekdays": ["mon", "wed", "fri"],
      "title": "Eigenvalues", "kind": "study", "hours": 3,
      "tasks": ["Read chapter 5", "20 practice questions"] },
    { "date": "2027-02-01", "title": "Mock 1", "kind": "mock", "questions": ["la-1", "la-3"] }
  ]
}
```

A single `date` beats a range; a later range beats an earlier one; dates with no entry are rest days. Full rules: [docs/PLANS.md](docs/PLANS.md) §5b.

</details>

<details>
<summary><b>Question file</b> (<code>"format": "orbit-questions"</code>)</summary>

<br>

```json
{
  "format": "orbit-questions",
  "version": 1,
  "name": "Maths practice",
  "questions": [
    {
      "id": "la-3",
      "subject": "Linear Algebra",
      "topic": "Eigenvalues",
      "type": "mcq",
      "difficulty": "medium",
      "marks": 2,
      "negative_marks": 0.66,
      "text": "A $2\\times2$ matrix has trace $5$ and determinant $6$. Its eigenvalues are:",
      "options": ["$1$ and $6$", "$2$ and $3$", "$-2$ and $-3$", "$5$ and $1$"],
      "answer": "B",
      "explanation": "They add up to the trace and multiply to the determinant."
    }
  ],
  "mocks": []
}
```

Subjects, topics and tags are matched by name; repeated questions are skipped; pictures travel inside the file. Full example: [`samples/questions/sample-topics.json`](samples/questions/sample-topics.json). Rules: [`lib/questionFile.ts`](lib/questionFile.ts).

</details>

## Developing

| Command | What it does |
|---|---|
| `bun run dev` | Dev server on http://localhost:3000 |
| `bunx tsc --noEmit` | Type check (must be clean) |
| `bun run check` | Logic test suite in [`scripts/checks/`](scripts/checks/), must print `ALL OK` |
| `bun run format` / `format:check` | Prettier (120 columns, double quotes) |
| `bun run build` / `start` | Production build |

**Dev-only pages** (404 in production):

| Page | What you see |
|---|---|
| [`/dev/components`](http://localhost:3000/dev/components) | Every shared UI and question component, live, in both themes |
| [`/dev/db`](http://localhost:3000/dev/db) | The database worker live: connection, table counts, sample writes. Open it in two tabs to see them share one database |
| [`/dev/animations`](http://localhost:3000/dev/animations) | Every cosmic event with pause, scrub, speed and loop |
| [`/dev/logos`](http://localhost:3000/dev/logos) | The logo marks at every size |

<details>
<summary><b>Project layout</b></summary>

<br>

```text
app/              Next.js routes: (welcome) home + onboarding, (app) the study hub, dev/ tools
components/
  ui/             shared components (Button, Table, Dialog, Tabs…); screens use only these
  question/       question frame, options, palette, code editor
  dashboard/ planner/ practice/ manage/ stats/ settings/
  background/     ambient stars and cosmic events (three.js)
  companion/      study buddies and their scenes
lib/              pure logic (tested), db client, prompts handed to AI chats
lib/db/queries/   the only place SQL lives, one file per area
db/               schema.sql and migrations/
types/tables/     one TS type per table
styles/           site.css (theme tokens, utilities) and animations/
scripts/checks/   the logic test suite
samples/          sample question packs
docs/             design docs (below)
```

</details>

<details>
<summary><b>House rules for contributors</b></summary>

<br>

- Nothing in Orbit is specific to one exam: no exam-only wording, logic or prompts.
- Storage follows [docs/STORAGE.md](docs/STORAGE.md). Schema changes are new migrations; never edit a shipped one. Never break saved data.
- Pure logic goes in `lib/` with a test in `scripts/checks/`.
- All user-visible text renders as Markdown + LaTeX (`<Rich>` or `txt()`).
- Dates are plain `YYYY-MM-DD` strings in IST.
- Tailwind v4 with Orbit's theme tokens only; screens are built from `components/ui`. No system emojis in the UI.
- Imports always use the `@/` alias.
- If you change a data format, update every AI prompt that describes it.

Full list: [AGENTS.md](AGENTS.md).

</details>

## Docs

| Doc | Read it before… |
|---|---|
| [AGENTS.md](AGENTS.md) | anything: the rules that always apply |
| [docs/HANDOFF.md](docs/HANDOFF.md) | picking up work: what is done, what is next, gotchas |
| [docs/STORAGE.md](docs/STORAGE.md) | touching the database, worker, backups |
| [docs/STATS.md](docs/STATS.md) | recording answers or showing statistics |
| [docs/PLANS.md](docs/PLANS.md) | plans, the plan file, day progress, streaks |
| [docs/COMPONENTS.md](docs/COMPONENTS.md) | building or changing any screen |
