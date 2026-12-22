// check.ts section: cosmic event timing. Run: bun run check
import { COSMIC_EVENTS } from "@/components/background/cosmos/events";
import { advance, crossed, envelope, fade, frameDue, phase, rgba, rng, solveT } from "@/lib/cosmos";
import { ok } from "@/scripts/checks/helpers";

console.log("cosmic events (lib/cosmos.ts)");
{
  ok(
    phase(0.1, 0.25, 0.75) === 0 && phase(0.5, 0.25, 0.75) === 0.5 && phase(0.9, 0.25, 0.75) === 1,
    "phase: before, middle, after",
  );
  ok(phase(0.5, 0.5, 0.5) === 1 && phase(0.4, 0.5, 0.5) === 0, "phase: an empty span is a step");
  ok(envelope(0, 0.2, 0.2) === 0 && envelope(1, 0.2, 0.2) === 0, "envelope: 0 at both ends");
  ok(envelope(0.5, 0.2, 0.2) === 1 && envelope(0.1, 0.2, 0.2) === 0.5, "envelope: full in the middle, half way up");
  ok(envelope(0, 0, 0.3) === 1, "envelope: no rise starts at full");
  ok(fade(0, 20000) === 0 && fade(1, 20000) === 0 && fade(0.5, 20000) === 1, "fade: 0 at both ends, full between");
  ok(
    fade(0.1, 20000) > 0 && fade(0.1, 20000) < 0.5 && fade(0.2, 20000) === 1,
    "fade: eases in over 4 s of a 20 s event",
  );
  ok(fade(0.95, 20000) > 0 && fade(0.95, 20000) < 1, "fade: still easing out 1 s before the end");
  ok(fade(0.3, 5000) < 1 && fade(0.5, 5000) === 1, "fade: a short event gives each side at most 40%");
  ok(fade(0.999, 20000, 4, 0) === 1, "fade: no fade out stays full to the end");
  const a = rng(7);
  const first = [a(), a(), a()];
  const r = rng(7);
  const again = [r(), r(), r()];
  ok(again.join() === first.join(), "rng: same seed, same numbers");
  ok(again.every((x) => x >= 0 && x < 1) && rng(8)() !== first[0], "rng: in [0, 1), another seed differs");
  ok(rgba("#ff8000", 0.5) === "rgba(255,128,0,0.5)" && rgba("#000000", 2) === "rgba(0,0,0,1)", "rgba");
  ok(advance(0.5, 1000, 4000, 1, false).t === 0.75, "advance: 1 s of a 4 s event");
  ok(advance(0.5, 1000, 4000, 0.5, false).t === 0.625, "advance: half speed");
  const end = advance(0.9, 1000, 4000, 1, false);
  ok(end.done && end.t === 1, "advance: stops at the end");
  const wrap = advance(0.9, 1000, 4000, 1, true);
  ok(!wrap.done && Math.abs(wrap.t - 0.15) < 1e-9, "advance: loops back to the start");
  ok(
    advance(0, -16, 4000, 1, false).t === 0,
    "advance: a negative step (first frame older than setup) never goes below 0",
  );
  const ids = COSMIC_EVENTS.map((e) => e.id);
  ok(new Set(ids).size === ids.length && ids.length > 0, "events: ids are unique");
  ok(
    COSMIC_EVENTS.every((e) => e.ms >= 3000 && e.ms <= 40000 && e.name && e.about),
    "events: each has a name, a line about it and a 3 to 40 s length",
  );
  ok(
    COSMIC_EVENTS.every((e) => e.frame || e.draw),
    "events: each draws something (a 3D frame, a 2D draw, or both)",
  );

  // moments: what each frame passes, and when a path reaches a value
  const ats = [0.6, 0.2, 0.4];
  ok(crossed(0.1, 0.5, ats).join() === "1,2", "crossed: the moments passed, in the order they happen");
  ok(crossed(0.2, 0.4, ats).join() === "2", "crossed: after the start, up to and including the end");
  ok(crossed(0.5, 0.5, ats).length === 0, "crossed: no movement passes nothing");
  ok(crossed(-1, 1, [0, 1]).join() === "0,1", "crossed: from before 0 takes a moment at 0");
  // draws in 10 s when the screen refreshes `hz` times a second
  const draws = (hz: number) => {
    let last = -Infinity;
    let n = 0;
    for (let i = 0; i < hz * 10; i++) {
      const due = frameDue((i * 1000) / hz, last, 30);
      if (due !== null) {
        last = due;
        n++;
      }
    }
    return n;
  };
  ok(
    [60, 75, 120, 144, 165].every((hz) => Math.abs(draws(hz) - 300) <= 3),
    "frameDue: 30 draws a second on any fast screen",
  );
  ok(Math.abs(draws(24) - 240) <= 1, "frameDue: a slower screen draws on every refresh");
  ok(frameDue(60_000, 100, 30) === 60_000, "frameDue: after a long pause it starts afresh");
  ok(Math.abs(solveT((t) => t * t, 0.25) - 0.5) < 1e-9, "solveT: a rising path");
  ok(Math.abs(solveT((t) => 1 - t, 0.3, 0.5, 1) - 0.7) < 1e-9, "solveT: a falling path, in a span");
  const all = COSMIC_EVENTS.flatMap((e) => (e.moments ?? []).map((m) => ({ e, m })));
  ok(
    COSMIC_EVENTS.every((e) => (e.moments ?? []).length > 0),
    "events: each has at least one moment for the page to react to",
  );
  ok(
    all.every(({ m }) => /^[a-z]+(-[a-z]+)*$/.test(m.id) && m.id !== "start" && m.id !== "end" && m.about),
    "moments: short kebab-case ids (not start / end, which every play sends) with a line about them",
  );
  ok(
    all.every(({ m }) => typeof m.at === "function" || (m.at > 0 && m.at < 1)),
    "moments: fixed ones fall inside the play",
  );
  const at = (id: string, mo: string) => {
    const m = COSMIC_EVENTS.find((e) => e.id === id)?.moments?.find((x) => x.id === mo);
    return typeof m?.at === "number" ? m.at : NaN;
  };
  const tot = at("eclipse", "totality");
  const day = at("eclipse", "daylight");
  ok(tot < 0.5 && day > 0.5 && Math.abs(tot + day - 1) < 1e-6, "eclipse: totality and daylight either side of mid");
  ok((day - tot) * 35 > 3 && (day - tot) * 35 < 6, "eclipse: totality lasts about 4 s");
  const [inn, mid, out] = ["enters", "middle", "leaves"].map((m) => at("transit", m));
  ok(inn < mid && mid < out && Math.abs(inn + out - 2 * mid) < 1e-9, "transit: enters, middle, leaves in order");
}
