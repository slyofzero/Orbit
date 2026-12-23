// check.ts section: when cosmic events play in the app. Run: bun run check
import { COSMIC_EVENTS, APP_EVENT_IDS } from "@/components/background/cosmos/events";
import { ANY_EVENT, draw, enqueue, FIRST_WAIT, NEXT_WAIT, waitMs } from "@/lib/cosmicSchedule";
import { rng } from "@/lib/cosmos";
import { ok } from "@/scripts/checks/helpers";

console.log("cosmic schedule (lib/cosmicSchedule.ts)");
{
  ok(enqueue([], false, ANY_EVENT)?.join() === ANY_EVENT, "enqueue: nothing playing takes a request");
  ok(enqueue(["a"], true, "b")?.join() === "a,b", "enqueue: one playing, one waiting: room for a third");
  ok(enqueue(["a", "b"], true, "c") === null, "enqueue: three playing or waiting: no more");
  ok(enqueue(["a", "b", "c"], false, "d") === null, "enqueue: three waiting: no more");
  const r = rng(3);
  const first = Array.from({ length: 50 }, () => waitMs(r, FIRST_WAIT));
  ok(
    first.every((w) => w >= 15_000 && w < 60_000),
    "wait: the first event comes within the first minute",
  );
  const next = Array.from({ length: 50 }, () => waitMs(r, NEXT_WAIT));
  ok(
    next.every((w) => w >= 600_000 && w < 900_000),
    "wait: then 10 to 15 minutes after the last ended",
  );

  const ids = ["a", "b", "c", "d"];
  let bag: string[] = [];
  let last: string | null = null;
  const order: string[] = [];
  for (let i = 0; i < 40; i++) {
    const d = draw(bag, ids, r, last);
    bag = d.bag;
    last = d.id;
    order.push(d.id);
  }
  ok(
    [0, 4, 8, 36].every((k) => new Set(order.slice(k, k + 4)).size === 4),
    "draw: every event plays once before any plays again",
  );
  ok(
    order.every((id, i) => i === 0 || id !== order[i - 1]),
    "draw: never the same one twice in a row",
  );
  ok(draw(["gone", "b"], ids, r, null).id === "b", "draw: an id no longer offered is skipped");
  ok(draw([], ["a"], r, "a").id === "a", "draw: one event still plays again");

  ok(
    APP_EVENT_IDS.length === COSMIC_EVENTS.length - 5 &&
      !APP_EVENT_IDS.some((id) => ["rocket", "impact", "solarStorm", "blackHole", "nebula"].includes(id)),
    "app events: every event but the unfinished ones and those held back for their memory",
  );
}
