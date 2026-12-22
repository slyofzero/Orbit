// The browser tab's title for each page (components/app/PageTitle.tsx keeps document.title in step).
// Most specific first, so a narrow tab still shows what matters: "Full plan · Planner · Orbit".
// A new page: add its path to PAGES (and its tabs to TABS if it has `?tab=`).

import { HUB_SHELVES, shelfFromUrl } from "@/lib/hubShelves";

const APP = "Orbit";

/** path → page name */
export const PAGES: Record<string, string> = {
  "/": APP,
  "/onboarding": "Get started",
  "/dashboard": "Dashboard",
  "/planner": "Planner",
  "/planner/manage": "Manage plan",
  "/planner/edit": "Edit plan",
  "/practice": "Practice",
  "/practice/session": "Topic practice",
  "/practice/day": "Day practice",
  "/practice/code": "Programming",
  "/practice/review": "Mock review",
  "/practice/audit": "Mock look-through",
  "/practice/manage": "Manage pack",
  "/exam": "Mock test",
  "/stats": "Stats",
  "/stats/question": "Question history",
  "/hub": "Hub",
  "/courses": "Courses",
  "/courses/start": "Get started · Courses",
  "/courses/join": "Join · Courses",
  "/courses/teach/new": "New course · Courses",
  "/courses/c": "This week",
  "/courses/c/readings": "Readings",
  "/courses/c/reading": "Readings",
  "/courses/c/assignments": "Assignments",
  "/courses/c/assignment": "Assignments",
  "/courses/c/discussion": "Discussion",
  "/courses/c/discussion/post": "Discussion",
  "/courses/c/discussion/new": "New post",
  "/courses/teach/c": "Content",
  "/courses/teach/c/item": "Content",
  "/courses/teach/c/work": "Handed-in work",
  "/courses/teach/c/marking": "Handed-in work",
  "/courses/teach/c/share": "Share",
  "/courses/teach/c/discussion": "Discussion",
  "/courses/teach/c/discussion/post": "Discussion",
  "/courses/teach/c/discussion/new": "New post",
  "/dev": "Dev",
  "/dev/components": "Components",
  "/dev/db": "Database",
  "/dev/logos": "Logos",
  "/dev/animations": "Animations",
};

/** path → its `?tab=` values and their names; the first is the page's default tab */
const TABS: Record<string, [string, string][]> = {
  "/planner": [
    ["days", "Days"],
    ["full_plan", "Full plan"],
    ["pending", "Pending"],
    ["mistakes", "Mistake log"],
  ],
  "/practice": [
    ["topics", "Topics"],
    ["programming", "Programming"],
    ["mocks", "Mocks"],
  ],
  "/practice/manage": [
    ["questions", "Questions"],
    ["mock-tests", "Mock tests"],
    ["topics", "Topics"],
    ["upload", "Upload"],
  ],
  "/stats": [
    ["overview", "Overview"],
    ["topics", "Subjects & topics"],
    ["questions", "Questions"],
  ],
};

/** `detail`: something a page knows about itself (a topic or mock name), put first */
export function pageTitle(pathname: string, params: URLSearchParams, detail?: string | null): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/") return APP;
  const parts: string[] = [];
  // a title can't show markdown or maths: drop their marks ("**Graphs** $G$" → "Graphs G")
  const plain = detail?.replace(/[*`$]/g, "").replace(/\s+/g, " ").trim();
  if (plain) parts.push(plain);

  let page = PAGES[path];
  // the exam route: ?mock= is the instructions page, ?attempt= the exam itself
  if (path === "/exam") page = params.get("attempt") ? "Mock test" : "Mock instructions";
  // the day on a day's practice page, or its mistakes
  if (path === "/practice/day" && params.get("mistakes")) page = "Mistake log";
  if (path === "/practice/day" && params.get("date")) parts.push(params.get("date")!);
  // Manage pack with one mock open, or one question
  if (path === "/practice/manage" && params.get("mock")) parts.push("Mock test");

  // one shelf of the Hub, or the list of them
  if (path === "/hub") {
    const shelf = shelfFromUrl(params.get("shelf"));
    if (shelf) parts.push(shelf === "all" ? "Shelves" : HUB_SHELVES[shelf].name);
  }

  const tabs = TABS[path];
  if (tabs && !(path === "/practice/manage" && params.get("mock"))) {
    const raw = params.get("tab");
    const tab = tabs.find(([v]) => v === raw) ?? tabs[0];
    parts.push(tab[1]);
  }

  parts.push(page ?? fallbackName(path));
  parts.push(APP);
  return parts.join(" · ");
}

/** an unknown path: its last piece, "question-bank" → "Question bank" */
function fallbackName(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? "";
  const words = last.replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : APP;
}
