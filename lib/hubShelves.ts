// The shelves of Orbit Hub, one entry each: the only list of them. A new kind of item starts here; then it needs a
// stall below (HUB_STALLS) with a drawing in components/hub/HubGood.tsx (the type check asks for it) and a way to be read and added (lib/hub.ts,
// components/hub/HubPage.tsx). Kept apart from lib/hub.ts so the page title can use it without the file parsers.

export const HUB_SHELVES = {
  plan: { slug: "plans", name: "Plans", about: "Day-by-day plans that go straight onto Today and Plan." },
  mock: { slug: "mock-tests", name: "Mock tests", about: "Full papers to sit in one go, with a timer." },
  bank: { slug: "question-banks", name: "Question banks", about: "Sets of questions to practise by topic." },
} as const;
export type HubShelf = keyof typeof HUB_SHELVES;

/** The stalls of the Hub's bazaar, in the order the front page shows them: the shelves, with the sets of only
 *  programming problems on a stall of their own. */
export const HUB_STALLS = {
  bank: HUB_SHELVES.bank.name,
  plan: HUB_SHELVES.plan.name,
  programming: "Programming",
  mock: HUB_SHELVES.mock.name,
} as const;
export type HubStallKey = keyof typeof HUB_STALLS;

/** Which stall an item stands on. */
export const stallOf = (
  entry: { kind: "plan" } | { kind: "questions"; shelf: "bank" | "mock"; practice: number; programming: number },
): HubStallKey => {
  if (entry.kind === "plan") return "plan";
  if (entry.shelf === "mock") return "mock";
  return entry.programming > 0 && entry.practice === 0 ? "programming" : "bank";
};

/** In the order the front page shows them. */
export const HUB_SHELF_LIST = Object.keys(HUB_SHELVES) as HubShelf[];
/** However many shelves there are, the front page keeps its length: this many shortcuts, and this many open shelves.
 *  The rest are under Explore shelves. */
export const FRONT_SHORTCUTS = 7;
export const FRONT_ROWS = 3;

/** Explore shelves: by name, A to Z. */
export const shelvesByName = (shelves: HubShelf[]): HubShelf[] =>
  [...shelves].sort((a, b) => HUB_SHELVES[a].name.localeCompare(HUB_SHELVES[b].name, "en"));

/** What `?shelf=` shows: one shelf, "all" (Explore shelves), or null (the front page, also for an unknown name). */
export function shelfFromUrl(value: string | null): HubShelf | "all" | null {
  if (value === "all") return "all";
  return HUB_SHELF_LIST.find((s) => HUB_SHELVES[s].slug === value) ?? null;
}

/** The address of a Hub view; `picked` = filter values (hubFacets). */
export function hubUrl(shelf: HubShelf | "all" | null, picked: string[] = []): string {
  const q = new URLSearchParams();
  if (shelf) q.set("shelf", shelf === "all" ? "all" : HUB_SHELVES[shelf].slug);
  for (const p of picked) q.append("f", p);
  const text = q.toString();
  return text ? `/hub?${text}` : "/hub";
}
