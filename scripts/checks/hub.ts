// check.ts section: Orbit Hub. Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { addDays, daysBetween, weekday } from "@/lib/dates";
import { QUERIES } from "@/lib/db/queries";
import {
  hubCount,
  hubEntry,
  hubFacets,
  hubFacts,
  hubFilter,
  hubSize,
  hubText,
  parseHubIndex,
  planStartingOn,
} from "@/lib/hub";
import { HUB_SHELF_LIST, HUB_SHELVES, hubUrl, shelfFromUrl, shelvesByName } from "@/lib/hubShelves";
import { pageTitle } from "@/lib/pageTitle";
import { parsePlanFile } from "@/lib/planFile";
import { sampleFile } from "@/lib/samplePacks";
import { bunSql, count, freshDb, ok } from "@/scripts/checks/helpers";
import { buildHubIndex } from "@/scripts/hub";

console.log("Orbit Hub (lib/hub.ts, public/hub/)");
{
  const HUB = join(import.meta.dir, "..", "..", "public", "hub");
  const indexText = hubText(readFileSync(join(HUB, "index.json"), "utf8"));
  const built = buildHubIndex();
  ok(built.errors.length === 0, `every hub file can be published ${built.errors.join(" ")}`);
  ok(built.text === indexText, "index.json is up to date (if not: bun run hub)");
  const raw = JSON.parse(indexText) as { entries: Record<string, unknown>[] };
  const entries = parseHubIndex(raw)!;
  ok(entries.length === raw.entries.length && entries.length > 0, "the page reads every entry");
  ok(
    entries.every((e) => (e.description || e.origin) && hubFacts(e).length > 0),
    "every entry says what it is or where it is from, and has facts",
  );
  ok(new Set(entries.map((e) => e.name)).size === entries.length, "no two entries share a name");

  // every file goes in through the real importers of an empty Orbit
  // (question files first, as the page does for a plan: a plan's links need its questions)
  // HUB_PART=k/n (set by hand, to split the work) does one part of the files: a plan always with the question files it uses
  const [part, parts] = (process.env.HUB_PART ?? "0/1").split("/").map(Number);
  const plans = entries.filter((e) => e.kind === "plan");
  const used = new Set(plans.flatMap((e) => e.uses.map((u) => u.file)));
  const rest = entries.filter((e) => e.kind !== "plan" && !used.has(e.file));
  const mine =
    parts === 1
      ? entries
      : part === 0
        ? entries.filter((e) => e.kind === "plan" || used.has(e.file))
        : rest.filter((_, i) => i % (parts - 1) === part - 1);
  const db = freshDb();
  const sql = bunSql(db);
  const status = () =>
    QUERIES["hub.have"].run(sql, {
      banks: entries.flatMap((e) => (e.kind === "questions" ? [{ file: e.file, probe: e.probe }] : [])),
    });
  for (const e of [...mine].sort((a, b) => (a.kind === "plan" ? 1 : 0) - (b.kind === "plan" ? 1 : 0))) {
    const text = hubText(readFileSync(join(HUB, e.file), "utf8"));
    if (e.kind === "plan") {
      const r = QUERIES["plan.import"].run(sql, { text: planStartingOn(text, "2027-03-03") });
      ok(r.ok && r.days === e.days && r.tasks === e.tasks, `${e.file} imports whole`);
      ok(status().plan === e.name, "  …and shows as your plan");
      const linked = count(
        db,
        "SELECT count(DISTINCT question_id) AS n FROM v_day_questions JOIN v_days d ON d.id = day_id JOIN plans p ON p.id = d.plan_id WHERE p.is_active = 1",
      );
      ok(r.ok && linked === e.questions, `  …with every linked question (${linked} of ${e.questions})`);
      ok(
        e.uses.every((u) => entries.some((x) => x.file === u.file)) &&
          e.uses.reduce((n, u) => n + u.questions, 0) === e.questions,
        "  …and the files it uses cover them",
      );
    } else {
      const p = { text, fileName: e.file, fileHash: e.hash, label: e.name, keepIds: true };
      const r = QUERIES["pack.import"].run(sql, p);
      ok(r.ok && r.total + r.existing === e.practice + e.programming + e.mockQuestions, `${e.file} imports whole`);
      const st = status();
      ok(
        st.packs.includes(e.hash) &&
          (e.shelf === "mock" ? st.mocks.includes(e.name) : !e.probe.length || st.banks.includes(e.file)),
        "  …and shows as already added",
      );
      ok(!QUERIES["pack.import"].run(sql, p).ok, "  …and isn't added twice");
    }
  }
  if (part === 0) ok(count(db, "SELECT count(*) AS n FROM plans WHERE is_active = 1") === 1, "one active plan");

  // two banks added one after the other: each keeps its own restore point, so Undo takes back only the last one
  const bank = (n: number) =>
    QUERIES["pack.import"].run(sql, {
      text: JSON.stringify(sampleFile("question", n)),
      fileName: null,
      fileHash: null,
      label: `Bank ${n}`,
    });
  bank(1);
  bank(2);
  const newest = QUERIES["restore.newest"].run(sql, undefined)!;
  ok(newest.label === "Before adding Bank 2", "a bank's restore point carries its name");
  ok(QUERIES["restore.rollback"].run(sql, { id: newest.id }).ok, "Undo after the second bank");
  ok(
    count(db, "SELECT count(*) AS n FROM v_banks WHERE name = 'Sample question 1'") === 1 &&
      count(db, "SELECT count(*) AS n FROM v_banks WHERE name = 'Sample question 2'") === 0,
    "  …keeps the first one",
  );

  // moving a plan's dates
  const plan = JSON.stringify({
    format: "orbit-plan",
    name: "P",
    milestones: [{ name: "Exam", date: "2026-01-14" }],
    days: [
      { from: "2026-01-05", to: "2026-01-11", weekdays: ["sat"], title: "Light 2026-01-05" },
      { date: "2026-01-05", title: "Start" },
      { date: "2026-01-14", title: "Exam", kind: "exam" },
    ],
  });
  const a = parsePlanFile(plan).plan!;
  const b = parsePlanFile(planStartingOn(plan, "2028-02-28")).plan!; // over a leap day
  ok(b.starts_on === "2028-02-28", "the plan starts on the day picked");
  ok(daysBetween(b.starts_on, b.ends_on) === daysBetween(a.starts_on, a.ends_on), "it stays as long");
  ok(b.milestones[0].date === addDays("2028-02-28", 9), "milestones move along");
  ok(weekday(b.days.find((d) => d.title.startsWith("Light"))!.date) === 5, "a Saturday stays a Saturday");
  ok(
    b.days.some((d) => d.title === "Light 2026-01-05"),
    "a date in the words is left alone",
  );
  ok(planStartingOn(plan, "2026-01-05") === plan, "same first day: the file as it is");
  ok(planStartingOn("nope", "2026-01-05") === "nope", "a broken file is left for the importer to refuse");

  // what the index script refuses
  const linked = JSON.stringify({ name: "P", days: [{ date: "2026-01-05", title: "x", questions: ["q_1"] }] });
  const h = "a".repeat(64);
  ok(
    !hubEntry("plan", "plans/x.json", linked, h, "2026-01-01").entry,
    "a plan with links to questions in no hub file is refused",
  );
  const qid = "q_0123456789ab";
  const own = JSON.stringify({
    name: "P",
    hub: { group: "G", origin: "Mine", dates: "any", tags: ["JEE", 5] },
    days: [{ date: "2026-01-05", title: "x", tasks: ["Take Mock 7"], questions: [qid] }],
  });
  const has = { questions: new Map([[qid, "questions/a.json"]]), mocks: new Map([["Mock 7", "questions/m.json"]]) };
  const o = hubEntry("plan", "plans/x.json", own, h, "2026-01-01", undefined, has).entry;
  ok(
    o?.kind === "plan" &&
      o.questions === 1 &&
      JSON.stringify(o.uses) ===
        '[{"file":"questions/a.json","questions":1},{"file":"questions/m.json","questions":0}]',
    "a plan lists the banks its links are in and the mocks its tasks name",
  );
  ok(
    o?.kind === "plan" && o.group === "G" && o.origin === "Mine" && o.dates === "any" && o.tags.join() === "JEE",
    "a file's own words are used",
  );
  ok(!hubEntry("plan", "plans/My Plan.json", plan, h, "2026-01-01").entry, "a file name with spaces is refused");
  const first = hubEntry("plan", "plans/x.json", plan, h, "2026-01-01").entry!;
  ok(first.kind === "plan" && first.dates === "fixed", "a new plan keeps its real dates");
  const again = hubEntry("plan", "plans/x.json", plan, h, "2026-02-02", {
    ...first,
    dates: "any",
    tags: ["GATE"],
    description: "Mine",
  } as typeof first).entry!;
  ok(
    again.kind === "plan" &&
      again.dates === "any" &&
      again.tags.join() === "GATE" &&
      again.description === "Mine" &&
      again.added === "2026-01-01",
    "hand-written words, dates and the added day are kept",
  );

  // finding things
  ok(
    entries.every((e) => e.tags.length > 0),
    "every entry has a tag",
  );
  const facets = hubFacets(entries);
  ok(
    [...facets.tag, ...facets.subject, ...facets.from].every(
      (f) => hubFilter(entries, { picked: [f.value] }).length === f.count && f.count > 0,
    ),
    "each filter choice finds as many as it says",
  );
  ok(hubFilter(entries, {}).length === entries.length, "no filter: everything");
  const q0 = entries.find((e) => e.kind === "questions")!;
  const mini = [
    { ...first, name: "Physics plan", tags: ["JEE"], uses: [{ file: q0.file, questions: 1 }] },
    { ...q0, name: "Waves", tags: ["JEE", "Previous papers"], group: "A", subjects: ["Physics"], shelf: "bank" },
    {
      ...q0,
      file: "questions/z.json",
      name: "Cells",
      tags: ["NEET"],
      group: "B",
      subjects: ["Biology"],
      shelf: "mock",
    },
  ] as typeof entries;
  const names = (f: Parameters<typeof hubFilter>[1]) =>
    hubFilter(mini, f)
      .map((e) => e.name)
      .join();
  ok(names({ picked: ["tag:JEE", "tag:NEET"] }) === "Physics plan,Waves,Cells", "two tags: either one");
  ok(names({ picked: ["tag:JEE", "from:A"] }) === "Waves", "a tag and a source: both");
  ok(names({ picked: ["subject:Physics"] }) === "Physics plan,Waves", "a plan has the subjects of the files it uses");
  ok(names({ query: "  PHYS jee " }) === "Physics plan,Waves" && names({ query: "zzz" }) === "", "search: every word");
  ok(names({ shelf: "mock" }) === "Cells" && names({ shelf: "mock", query: "waves" }) === "", "one shelf");
  ok(
    hubFacets(mini, "mock")
      .tag.map((f) => f.label)
      .join() === "NEET" && hubFacets(mini, "plan").subject[0].label === "Physics",
    "a shelf's filter offers only what is on it",
  );

  // shelves and their addresses
  const slugs = HUB_SHELF_LIST.map((s) => HUB_SHELVES[s].slug as string);
  ok(new Set(slugs).size === slugs.length && !slugs.includes("all"), "every shelf has its own address");
  const at = (url: string) => new URL(url, "http://x").searchParams;
  ok(
    HUB_SHELF_LIST.every((s) => shelfFromUrl(at(hubUrl(s)).get("shelf")) === s) &&
      shelfFromUrl(at(hubUrl("all")).get("shelf")) === "all",
    "a shelf's address opens that shelf",
  );
  ok(hubUrl(null) === "/hub" && shelfFromUrl(null) === null && shelfFromUrl("nope") === null, "the front page");
  const f = ["subject:Maths & Stats", "tag:GATE"];
  ok(at(hubUrl("bank", f)).getAll("f").join("|") === f.join("|"), "the filter survives in the address");
  const names2 = shelvesByName(HUB_SHELF_LIST).map((s) => HUB_SHELVES[s].name);
  ok(names2.join() === [...names2].sort().join(), "Explore shelves goes from A to Z");
  ok(
    pageTitle("/hub", at(hubUrl("mock"))) === "Mock tests · Hub · Orbit" &&
      pageTitle("/hub", at(hubUrl("all"))) === "Shelves · Hub · Orbit" &&
      pageTitle("/hub", at("/hub")) === "Hub · Orbit",
    "the tab's title names the shelf",
  );
  ok(hubCount(mini[0]) === `${first.kind === "plan" ? first.span : 0} days`, "a plan's card says how long it is");

  // reading an index
  const good = { format: "orbit-hub", version: 1, entries: [first] };
  ok(parseHubIndex(good)?.length === 1, "a good entry is read");
  ok(
    parseHubIndex({ ...good, entries: [{ ...first, file: "plans/../../x.json" }, { ...first, kind: "?" }, first] })
      ?.length === 1,
    "entries it can't read are left out",
  );
  ok(parseHubIndex({ entries: [] }) === null && parseHubIndex("x") === null, "not a hub index: null");
  ok(hubText("\uFEFFa\r\nb") === "a\nb", "line endings don't change the hash");
  ok(hubSize(300) === "1 KB" && hubSize(28_400) === "28 KB" && hubSize(4_210_000) === "4.2 MB", "sizes");
}
