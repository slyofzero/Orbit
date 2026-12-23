# Orbit: instructions for AI agents

Read this first. Then read `docs/HANDOFF.md` (what is done and what is next) and `docs/STORAGE.md` (the storage design and its rules). Read `docs/STATS.md` before touching anything that records answers or shows statistics. Read `docs/PLANS.md` before touching plans, the plan file / import, day progress or streaks. Read `docs/COURSES.md` before touching Courses, its files or Firebase. Read `docs/COMPONENTS.md` before building or changing any screen (every shared component, the UI rules, and what the dev-only `/dev` route is for). Read `VIBE.md` before designing or redrawing anything people look at (icons, backgrounds, cosmic events, buddies, scenes, logos, empty states) or writing buddy lines: it says what Orbit should feel like. Table shapes are in `types/tables/` (one file per table; subjects, topics, tags and packs in `catalog/`, question tables in `questions/` (per-type ones in `questions/question_types/`), mock tests in `mocks/`, plan tables in `plans/`). Import them from `@/types/tables`.

**Handoff and TODO.** The `/handoff` skill keeps `HANDOFF.md` and `TODO.md` together, by default in the OS temp folder: `%TEMP%\handoff\Orbit\` (Windows) or `$TMPDIR/handoff/Orbit/`. The owner can ask for them in the project root instead ("in pwd"). `TODO.md` now lives in `%TEMP%\handoff\Orbit\TODO.md` (not in the repo); `docs/HANDOFF.md` is the project's own handoff doc and stays in `docs/`. When you park or finish something, update that `TODO.md`.

## Multi-agent coordination (`agent-scratchpad/`)

`agent-scratchpad/` is a **gitignored** local workspace in the project root where **Antigravity** and **Claude Code** (which reads this file via `CLAUDE.md`) coordinate across tasks. Its purpose is to share context, split work, and avoid re-doing codebase exploration so the owner can spread work across both agents efficiently and stay within weekly token/usage limits.

- **Check before starting:** When picking up a task or resuming work, check `agent-scratchpad/` (start with `agent-scratchpad/CURRENT.md` or any relevant task note) to see what the other agent already found, edited, or left pending.
- **Leave concise handoffs:** When finishing a chunk, delegating a follow-up to the other agent, or approaching a limit, write a brief, token-efficient note in `agent-scratchpad/` (exact file paths, line numbers/symbols, root cause, decisions made, verification status, and clear next steps). Don't paste large file dumps.
- **Claim / split cleanly:** Note which agent owns which sub-task or files in `agent-scratchpad/CURRENT.md` so Antigravity and Claude don't overwrite each other or duplicate research.
- **Keep it local and ephemeral:** `agent-scratchpad/` is in `.gitignore` and `.prettierignore` and must never be committed or pushed. Permanent project docs still belong in `docs/`.

## What Orbit is

Orbit is a personal, **exam-agnostic study hub**: a day-by-day planner, topic-wise practice, mock tests that copy a real exam screen, a mistake log, rich statistics and an admin area. It is a Next.js 15 / React 19 / TypeScript app. There is no server database and no login: everything the user owns lives in the **browser**. One exception, decided by the owner: **Courses** can share a course online through Orbit's own backend (`app/api/courses`) and accounts, with Firestore's free plan behind it, when that is set up (`docs/COURSES.md`). Exam never does, and Orbit must work fully without it.

It started as a GATE DA 2027 prep tool, but the owner's standing rule is: **"Nothing in Orbit should be only for GATE."** The plan and the question pack are uploaded by the user; nothing is built in. Never write GATE-only wording, logic or prompts.

The old localStorage app (v1) is the `legacy` tag (`git show legacy:<path>`, or `git worktree add <dir> legacy`); look there for how a feature used to work.

## Branches

The repo has four long-lived branches. Work on the one that fits the change. The only other branches allowed are short-lived **issue branches**: when an issue must ship on its own (e.g. it is urgent and the parent branch's PR holds other work), branch from `main`, name it `issue-<number>` (e.g. `issue-184`), open its own PR to `main`, and delete the branch once it is merged. Never create any other branch, and never rename a branch that has an open PR (GitHub closes the PR instead of moving it).

| Branch | For |
| --- | --- |
| `main` | What is live. Vercel deploys `main`. **Protected: changes reach it only by merging a pull request** (no direct pushes, no force pushes, no deleting it; admins included). |
| `fixes` | Bug fixes and quick fixes or tweaks to things that already exist. |
| `feats` | New features. |
| `cosmetic` | Background animations, cosmic events, study buddies and their scenes, logos, anything decorative. |

Before starting, check which branch is checked out. If the change belongs on another branch, say so and ask before switching. Never commit on `main`: `fixes`, `feats` and `cosmetic` reach `main` through a PR when the owner asks. After a merge, bring the other branches up to date with `main` when the owner asks.

**Every commit and merge starts with its branch's prefix**: `(fix)` on `fixes`, `(feats)` on `feats`, `(cosmetic)` on `cosmetic` (an issue branch takes the prefix of the kind of change: `(fix)`, `(feats)` or `(cosmetic)`), then a space and the subject, e.g. `(fix) Stop tabs from taking the arrow keys`. A merge into `main` takes the prefix of the branch it comes from, in the PR title and in the merge commit (`gh pr merge <n> --merge --subject "(fix) Merge pull request #<n> from <owner>/fixes"`; GitHub's default subject has no prefix). Bringing a branch up to date with `main` is a fast-forward, so it makes no commit and needs no prefix.

## Commands

- `bun install`, then `bun run dev`, open http://localhost:3000
- `bunx tsc --noEmit`: type check (must be clean)
- `bun run check`: `scripts/check.ts` runs the logic test suite, one file per area in `scripts/checks/`. It must print `ALL OK`. The whole-app tests are in `scripts/checks/flows/`: `single` (every action alone), `combined`, `numbers` (stats against hand-worked answers and a separate count), `carry` (settings and progress in a new session) and `random` (long seeded sessions; more with `FLOW_RUNS=100`, one again with `FLOW_SEED=17`). A new action needs a test in `single`, a new setting a value in `CHOSEN` (`flows/world.ts`).
- `bun run format`: Prettier on every `.tsx` file (`.prettierrc.json`: 120 columns, double quotes, semicolons, trailing commas). `bun run format:check` must pass.
- `bun run build` / `bun run start`: production build
- `bun run db:fill`: builds the platform database (`db/platform/`, the one the app uses) from the newest `orbit-backup-*` into the gitignored `db/local/`. Read `docs/PLATFORM_DATABASE.md` before touching it.
- `bun run hub`: rebuilds `public/hub/index.json` after a file in `public/hub/plans/` or `public/hub/questions/` changes (Orbit Hub, `lib/hub.ts`). Those files are public.
- `bun run courses`: checks the course files in `public/courses/` and rebuilds their `index.json` (`docs/COURSES.md`). Those files are public.
- `bun run firebase:test`: Courses online, with everything the backend must refuse, on Firestore's emulator (needs Java 21+; not part of `bun run check`, which does the same in memory). `bun run firebase:try` does it on the real database of `.env.local` and cleans up.
- `bun run courses:recover USERNAME`: a new recovery code for somebody locked out of their Courses account.
- `bun run pdfjs`: copies pdf.js to `public/pdfjs/` after updating `pdfjs-dist`.
- http://localhost:3000/dev/db: the database worker live (connection, table counts, sample writes). Open it in two tabs to see them share one database.
- http://localhost:3000/dev/animations: every cosmic event (`components/background/cosmos/events/`, one file each, listed in `events/index.ts`) played on the real `CosmicCanvas`, with pause, scrub, speed and loop. **Dev mode only.** `CosmicCanvas` is a three.js (WebGL) canvas: an event builds 3D objects in `setup` and moves them in `frame`, can also draw on a 2D layer shown over the 3D scene (`draw`), or both (`components/background/cosmos/types.ts`). Events get three.js from `space.THREE` instead of importing it, so it only loads on first play. Everything is drawn as a function of progress t (helpers in `lib/cosmos.ts`); start one anywhere with `useCosmic().play(id)` (`lib/global/cosmic.ts`).
- http://localhost:3000/dev/components: every shared UI component (`components/ui`) and question component (`components/question`), live, in both themes. **Dev mode only**: `app/dev/layout.tsx` returns 404 in production. When you add or change a shared component, add or update its demo there.

## Hosting: zero budget, Vercel free tier only

The owner has **no hosting budget**. Orbit is deployed on **Vercel's free (Hobby) plan** and nothing else.

- No paid services, no hosted database, no paid APIs, no third-party backends. All user data stays in the browser. The one exception is Courses: Firestore on Firebase's free Spark plan with no billing account (Storage and Functions need a card), reached **only by Orbit's backend** (`app/api/courses`, `lib/courses/server/`). Never let a browser talk to the database, never send the key (`FIREBASE_SERVICE_ACCOUNT`) to one, and keep `firestore.rules` closed to everybody. After changing the backend run `bun run firebase:test`.
- Prefer static pages and client-side code. Only add serverless functions or edge middleware if there is no client-side way; they count against free-tier limits.
- Anything that needs custom response headers goes in `next.config.mjs` (or `vercel.json`), so it works on Vercel without extra setup.
- Large assets (e.g. WASM) are served as static files from `public/` or bundled; never fetched from a paid CDN.
- Before adding a dependency or feature, check it works on Vercel's free plan. If it would need a paid plan, stop and ask the owner.

## Rules that always apply

1. **Storage follows `docs/STORAGE.md`.** SQLite WASM in one Web Worker, OPFS `opfs-sahpool`, one file per profile. The UI thread never touches the database: screens call `useQuery` / `useMutation` (`lib/db/client.ts`) with a query NAME from `lib/db/queries/` (one file per area), the only place SQL lives. Any number of tabs work (one leads, the rest go through it). Every list has a `LIMIT`; every write is one transaction.
2. **The schema is `db/platform/*.sql`** (`docs/PLATFORM_DATABASE.md`). Once it is on `main`, never edit it: add a `Change` in `lib/platform/upgrade.ts` (the user is asked, and their data and restore points move along). `db/schema.sql` and `db/migrations/` are the first database, kept to read old data and backups: never edit them.
3. **Never break saved data.** Old v2 exports and localStorage data must still import (through `legacy_id`).
4. **Pure logic goes in `lib/` and gets a test in `scripts/checks/<area>.ts`** (add a line for a new file in `scripts/check.ts`). UI components stay thin. Run `bunx tsc --noEmit` and `bun run check` before you say you are done.
5. **Plans and question packs are user data.** Imports are validated first and refuse or warn; never save unchecked data.
6. **ALL user-visible text renders as markdown + LaTeX, everywhere** (headings, labels, table cells, tooltips, options, buttons, toasts…). Shared components in `components/ui` and `components/question` do this automatically for every string prop through `txt()` (`components/utils/txt.tsx`). In your own JSX, never print a user-facing string raw: use `<Rich text={…} />` (or `<Rich block …/>` for multi-paragraph text) or `txt(…)`. Syntax: `lib/markdown.ts`. Plain text skips parsing and results are cached, so it is cheap.
7. **Dates are plain `YYYY-MM-DD` strings in IST.** Do not use `new Date()` for day logic.
8. **Styling is Tailwind CSS v4 utility classes**, written in the components. Colours come ONLY from Orbit's theme tokens (`bg-sheet text-ink border-line bg-accent text-gray …`); Tailwind's own palette (`gray-500`, `blue-600`…) is switched off because it doesn't follow light / dark. All CSS is in the root `styles/` folder: `styles/site.css` holds the theme (`@theme`), custom utilities (`special-fill`, `special-text`, `special-border`, `warm`, `dot-grid`, `frosted`…) and base rules, and imports the rest: animations in `styles/animations/` (one file per component), `styles/code-editor.css`, `styles/theme-ripple.css`. Keep `site.css` small: don't add component CSS there; use utilities, add an `@utility` if a pattern repeats, and put a new animation in `styles/animations/<component>.css`. Support light and dark. See `docs/COMPONENTS.md` §3.
   **Build screens only from the shared components** in `components/ui` (index: `components/ui/index.ts`, all shown at `/dev/components`). No raw `<button>`, `<input>`, `<select>`, `<a>`, `<h1>`–`<h3>`, `<p>`, `<details>`, `<table>` or `<hr>` in pages: use `Button`/`IconButton`, `TextField`/`Dropdown`/`DatePicker`/`FileInput`, `Link`, `Heading`, `Text`, `Disclosure`, `Table`, `Divider`. There is deliberately no native `<select>`: its list can't be styled or show maths. If something is missing, add it to `components/ui` with a demo first.
9. **Prompts the app hands to AI chats are product features.** If you change a data format, update every prompt that describes it and its test. Every prompt must work pasted into a plain web AI chat (ChatGPT, Claude, Gemini… on their sites), not only in a local agent: put all the data the AI needs in the prompt text (or in files the user attaches in that same chat), and never tell it to open Orbit, a path or a local file.
10. **Imports always use the `@/` alias** (`@/components/ui`, `@/lib/grade`, `@/types/tables`), never relative paths like `./` or `../`, even inside the same folder. `@/` is the project root (`tsconfig.json` `paths`).
11. Do not delete, rename or reformat code you were not asked to touch.
12. **Never use default (system) emojis in the UI**: no ✓, ℹ️, ⚠️, ✅, 🔴 or similar in labels, titles, pills, toasts or messages you write. They look different on every device and can't follow the theme. Use an icon from `components/icons.tsx` (add one there if it is missing, in the same style) or plain words. (The 🔴 CAUTION line the owner wants in agent replies is the owner's own convention, not UI.)

## About the owner and how to work with them

The owner prefers: short, plain final replies; paste-ready code; the **problem explained first, then the code**; a big 🔴 CAUTION line for anything the user must NOT do (for example when a destructive action is possible). They copy and paste rather than read, so keep UI wording self-explanatory.

**Commits.** Never commit on your own. Commit only when the owner asks for it or runs the `smart-commit` skill, and then follow that skill. That request is the approval: don't show the message and wait (the same goes for PRs, issues and merges the owner asks for). Whenever `/smart-commit` runs, check whether the handoff (`HANDOFF.md` and `TODO.md` in `%TEMP%\handoff\Orbit\`, plus `docs/HANDOFF.md`) already covers the work being committed; if not, remind the owner to run `/handoff`.

**Issues.** Whenever creating a GitHub issue, always assign a priority (`priority: high`, `priority: medium`, or `priority: low`). Priority is mandatory, and every issue must have **at least three labels**, one of which is always the priority label (see `.agent/github/ISSUES.md`).
