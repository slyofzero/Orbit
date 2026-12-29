// check.ts section: page titles. Run: bun run check
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PAGES, pageTitle } from "@/lib/pageTitle";
import { ok } from "@/scripts/checks/helpers";

console.log("page titles (lib/pageTitle.ts)");
{
  const t = (path: string, query = "", detail?: string | null) => pageTitle(path, new URLSearchParams(query), detail);
  ok(t("/") === "Orbit", "home is just Orbit");
  ok(t("/plan") === "Plan · Orbit", "a page: name · Orbit");
  ok(t("/plan/") === "Plan · Orbit", "a trailing slash is ignored");
  ok(t("/today") === "Today · Orbit", "Today's first tab needs no name");
  ok(t("/today", "tab=left-over") === "Left over · Today · Orbit", "the tab comes first");
  ok(
    t("/practice/pack", "tab=nonsense") === "Questions · Question pack · Orbit",
    "an unknown tab falls back to the default",
  );
  ok(t("/progress/numbers", "tab=topics") === "Subjects & topics · Your numbers · Orbit", "tabs of the numbers");
  ok(t("/progress/numbers", "q=q1") === "Question history · Orbit", "one question's history");
  ok(t("/routine", "day=2026-12-02") === "2026-12-02 · Routine · Orbit", "another day's routine");
  ok(
    t("/practice/pack", "tab=mock-tests&mock=m1") === "Mock test · Question pack · Orbit",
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

  // every page in app/(app)/ is listed in PREFETCH (components/app/AppFrame.tsx)
  const appPages: string[] = [];
  const walkApp = (dir: string, route: string) => {
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      if (statSync(full).isDirectory()) walkApp(full, f.startsWith("(") ? route : `${route}/${f}`);
      else if (f === "page.tsx") appPages.push(route || "/");
    }
  };
  walkApp(join("app", "(app)"), "");
  const frameSrc = readFileSync(join("components", "app", "AppFrame.tsx"), "utf8");
  const prefetchBlock = /const PREFETCH\s*=\s*\[([\s\S]*?)\];/.exec(frameSrc)?.[1] ?? "";
  const prefetched = new Set([...prefetchBlock.matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  const missingPrefetch = appPages.filter((r) => !prefetched.has(r));
  ok(
    missingPrefetch.length === 0,
    `every app page is in PREFETCH${missingPrefetch.length ? ": missing " + missingPrefetch.join(", ") : ""}`,
  );
}
