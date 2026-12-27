// check.ts section: what was said while you were away (lib/missed.ts, docs/PLANS.md §5g). Run: bun run check
import { missedText, readMissed, withMissed, type Missed } from "@/lib/missed";
import { at, ok } from "@/scripts/checks/helpers";

console.log("missed notices");
{
  const D = "2026-12-15";
  const m = (kind: Missed["kind"], hour: number, text: string): Missed => ({ kind, text, at: at(D, hour), date: D });
  const list = withMissed(withMissed([m("routine", 9, "old")], m("nudge", 10, "rest")), m("routine", 11, "new"));
  const back = readMissed(JSON.stringify(list), D);
  ok(back.map((x) => x.text).join() === "rest,new", "the newest of each kind is kept, oldest first");
  ok(readMissed(JSON.stringify(list), "2026-12-16").length === 0, "yesterday's are not shown");
  ok(
    [null, "", "nope", "{}", "[null]"].every((t) => readMissed(t, D).length === 0),
    "nothing readable: nothing to show",
  );
  ok(missedText(back[0], at(D, 10) + 60_000) === "rest", "back within a minute: as if said now");
  ok(missedText(back[0], at(D, 12)) === "While you were away, at 10:00: rest", "back later: with the time it was said");
}
