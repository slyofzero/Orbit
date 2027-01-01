# Orbit stats: what is recorded and how it is calculated

This is the plan for every statistic Orbit shows. It covers **what data is recorded**, **how time is measured**, and **how topic strength is scored**. The tables it uses are in `types/tables/` (`question_answers`, `question_stats`, `questions`).

Nothing here is GATE-specific: the same rules apply to any exam or question pack.

---

## 1. What is recorded

### `question_answers`: the source of truth
One row per **attempt** at a question. In a mock that is one row per question; in practice a question gets one row each time it is answered or skipped, so one sitting (one practice session) can hold several.

| Field | Meaning |
|---|---|
| `question_id` | the question |
| `recorded_at` | when it was answered, or when it was left unanswered (a mock: when it was submitted) |
| `outcome` | `correct`, `incorrect` or `skipped` (shown but never answered) |
| `time_ms` | time spent on the question in that attempt (see §2) |
| `attempt_id` | the mock attempt it came from; empty for practice |

- A question answered in one sitting and again a week later has **two rows**.
- A question shown and left unanswered still gets a row (`skipped`), so its time is not lost.
- **Skipped, then answered later** (same sitting or not) has **two rows**: the skip and the answer.
- Rows are never edited.

### `question_stats`: a summary
One row per question: `visited`, `correct`, `incorrect`. Every field can be rebuilt by counting `question_answers`:

```
visited   = number of rows for the question
correct   = rows with outcome = correct
incorrect = rows with outcome = incorrect
skipped   = visited − correct − incorrect
```

It exists so simple counts are instant. If it is ever wrong, rebuild it from `question_answers`.

---

## 2. How `time_ms` is measured

The clock for a question runs **from the moment it is shown until it is answered or left (skipped)**. In practice, each attempt has its own time; in a mock, time is **summed across every visit**.

```
Q3 shown 40s → skip to Q4 … Q7 → back to Q3 for 25s → answer
practice: two rows for Q3, skipped 40s and correct / incorrect 25s
mock:     one row for Q3, 40s + 25s = 65s
```

Rules:
1. **Practice: leaving a question unanswered writes it as `skipped` right away** with its time; coming back is a new attempt, its clock starting from 0. **Mock: leaving pauses the clock**; coming back resumes it.
2. **Nothing else pauses the clock**: not another tab, another window, or no mouse or keyboard activity (owner, 24 Dec 2026; before that a hidden tab, an unfocused window or 2 idle minutes paused it, so older rows can hold less time).
3. **One sitting only.** Returning to the question in a later sitting starts a new row with a fresh clock.
4. **Mocks** otherwise follow the same rules: each question's clock runs only while it is the one on screen, the full-screen warning included.
5. When a practice sitting ends, the question on screen is written as `skipped` if it isn't answered. In Programming, a question already marked on an earlier visit is not: opening it just to look stores nothing. When a mock is submitted, every question that was visited and not answered is.
   **Submitting a practice** also writes the questions that were never opened as `skipped`, with `time_ms` 0 and no attempt (`neverOpened`, `lib/db/queries/rows.ts`). They count as skipped, but never as a visit, so they don't pull the average time down. A sitting that isn't a submitted day still offers them as new, and they reach Mistakes only on days that had come by then.
   A day's strict practice adds one exception to rule 2: its **Pause** button stops the clock, and Resume runs it on (`docs/PLANS.md` §2d). Once the day is submitted, looking through it is not timed or stored.
6. **Answering stops the clock.** Reading the explanation afterwards doesn't count.
7. **No Try again in practice or Programming:** an answered question can't be redone in the same sitting (a wrong one comes back through the Mistake log). `QuestionTimer` shows the question's record so far above it on the left, and this visit's clock on the right, with a ring that fills up to the average (amber once it passes it). The record: visits (every row), average per visit, and success rate (`correct ÷ (correct + incorrect)`, the accuracy rule of §4).

---

## 3. Topic strength (strongest / weakest topics)

Raw accuracy (`correct ÷ answered`) misleads: 1 right out of 1 looks like 100%, old mistakes count forever, and easy and hard questions count the same. Strength fixes this in four steps.

**Which answers count:** only `correct` and `incorrect`. `skipped` rows count towards time and visits, never towards accuracy.

### Step 1: weight each answer
Each answer gets a weight `w = recency × difficulty`.

**Recency:** an answer counts half as much every 14 days.
```
recency = 0.5 ^ (age_in_days / 14)
```

**Difficulty:** a right answer on a hard question shows more skill; a wrong answer on an easy one shows a bigger gap.

| | easy | medium | hard |
|---|---|---|---|
| correct | 0.8 | 1.0 | 1.3 |
| incorrect | 1.3 | 1.0 | 0.8 |

### Step 2: weighted accuracy per topic
Over every counted answer to a question in the topic:
```
W_right = Σ w of correct answers
W_all   = Σ w of correct + incorrect answers
```

### Step 3: smooth towards the user's average
So a topic with few answers starts at the user's overall level and only moves away as evidence piles up:
```
p        = W_right ÷ W_all over ALL topics          (the user's overall weighted accuracy)
strength = (W_right + K · p) ÷ (W_all + K)          K = 5
```
A topic with no answers has strength `p` but is shown as "not started", never ranked.

### Step 4: coverage
```
coverage = questions in the topic with at least one correct/incorrect answer
           ÷ questions in the topic (not retired or suspended)
```

