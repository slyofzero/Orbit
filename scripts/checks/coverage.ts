// The last check: every named query ran somewhere above, and lists the tables it uses (scripts/checks/watch.ts).
import { QUERIES } from "@/lib/db/queries";
import { ok } from "@/scripts/checks/helpers";
import { ran, tablesRead, tableWritten, unlisted } from "@/scripts/checks/watch";

console.log("query coverage");
{
  ok(
    [...tablesRead("SELECT 1 FROM v_days d")].sort().join() === "plan_day_kinds,plan_days",
    "a view counts as its tables",
  );
  ok(tableWritten("INSERT OR IGNORE INTO tags (id) VALUES (?)") === "tags", "a write is seen");
  const never = Object.keys(QUERIES).filter((n) => !ran.has(n));
  ok(
    !never.length,
    `all ${Object.keys(QUERIES).length} named queries ran in these checks${never.length ? `; not: ${never.join(", ")}` : ""}`,
  );
  ok(
    !unlisted.size,
    `every query lists the tables it uses${unlisted.size ? `; missing: ${[...unlisted].join(", ")}` : ""}`,
  );
}
