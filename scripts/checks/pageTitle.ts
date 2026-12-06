// check.ts section: page titles. Run: bun run check
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PAGES, pageTitle } from "@/lib/pageTitle";
import { ok } from "@/scripts/checks/helpers";

console.log("page titles (lib/pageTitle.ts)");
{
  const t = (path: string, query = "", detail?: string | null) => pageTitle(path, new URLSearchParams(query), detail);
  ok(t("/") === "Orbit", "home is just Orbit");
  ok(t("/dashboard") === "Dashboard · Orbit", "a page: name · Orbit");
  ok(t("/dashboard/") === "Dashboard · Orbit", "a trailing slash is ignored");
  ok(t("/planner") === "Next 3 days · Planner · Orbit", "no ?tab= shows the default tab");
  ok(t("/planner", "tab=full_plan") === "Full plan · Planner · Orbit", "the tab comes first");
  ok(t("/planner", "tab=nonsense") === "Next 3 days · Planner · Orbit", "an unknown tab falls back to the default");
  ok(t("/stats", "tab=topics") === "Subjects & topics · Stats · Orbit", "stats tabs");
  ok(
    t("/practice/manage", "tab=mock-tests&mock=m1") === "Mock test · Manage pack · Orbit",
    "an open mock in Manage pack",
  );
  ok(
    t("/exam", "mock=m1", "Full mock 1") === "Full mock 1 · Mock instructions · Orbit",
    "exam intro with the mock's name",
  );
  ok(t("/exam", "attempt=a1") === "Mock test · Orbit", "the exam itself");
  ok(
    t("/practice/session", "topic=t", "**Graphs** $G$") === "Graphs G · Topic practice · Orbit",
    "markdown and maths marks dropped",
  );
  ok(t("/practice/session", "", "   ") === "Topic practice · Orbit", "a blank detail is left out");
  ok(t("/practice/day", "date=2026-12-02") === "2026-12-02 · Day practice · Orbit", "the day's date");
  ok(t("/practice/day", "date=2026-12-02&mistakes=1") === "2026-12-02 · Mistake log · Orbit", "a day's Mistake log");
  ok(t("/some-new_page") === "Some new page · Orbit", "an unknown page gets a name from its path");

  // every page in app/ has its own name (not the fallback)
  const pages: string[] = [];
  const walk = (dir: string, route: string) => {
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      if (statSync(full).isDirectory()) walk(full, f.startsWith("(") ? route : `${route}/${f}`);
      else if (f === "page.tsx") pages.push(route || "/");
    }
  };
  walk("app", "");
  const missing = pages.filter((r) => !(r in PAGES));
  ok(missing.length === 0, `every page has a title in PAGES${missing.length ? ": missing " + missing.join(", ") : ""}`);
}
