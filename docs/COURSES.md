# Courses

Courses is Orbit's second app (issue 208): an instructor puts together readings, videos and assignments, and students work through them in their own Orbit. What comparable products do, and what was taken from them: [COURSES_RESEARCH.md](COURSES_RESEARCH.md).

It shares the shell, the database and the question **components, types and grading** with Exam, but nothing else: Course answers never show up in Exam's stats, topics or mistake log.

## Where things are

| What | Where |
| --- | --- |
| Pages (thin) | `app/(app)/courses/`; addresses are built in `lib/courses/routes.ts` only |
| Screens | `components/courses/` |
| Rules and limits (codes, dates, marking, sizes) | `lib/courses/rules.ts` |
| What every read and write does | `lib/courses/logic.ts`, over a small store (`store.ts`): in memory for samples and tests, SQL in the app |
| Named queries `courses.*` | `lib/db/queries/courses.ts`, made from `COURSE_READS` and `COURSE_WRITES` |
| Tables | `lib/platform/courses.ts` (change 2 of the platform database), types in `types/platform/courses.ts` |
| Files that travel, and all checking of foreign data | `lib/courses/file.ts` |
| Published files | `lib/courses/shelf.ts`, `public/courses/` |
| Online, in the browser | the interface `lib/courses/service.ts`; `backendService.ts` (asks Orbit's backend), `memoryService.ts` (sample and tests); what moves when in `sync.ts` |
| Online, the backend | `app/api/courses/[action]/route.ts` is the door; `lib/courses/server/api.ts` every action **and every permission**, `accounts.ts` usernames and passwords, `firestore.ts` the database, `db.ts` the little it needs from one; formats shared with the browser in `lib/courses/wire.ts` |
| Backup | `lib/courses/backup.ts` |
| PDF reader (shared, for Papers too) | `components/pdf/`, `lib/pdf.ts`, pdf.js in `public/pdfjs/` |

Every address is a fixed page with a query, since Orbit's pages are static: `/courses/c?course=…` (student: `readings`, `assignments`, `discussion` below it), `/courses/teach/c?course=…` (instructor: `work`, `discussion`, `share`), `/courses/join?code=…`. An invite link is `/?course=ABCDE`.

## Ways to share

The same screens work with all of them. A screen never talks to the backend or a file directly: it calls the API that `CoursesProvider` hands out (`useCourseQuery`, `useCourseAction`).

1. **Files** (always there, no setup). The instructor saves the course file on the Share page; students open it under Courses → Add a course. A student hands in with a file, the instructor opens many at once under Handed-in work, and sends each student a feedback file. Opening the same file twice changes nothing.
2. **Published with the site.** The course file sits in `public/courses/` and opens with the code or invite link. See below.
3. **Online**, when the backend has its key (`FIREBASE_SERVICE_ACCOUNT`): [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

There is also a **sample course** (Courses → Look around a sample course): made-up people and data in memory, with a bar to switch between instructor and student, pretend to be offline, and leave. Nothing of it is saved.

### Publishing a course file with the site

🔴 Everything in `public/` can be downloaded by anybody and stays in the repository's history. The file holds the class's discussion with names, and the answers of every assignment that shows results straight away.

1. Share page → **Save the course file**. Put it in `public/courses/`, named with letters, digits, dots and dashes.
2. `bun run courses` checks every file there and writes `index.json`. It refuses hand-in and feedback files, and two courses with one code.
3. Deploy. The code and the invite link now open it. For a new version, replace the file and repeat.

## Files

Three formats, each `{ format, version, … }`, as JSON or zipped with its PDFs and pictures: `orbit-course`, `orbit-handin` and `orbit-feedback` (`lib/courses/file.ts`). Everything is checked before anything is saved: shape, sizes, ids, links (`http` / `https` only), and that each file's bytes match its name. Rows with ids that belong to another course are refused.

- **Drafts are never in a course file**, and neither are answers or marks of a student.
- **Results straight away** (chosen per assignment): the right answers travel in the file, and a student who opens the file can read them. The page says so. Otherwise answers and explanations stay with the instructor and come back with the marks.
- Merging is safe to repeat: every row has a fixed id and the time it changed, the newer one wins, and removed posts stay as empty markers so they can't come back.

## Online

Browser → Orbit's backend → database. 🔴 A browser never reaches the database: `firestore.rules` refuses everybody, and only the backend holds the key. `lib/courses/server/api.ts` says at its top what is kept where and who may do what; a new action must check that first (`inside`, `owned`, `nearly`). The main points:

- **Accounts are Orbit's own**, for online courses only: a username and a password, no email. Passwords are kept as salted scrypt hashes. Signing in puts a signed note in a cookie that scripts can't read; a new password ends all earlier ones. Whoever forgets theirs uses the recovery code from when they made the account, or gets one from whoever runs this Orbit (`bun run courses:recover`). An instructor can't reset a student's password: anybody can be an instructor, so that would hand them the account.
- **Requests** are `POST` with a header that other websites can't add, so they can't act in a signed-in student's name. Wrong passwords are counted and stopped.
- **Nothing is pushed.** An open course asks what is new every 4 seconds while things happen, slowing to 30, and not at all in a hidden tab.

- **The browser database is the queue.** A post or hand-in is saved locally, sent by `sync.ts`, and only counts as sent when the backend confirmed it. Until then it says "Only in this browser so far".
- **Few reads.** A course is one packed bundle, with the posts up to that moment. An open course asks only for what is newer (`synced` in the `courses` row), and three counters in the course's document tell the backend when there is nothing to look for, so a quiet question costs almost no reads. A PDF is downloaded once and kept.
- **PDFs** go in pieces of 900 KB, since Firebase's file storage needs a billing account. Up to 15 MB each. They sit behind `CourseFileStore`, so another place can take over.
- **Private things stay in the browser**: notes, highlights, the main point, ticks and drafts.
- **An older browser of the instructor can't overwrite** a newer version (`revision` only goes up, and the backend insists on it).
- One browser and one account for each student: signing in with another account on the same course is noticed and nothing is sent.

## Limits

They are in `COURSE_LIMITS` (`lib/courses/rules.ts`), and the forms say them. All online courses of one Orbit share Firebase's free plan: 1 GB in all, and per day 50,000 reads, 20,000 writes and 20,000 deletes. The Share page shows the space a course's files take.

## Backup

The export zip has `courses.json` and `courses/files/` (Settings → Data; the **Courses** choice). Importing **adds to** the courses in the browser: the newer version of each thing wins and nothing is removed. Restore points and rollbacks leave courses alone, or they would grow by every PDF. 🔴 Start fresh deletes courses for good; export first.

## Tests

- `scripts/checks/courses.ts`: both stores, files, merging, marking, backup, and a whole class online in memory.
- `scripts/checks/flows/courses.ts`: every `courses.*` query. A new one must be run there.
- `scripts/checks/pdf.ts`: the reader's rules, and that `public/pdfjs/` is the installed pdf.js (`bun run pdfjs` copies it).
- `scripts/checks/online.ts`: the same class through the real browser code and backend, with a database in memory, then everything the backend must refuse. A new action or permission needs a line in `onlineClass.ts`.
- `bun run firebase:test`: that file on Firestore's emulator. It needs Java 21 or newer and isn't part of `bun run check`. `bun run firebase:try` runs it on the real database of `.env.local` and removes what it made. Run one of them after touching `lib/courses/server/`.

## Not built

- Moving Exam to its own address, and the Papers app.
- Pictures uploaded into discussion posts (a web address works; instructors can upload pictures in what they add).
- Running students' programs. The instructor marks them.
- More than one instructor for a course, and notes that follow a student to another browser (a backup carries them).
