// check.ts section: cosmic event timing. Run: bun run check
import { COSMIC_EVENTS } from "@/components/background/cosmos/events";
import { advance, envelope, fade, phase, rgba, rng } from "@/lib/cosmos";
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
}
