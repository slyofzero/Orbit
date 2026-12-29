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
- The schema is [`db/platform/`](db/platform/); future table changes go in [`lib/platform/upgrade.ts`](lib/platform/upgrade.ts) (the old [`db/schema.sql`](db/schema.sql) and `db/migrations/` are kept to read legacy backups).
- Every list has a `LIMIT`; every write is one transaction.

## Features

<details open>
<summary><b>Today</b> (<code>/today</code>): your rooftop desk for the day</summary>

<br>

- One continuous Rooftop scene: day's title, lamps for tasks, moons for progress, countdown to the end of the study day (3 AM IST by default, so late nights still count), and quick jumps to Routine, Plan, Practice and Focus.
- Milestones, streak status, and a setup guide when a plan or question pack is still missing.

</details>

<details>
<summary><b>Routine</b> (<code>/routine</code>): daily time blocks and reminders</summary>

<br>

- Visual hill timeline of today's routine steps with ticks, optional scheduled times, and embedded YouTube clips (`VideoClip`) with part markers and keyboard controls.
- Smart routine reminders (sound + clickable toast, and optional desktop notifications).

</details>

<details>
<summary><b>Plan</b> (<code>/plan</code>, <code>/plan/list</code>): the plan, day by day</summary>

<br>

- Wall calendar by month/week, task sheets (tick one or tick all), linked questions, **Pending** work from past days, and the **Mistake log** with Revisit dates.
- Link questions to days with an AI prompt, unlink, export, upload a new plan, or edit days one by one or with JSON. Past days and today after the lock hour are never changed.

</details>

<details>
<summary><b>Practice</b> (<code>/practice</code>): bookshelf, programming, mocks, bookmarks &amp; pack</summary>

<br>

- **Subjects &amp; topics** (`/practice`): illustrated bookshelf opening into topic lines with progress bars, search, filters and ratings.
- **Sittings** (`/practice/session`, `/practice/day`, `/practice/code`): one question at a time with a palette, timers, strict full-screen mode for planned days, and an inline code editor for Programming (`/practice/programming`).
- **Mocks** (`/practice/mocks`, `/exam`): a full exam screen with instructions, timer, *Save &amp; Next* / *Mark for review*, full-screen warnings, then a full review (`/practice/review`). Short subject, topic, weak-area and quick tests are built on the fly.
- **Bookmarks** (`/practice/bookmarks`) with optional notes.
- **Manage pack** (`/practice/pack`): browse, search, edit, suspend (with reason), or delete questions; reorder mock tests; manage topics and uploads; export the bank with pictures.
- Question types: `mcq`, `msq`, `nat`, `str`, and `code`. Every piece of text renders **Markdown + LaTeX**, and questions can carry pictures.

</details>

<details>
<summary><b>Focus timer</b> (<code>/focus</code> + floating popup)</summary>

<br>

- Customisable Pomodoro rounds (same every round, or each round its own) with chimes and toasts.
- A persistent **floating Focus pill** (`FocusFloat`) follows you across the app in inverted gold &amp; dark brown; clicking **Pause** keeps it visible with a Play/Resume button until you click **X**. It hides automatically on `/focus`, in practice sittings, and in mock exams (auto-pausing in practice/exams).
- **Focus phase time counts toward Progress**: elapsed focus minutes are saved to `settings.focus_time` and added to your daily Practice UI question time without double-counting.

</details>

<details>
<summary><b>Progress &amp; Numbers</b> (<code>/progress</code>, <code>/progress/numbers</code>)</summary>

<br>

- **Garden** (`/progress`): visual view of how each subject is growing, highlighting the weakest subject, plus **Hours this week** sky lanterns (Practice UI question time + Focus timer time, rounded to `0.1 h`).
- **Numbers** (`/progress/numbers`): Overview (14-day bars, totals, strongest/weakest topics), sortable Subjects &amp; topics tables, and Questions history (every sitting, time, practice or mock).

</details>

<details>
<summary><b>Orbit Hub</b> (<code>/hub</code>)</summary>

<br>

- Browse and import ready-made plans and question packs organised into shelves with search and filters.

</details>

<details>
<summary><b>Sounds, ambience &amp; offline local playlists</b> (Settings → Sounds)</summary>

<br>

