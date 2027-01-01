// check.ts section: postOffice. Left over's pigeonholes and the mending table's piles. Run: bun run check
import { addDays, type IsoDate } from "@/lib/dates";
import { mendPatches, mendPiles } from "@/lib/mistakes";
import type { PendingDay } from "@/lib/planner";
import { HOLES_MAX, envelopesIn, leftOn, postRack } from "@/lib/postOffice";
import { ok } from "@/scripts/checks/helpers";

console.log("Left over and Mistakes: pigeonholes and piles (lib/postOffice.ts, lib/mistakes.ts)");
{
  const today: IsoDate = "2027-01-02";
  /** The last `n` days, oldest first, one task each. */
  const past = (n: number): PendingDay[] =>
    Array.from({ length: n }, (_, i) => {
      const date = addDays(today, i - n);
      return {
        id: `p@${date}`,
        on_date: date,
        title: "",
        kind: "study",
        tasks: [{ id: `t${i}`, body: "x" }],
        questions: [],
      } as PendingDay;
    });
  ok(postRack([], today).holes.length === 0, "nothing left: no pigeonholes");
  const one = postRack(past(1), today);
  ok(one.unit === "day" && one.holes.length === 1, "one day: one hole, no All days");
  const few = postRack(past(11), today);
  ok(
    few.unit === "day" && few.holes.length === HOLES_MAX && few.holes[0].key === "all" && few.holes[0].left === 11,
    "up to 11 days: a hole each after All days",
  );
  ok(few.holes[1].days[0].on_date === "2027-01-01", "the newest day comes first");
  const weeks = postRack(past(38), today);
  ok(weeks.unit === "week" && weeks.holes[0].name === "28 Dec to 1 Jan", "more: a hole per week, ended by yesterday");
  for (const n of [1, 5, 11, 12, 38, 80, 100, 216, 365, 900]) {
    const { holes } = postRack(past(n), today);
    const held = holes.filter((hole) => hole.key !== "all").flatMap((hole) => hole.days);
    ok(
      holes.length <= HOLES_MAX && held.length === n && new Set(held).size === n,
      `${n} days: at most ${HOLES_MAX} holes, every day in one of them`,
    );
  }
  ok(postRack(past(216), today).unit === "month", "a long backlog: a hole per month");
  ok(postRack(past(900), today).holes.at(-1)!.name === "Earlier", "the oldest months share one");
  ok(leftOn(past(4)) === 4, "leftOn counts tasks and questions");
  ok(envelopesIn(0, 9) === 0 && envelopesIn(1, 900) === 1 && envelopesIn(900, 900) === 8, "envelopes: 1 to 8");

  const row = (id: string, on: IsoDate | null, skipped: 0 | 1 = 0) => ({
    id,
    stem: id,
    topic: "T",
    subject: "S",
    revisit_on: on,
    skipped,
  });
  const base = { title: "", kind: "study" as const, revisits: [] };
  const days: Parameters<typeof mendPatches>[0] = [
    { ...base, day_id: "b", on_date: "2027-01-01", questions: [row("a", today), row("b", addDays(today, 1))] },
    {
      ...base,
      day_id: "a",
      on_date: "2026-12-20",
      questions: [
        row("a", "2026-12-25"),
        row("c", "2026-12-26", 1),
        row("d", null),
        row("e", addDays(today, 2)),
        row("f", addDays(today, 7)),
        row("g", addDays(today, 8)),
      ],
    },
  ];
  const patches = mendPatches(days);
  ok(patches.length === 7, "a question on two days is one patch");
  ok(patches.find((patch) => patch.id === "a")!.from === "2027-01-01", "…with its latest day");
  const piles = mendPiles(patches, today);
  ok(
    piles.map((pile) => `${pile.key}:${pile.patches.map((patch) => patch.id).join("")}`).join() ===
      "due:ca,tomorrow:b,after:e,week:f,later:g,off:d",
    "six piles by return date, the longest waiting first",
  );
  ok(piles[0].late === 1 && piles.slice(1).every((pile) => pile.late === 0), "late = should be back before today");
  ok(mendPiles([], today).length === 0, "no mistakes: no piles");
}
