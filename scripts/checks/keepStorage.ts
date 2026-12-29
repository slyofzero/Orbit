// check.ts section: keepStorage. Run: bun run check
import {
  ASK_EVERY_MS,
  askToKeep,
  readStorage,
  shouldAskToKeep,
  storageAbout,
  type StorageState,
} from "@/lib/keepStorage";
import { ok } from "@/scripts/checks/helpers";

console.log("keepStorage");
{
  const now = 10 * ASK_EVERY_MS;
  const ask = (state: StorageState, path = "/today", askedAt: number | null = null) =>
    shouldAskToKeep({ state, path, askedAt, now });
  ok(ask("may_clear") && !ask("kept") && !ask("unknown"), "asks only when the browser may clear the data");
  ok(
    !ask("may_clear", "/exam") && !ask("may_clear", "/") && ask("may_clear", "/practice"),
    "never asks during a test or on the welcome screen",
  );
  ok(
    !ask("may_clear", "/today", now - ASK_EVERY_MS + 1) &&
      ask("may_clear", "/today", now - ASK_EVERY_MS) &&
      ask("may_clear", "/today", now + 1),
    "asks again after a week (or if the clock was set back), not sooner",
  );

  const kept = await readStorage({
    persisted: async () => true,
    estimate: async () => ({ usage: 5_000_000, quota: 9_000_000_000 }),
  });
  ok(
    kept.state === "kept" && kept.usage === 5_000_000 && kept.quota === 9_000_000_000,
    "reads the state and the space",
  );
  const none = await readStorage(undefined);
  const broken = await readStorage({
    persisted: () => Promise.reject(new Error("blocked")),
    estimate: () => Promise.reject(new Error("blocked")),
  });
  ok(
    none.state === "unknown" && broken.state === "unknown" && broken.usage === null,
    "a browser that can't say (or refuses to) gives unknown, not an error",
  );
  ok(
    (await askToKeep({ persist: async () => true })) &&
      !(await askToKeep({ persist: async () => false })) &&
      !(await askToKeep({ persist: () => Promise.reject(new Error("blocked")) })) &&
      !(await askToKeep(undefined)),
    "asking: true only when the browser agreed",
  );
  ok(
    storageAbout({ state: "may_clear", usage: null, quota: null }).includes("Daily backup") &&
      storageAbout(kept).includes("Using ") &&
      !storageAbout(none).includes("Using "),
    "the text points to Daily backup when the data isn't kept, and shows the space when known",
  );
}