- Always-visible compact player bar (Play/Stop, Prev/Next/Loop, Volume, Mix up to 3 sounds, Autoplay) with **Ctrl+.** toggle and a corner volume slider (`SoundButton`).
- **Songs** tab: 3-column **cassette grid** of human-made HoliznaCC0 lofi tracks (CC0, Free Music Archive).
- **Audio** tab: ambient soundscapes across **Real space** (NASA recordings), **Imagined space**, **Nature** (National Park Service recordings), and **Plain noise** (39 files in `public/sounds/`). Loops blend cleanly in Web Audio and automatically hush during videos and mock tests.
- **Playlists** tab: **offline local music library** stored strictly in the browser's IndexedDB (`orbit-local-music`) — upload your own audio files, build custom playlists, queue, shuffle, loop (off/all/one), and export/import playlist metadata as JSON. Nothing is ever uploaded.

</details>

<details>
<summary><b>Backup, restore points and safety</b></summary>

<br>

- **Export progress** downloads a zip: the full backup plus separate JSON files for questions, plan, mistakes, stats and routines (handy for an AI chat).
- **Restore points** automatically keep snapshots before edits and big imports so you can roll back.
- **Daily backup** (Chrome / Edge): pick a folder once and the first visit each day saves the zip there.
- Restore from `progress.json` or an older backup. **Start fresh** wipes everything.

> [!CAUTION]
> **Start fresh**, **Clear stats**, **Delete pack** and clearing site data in the browser delete your local data for good. Export progress first.

</details>

<details>
<summary><b>The Rooftop look</b></summary>

<br>

- **One continuous illustrated scene** in an NCERT textbook art style: flat warm shapes, moving sky/moon/sun, town behind, low wall, chai, cat, telescope, plants and lanterns. Moving between pages glides the camera across the rooftop.
- **Day &amp; night themes** (Laila headings, Hind body, Kalam handwriting), theme tokens only, no focus rings, no glass blur on cards (only dialogs blur).
- Bottom wooden navigation bar (`NavRail`) with line icons from `components/dockIcons.tsx`, plus corner controls for Sound, Theme, and Settings.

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
| [`/dev/components`](http://localhost:3000/dev/components) | Every shared UI, question, and Rooftop component, live, by day and night |
| [`/dev/db`](http://localhost:3000/dev/db) | The database worker live: connection, table counts, sample writes. Open it in two tabs to see them share one database |
| [`/dev/logos`](http://localhost:3000/dev/logos) | The logo marks at every size |

<details>
<summary><b>Project layout</b></summary>

<br>

```text
app/              Next.js routes: (welcome) home, (app) today/routine/plan/practice/progress/hub/focus/exam, dev/ tools
components/
  ui/             shared components (Button, Table, Dialog, Tabs, SoundTile…); screens use only these
  question/       question frame, options, palette, code editor
  rooftop/        the continuous rooftop scene, sky, moon, town, wall, chai, cat, telescope, cassettes, lanterns
  books/          bookshelf, opening book, topic lines and rating dots
  today/          today's lamps and moons
  focus/          Focus page, panel, lights, task dialog, and floating FocusFloat pill
  calculator/     exam and rooftop calculators
  mocks/          mock test sheets and attempt stubs
  hub/            Orbit Hub shelves and crate
  today/ routine/ plan/ planner/ practice/ manage/ progress/ stats/ settings/
lib/              pure logic (tested), db client, sounds/ambient/localLibrary, focusTime, rooftop stage, AI prompts
lib/db/queries/   the only place SQL lives, one file per area
db/               platform/ (live schema) plus schema.sql and migrations/ (legacy read-only)
public/sounds/    39 built-in audio files (HoliznaCC0 lofi, NASA, NPS, generated space/noise)
types/tables/     one TS type per table
styles/           site.css, rooftop.css, fonts.css, and animations/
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
| [VIBE.md](VIBE.md) | designing or redrawing anything visual (the Rooftop vibe, colours, motion, icons) |
| [AGENTS.md](AGENTS.md) | anything: the rules that always apply |
| [docs/HANDOFF.md](docs/HANDOFF.md) | picking up work: what is done, what is next, gotchas |
| [docs/STORAGE.md](docs/STORAGE.md) | touching the database, worker, backups |
| [docs/PLATFORM_DATABASE.md](docs/PLATFORM_DATABASE.md) | changing database tables or migrations |
| [docs/STATS.md](docs/STATS.md) | recording answers, focus time, or showing statistics |
| [docs/PLANS.md](docs/PLANS.md) | plans, the plan file, day progress, streaks |
| [docs/COMPONENTS.md](docs/COMPONENTS.md) | building or changing any screen, Rooftop piece, or Sounds UI |