### Ranking
- **Weakest topics:** lowest `strength` among topics with at least one counted answer.
- **Strongest topics:** highest `strength` among topics with **coverage ≥ 20%** (a topic tried on 3 of 50 questions is not called strong).
- Always show the evidence next to the label, e.g. *"Weakest: Probability: 48% · 30 of 40 questions tried"*.

### Tunable constants
| Constant | Default | Effect of raising it |
|---|---|---|
| Recency half-life | 14 days | old answers matter longer |
| Smoothing `K` | 5 | more answers needed before a topic leaves the average |
| Strongest-topic coverage | 20% | stricter "strong" label |
| Difficulty weights | table above | bigger gap between easy and hard |

---

## 4. Other stats and where they come from

All from `question_answers` (+ `questions` for topic and difficulty) unless noted.

| Stat | Rule |
|---|---|
| Accuracy (question / topic / subject) | `correct ÷ (correct + incorrect)`; `question_stats` is enough |
| Questions tried / not started | has / has no `question_stats` row |
| Mistake log | questions whose **latest** non-skipped answer is `incorrect`. Leaves the log as soon as the latest answer is `correct` |
| Streak per question | number of `correct` answers in a row, counting back from the latest (skips ignored) |
| Mastered | streak ≥ 3 |
| Average time per question ("Avg per visit", the question timer) | total `time_ms` ÷ every visit: right, wrong and skipped, mocks included, the never opened ones left out (`avgPerVisit`) |
| Time sinks | questions or topics with the highest total `time_ms`, skips included |
| Daily activity, "this week", trends | group `question_answers` rows by the IST calendar day of `recorded_at`, and add daily Focus timer milliseconds (`settings.focus_time`, focus phase only; `lib/focusTime.ts`) to each day's `time_ms` |
| Practice vs mock | `attempt_id` empty = practice, set = mock |

---

## 5. Open points
- Mock answers only count once a mock is **submitted**: submitting writes one row per visited question, with `attempt_id` set. Abandoned or failed attempts write nothing. Unvisited questions write nothing either; visited but unanswered ones are `skipped`. During the test, responses and clocks live in `mock_attempt_items` (`types/tables/mocks/`).
- Code questions in a mock are not marked automatically: they earn nothing, are left out of the maximum score, and a visited one is written as `skipped` (its time still counts). Built in `mock.submit` (`lib/db/queries/mock.ts`, rules in `lib/exam.ts`).
- The user's own rating of a topic (know / shaky / no idea, `topic_ratings`) can be shown next to the computed strength to spot over- or under-confidence.

## 6. Suspended questions

A question can be suspended with a reason (out of syllabus, irrelevant…; `lib/suspend.ts`) and brought back later (`manage.suspendQuestion`, `manage.restoreQuestion`; `questions.suspended_at`, `suspend_reason`, `suspend_of`, `suspended_links`). A question newly suspended as a repeat (`duplicate`) must name the question it repeats (`suspend_of`, schema version 9); ones suspended so before version 9 may have none, and can be given one later (Edit with JSON's `duplicate_of`).

- **In practice it keeps its place.** Topic and day sittings keep its number, dimmed and struck through in the palette (a mistakes sitting does too, if it was suspended while open), and Programming keeps its row. Opening it shows the correct answer and the explanation (`SuspendedQuestion`) with **Bring back**. It is left out of "n of m answered", the end summary and Reset progress, and a sitting doesn't open on it.
- **Left out of:** plan days' counts (`docs/PLANS.md` §3), the Mistake log, short tests, and new attempts at any mock that holds it. An attempt already started keeps it.
- **No statistics.** Nothing is stored for it (`question.record` skips it), and its past answers count nowhere: Stats, Last 7 days, weakest topics, Where you stand. They are kept, and count again once it is brought back. Scores of mocks already submitted don't change.
- **New queries:** a statistic over `question_answers` needs `ANSWER_COUNTS` (`lib/db/queries/core.ts`); one that picks questions to ask or link needs `suspended_at IS NULL` beside `retired_at IS NULL`.

## 7. Bookmarked questions

Any question can be bookmarked, with an optional note on why (`lib/bookmarks.ts`; `questions.bookmarked_at`, `bookmark_note`, migration 007; queries in `lib/db/queries/bookmarks.ts`).

- **Where.** The ribbon at the top right of every question (`QuestionFrame`, through `components/question/Bookmark.tsx`): topic, day, mistakes and bookmark sittings, Programming, and mock reviews. Not during a mock. It opens a dialog: the note (up to 1000 characters) in the same `RichEditor` as the question editor (toolbar, maths, links, pictures, formatting help), a live preview of the amber bar under it (with the picture size slider), **Bookmark** / **Save note**, and **Remove bookmark**. A picture named in a note is kept by `image.sweep` while the note names it (notes have no `question_images` rows).
- **The note follows the question.** While it is bookmarked, an amber bar above the stem shows "Bookmarked: …" with **Edit note**, wherever the question comes up.
- **The Bookmarks tab** (`/practice/bookmarks`, `bookmark.list`): newest bookmark first, any type or bank (mock-only too), with where you are with it, the note's first line and a search box. Suspended ones are listed dimmed; deleted ones are not. A row opens `/practice/session?bookmarks=1&q=<id>`; **Practise all** opens it from the start.
- **The bookmarks sitting** (`bookmark.sitting`) is a normal sitting over every bookmarked question. The ids it starts with stay in it even if a bookmark is removed mid-sitting. Its answers are ordinary practice answers (no day is ticked).
- **No statistics of its own.** A bookmark changes nothing else: counts, stats, the plan and mocks ignore it. Removing it drops the note too.
