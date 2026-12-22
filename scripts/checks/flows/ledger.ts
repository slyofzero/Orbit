// The stats, worked out a second time: a plain list of every answer given (kept by the test, not read from the database)
// and counted here with ordinary loops, straight from the rules in docs/STATS.md. It shares no code with lib/stats.ts or the stats
// queries, so if the two agree, both are right (or the rules were misread twice).
import { addDays, type IsoDate } from "@/lib/dates";
import type { World } from "@/scripts/checks/flows/world";

export interface Entry {
  q: string; // question id
  outcome: "correct" | "incorrect" | "skipped";
  ms: number;
  at: number;
  mock: boolean;
}
const istDate = (ms: number) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);
const near = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-9);

/** Every way a stats screen differs from the list, in words. */
export function statsProblems(o: World, log: readonly Entry[], today: IsoDate): string[] {
  const out: string[] = [];
  const same = (what: string, got: unknown, want: unknown) => {
    if (
      typeof want === "number" && typeof got === "number"
        ? !near(got, want)
        : JSON.stringify(got) !== JSON.stringify(want)
    )
      out.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
  };
  const meta = new Map(
    o
      .rows<{
        id: string;
        topic: string;
        subject: string;
        difficulty: "easy" | "medium" | "hard";
        pool: string;
        gone: number;
        off: number;
      }>(
        `SELECT q.id, q.topic_id AS topic, t.subject_id AS subject, q.difficulty, q.pool, q.retired_at IS NOT NULL AS gone,
                EXISTS (SELECT 1 FROM question_suspensions s WHERE s.question_id = q.id) AS off
         FROM questions q JOIN topics t ON t.id = q.topic_id`,
      )
      .map((q) => [q.id, q]),
  );
  const list = [...log].sort((a, b) => a.at - b.at);
  const counted = list.filter((e) => !meta.get(e.q)!.off); // a suspended question's answers don't count
  const answered = counted.filter((e) => e.outcome !== "skipped");
  const count = (l: Entry[]) => ({
    shown: l.length,
    correct: l.filter((e) => e.outcome === "correct").length,
    incorrect: l.filter((e) => e.outcome === "incorrect").length,
    skipped: l.filter((e) => e.outcome === "skipped").length,
    time_ms: l.reduce((n, e) => n + e.ms, 0),
    answered_ms: l.reduce((n, e) => n + (e.outcome === "skipped" ? 0 : e.ms), 0),
    last_at: l.length ? l[l.length - 1].at : null,
  });
  const of = (q: string) => counted.filter((e) => e.q === q);
  const latest = (q: string) =>
    of(q)
      .filter((e) => e.outcome !== "skipped")
      .at(-1)?.outcome ?? null;
  const streak = (q: string) => {
    let n = 0;
    for (const e of of(q).reverse()) {
      if (e.outcome === "incorrect") break;
      if (e.outcome === "correct") n++;
    }
    return n;
  };
  const live = [...meta.values()].filter((q) => !q.gone && !q.off);
  const practice = live.filter((q) => q.pool === "practice");
  const tried = [...new Set(answered.map((e) => e.q))].filter((q) => !meta.get(q)!.gone);

  // strength: newer answers weigh more (half after 14 days); an easy one wrong or a hard one right weighs more
  const now = Date.now();
  const weight = (e: Entry) => {
    const right = e.outcome === "correct";
    const d = meta.get(e.q)!.difficulty;
    return Math.pow(2, -(now - e.at) / (14 * 86_400_000)) * (d === "medium" ? 1 : (d === "easy") === right ? 0.8 : 1.3);
  };
  const sum = (l: Entry[]) => l.reduce((n, e) => n + weight(e), 0);
  const right = (l: Entry[]) => l.filter((e) => e.outcome === "correct");
  const overall = answered.length ? sum(right(answered)) / sum(answered) : null;
  const strength = (l: Entry[]) => (l.length ? (sum(right(l)) + 5 * overall!) / (sum(l) + 5) : null);

  const s = o.do("stats.summary", { today });
  const { mock_answers, total, tried: nTried, mastered, mistakes, ...counts } = s.totals;
  const t = count(counted);
  for (const k of Object.keys(t) as (keyof typeof t)[]) same(`total ${k}`, counts[k], t[k]);
  same("answers in mocks", mock_answers, answered.filter((e) => e.mock).length);
  same("questions in all", total, practice.length);
  same("questions tried", nTried, practice.filter((q) => latest(q.id)).length);
  same("mastered", mastered, tried.filter((q) => streak(q) >= 3).length);
  same("mistakes", mistakes, tried.filter((q) => latest(q) === "incorrect").length);
  if (!near(s.overall, overall)) out.push(`overall strength: ${s.overall}, not ${overall}`);

  for (const [kind, groups, key] of [
    ["topic", s.topics, "topic"],
    ["subject", s.subjects, "subject"],
  ] as const)
    for (const g of groups) {
      const mine = counted.filter((e) => meta.get(e.q)![key] === g.id);
      const c = count(mine);
      for (const k of Object.keys(c) as (keyof typeof c)[]) same(`${kind} ${g.name} ${k}`, g[k], c[k]);
      const qs = practice.filter((q) => q[key] === g.id);
      same(`${kind} ${g.name} questions`, g.total, qs.length);
      same(`${kind} ${g.name} right`, g.q_right, qs.filter((q) => latest(q.id) === "correct").length);
      same(`${kind} ${g.name} wrong`, g.q_wrong, qs.filter((q) => latest(q.id) === "incorrect").length);
      same(`${kind} ${g.name} opened and left`, g.q_skipped, qs.filter((q) => !latest(q.id) && of(q.id).length).length);
      if (!near(g.strength, strength(mine.filter((e) => e.outcome !== "skipped"))))
        out.push(`${kind} ${g.name} strength: ${g.strength}`);
    }
  same(
    "topics listed",
    s.topics.length,
    new Set([...practice.map((q) => q.topic), ...counted.map((e) => meta.get(e.q)!.topic)]).size,
  );

  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i - 13);
    const on = counted.filter((e) => istDate(e.at) === d);
    same(`${d}`, s.days[i], {
      day: d,
      answered: count(on).correct + count(on).incorrect,
      correct: count(on).correct,
      time_ms: count(on).time_ms,
    });
  }
  const week = o.do("dashboard.week", { today });
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, -i);
    same(`last 7 days, ${d}`, week[d]?.questions ?? 0, answered.filter((e) => istDate(e.at) === d).length);
  }
  const stand = o.do("dashboard.standing", { today });
  same("Where you stand: answered", [stand.answered, stand.correct], [answered.length, right(answered).length]);

  const table = o.do("stats.questions", { limit: 200 });
  const shown = [...new Set(counted.map((e) => e.q))].filter((q) => !meta.get(q)!.gone);
  same("Questions tab: rows", [table.matched, table.rows.length], [shown.length, shown.length]);
  for (const r of table.rows) {
    const c = count(of(r.id));
    for (const k of Object.keys(c) as (keyof typeof c)[]) same(`${r.stem} ${k}`, r[k], c[k]);
    same(`${r.stem} latest`, r.latest, latest(r.id));
    const h = o.do("stats.history", { questionId: r.id });
    same(`${r.stem} streak`, h.streak, streak(r.id));
    same(
      `${r.stem} history`,
      h.entries.map((e) => [e.outcome, e.time_ms, e.recorded_at, e.attempt_id !== null]),
      of(r.id)
        .reverse()
        .map((e) => [e.outcome, e.ms, e.at, e.mock]),
    );
  }
  same(
    "Mistakes filter",
    o.do("stats.questions", { show: "mistakes" }).matched,
    tried.filter((q) => latest(q) === "incorrect").length,
  );
  const weak = [...new Set(answered.map((e) => meta.get(e.q)!.topic))]
    .map((id) => {
      const l = answered.filter((e) => meta.get(e.q)!.topic === id);
      return { id, n: l.length, correct: right(l).length };
    })
    .filter((x) => x.n >= 3)
    .sort((a, b) => a.correct / a.n - b.correct / b.n || b.n - a.n)
    .slice(0, 5);
  same(
    "Weakest topics",
    o.do("dashboard.weakest").map((x) => [x.n, x.correct]),
    weak.map((x) => [x.n, x.correct]),
  );
  return out;
}
