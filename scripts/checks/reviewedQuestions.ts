// Checks for lib/reviewedQuestions.ts (localStorage review tracker for wrong/skipped questions).
import { ok } from "@/scripts/checks/helpers";
import { parseReviewedMap, toggleReviewedId } from "@/lib/reviewedQuestions";

console.log("\nreviewedQuestions");

ok(Object.keys(parseReviewedMap(null)).length === 0, "null raw returns empty map");
ok(Object.keys(parseReviewedMap("{bad json")).length === 0, "invalid JSON returns empty map");
ok(Object.keys(parseReviewedMap("[]")).length === 0, "non-object JSON returns empty map");

const parsed = parseReviewedMap(
  JSON.stringify({
    "2026-12-29": ["q_1", "q_2", "q_1", "", 42],
    "not-a-date": ["q_3"],
    "2026-12-30": [],
    "2026-12-31": "nope",
  }),
);
ok(
  Object.keys(parsed).length === 1 && parsed["2026-12-29"].join(",") === "q_1,q_2",
  "filters invalid dates, non-arrays, empties, and deduplicates question IDs",
);

const added = toggleReviewedId(new Set(["q_1"]), "q_2");
ok(added.has("q_1") && added.has("q_2") && added.size === 2, "toggleReviewedId adds missing ID");

const removed = toggleReviewedId(added, "q_1");
ok(!removed.has("q_1") && removed.has("q_2") && removed.size === 1, "toggleReviewedId removes existing ID");
ok(added.has("q_1"), "toggleReviewedId does not mutate original set");
