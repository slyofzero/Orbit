"use client";
// Orbit Hub (/hub): ready-made plans, mock tests and question banks, added to this browser's Orbit with one click. For
// any exam: what an item is for is a tag on it, never the page's layout.
// Every item sits on a shelf (lib/hubShelves.ts). The page has three views, each with its own address (hubUrl):
//   /hub                front page: search, filter, shortcuts to shelves, the first few shelves as sideways rows, and
//                       tiles to browse by. It doesn't grow with the number of shelves.
//   /hub?shelf=all      Explore shelves: every shelf, A to Z
//   /hub?shelf=<slug>   one shelf, with its own search and filter
// All three have the app's usual page top (title left, buttons right, then a toolbar).
// For comparing only: /hub?layout=centred shows the front page's older, centred top. Links inside the Hub keep `layout`.
// Once the owner is happy with the left one, delete the centred one and the parameter.
// A search or filter on the front page shows the matches grouped by shelf. The filter is in the address too (`f`).
// Cards are small (HubCard); a click opens the details (HubDetails).
// No network features: the list and the files are static (public/hub/, lib/hub.ts), and adding fetches the file and
// runs the same checked import as an upload (pack.import, plan.import), with Undo on the toast.
//   - A mock test or question bank is added at once. One that is already here says so (hub.have).
//   - A plan opens a small dialog when there is something to decide: the first day (a plan whose dates can move), which
//     of the mocks and banks it uses to add with it (HubPlan.uses), or that it replaces the plan you have. Otherwise it
//     is added at once. The pieces go in first, so the plan's links find their questions.

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Page } from "@/components/app/Page";
import { HubCard } from "@/components/hub/HubCard";
import { HUB_TONES, HubCover, type HubTone } from "@/components/hub/HubCover";
import { HubDetails } from "@/components/hub/HubDetails";
import { NavHub } from "@/components/navIcons";
import { IconArrowRight, IconChevronLeft, IconSearch } from "@/components/icons";
import { ImportCelebration, type Celebration } from "@/components/practice/ImportCelebration";
import { sha256 } from "@/components/practice/PracticeOnboarding";
import {
  Button,
  Callout,
  Card,
  Checkbox,
  DatePicker,
  Dialog,
  EmptyState,
  FilterMenu,
  Heading,
  Loading,
  ScrollRow,
  SearchField,
  Text,
  useToast,
} from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { addDays, formatLong, planToday, type IsoDate } from "@/lib/dates";
import {
  HUB_INDEX,
  hubFacets,
  hubFilter,
  hubShelf,
  hubSize,
  hubText,
  parseHubIndex,
  planStartingOn,
  type HubEntry,
  type HubFacet,
  type HubPlan,
  type HubQuestions,
} from "@/lib/hub";
import {
  FRONT_ROWS,
  FRONT_SHORTCUTS,
  HUB_SHELF_LIST,
  HUB_SHELVES,
  hubUrl,
  shelfFromUrl,
  shelvesByName,
  type HubShelf,
} from "@/lib/hubShelves";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const TILE = ["bg-accent-soft!", "bg-blue-soft!", "bg-amber-soft!", "bg-red-soft!", "bg-green-soft!"];
const NO_ENTRIES: HubEntry[] = [];

/** How many items a sideways row holds, and how many matches a shelf shows in search; See all has the rest. */
const ROW_ITEMS = 12;
const RESULTS = 12;
const shelfTone = (s: HubShelf): HubTone => HUB_TONES[HUB_SHELF_LIST.indexOf(s) % HUB_TONES.length];

/** How many of a plan's files load at a time. */
const AHEAD = 4;

const newestPoint = async () => (await dbCall("restore.newest").catch(() => null))?.id ?? null;

export function HubPage() {
  const router = useRouter();
  const params = useSearchParams();
  const view = shelfFromUrl(params.get("shelf")); // null = the front page
  const one = view === "all" ? null : view;
  const picked = params.getAll("f"); // filter values, hubFacets
  const left = params.get("layout") !== "centred"; // the front page's layout
  const url = (shelf: HubShelf | "all" | null, f?: string[]) => {
    const to = hubUrl(shelf, f);
    return left ? to : `${to}${to.includes("?") ? "&" : "?"}layout=centred`;
  };
  const toast = useToast();
  const undoChange = useUndoChange();
  const importPack = useMutation("pack.import");
  const importPlan = useMutation("plan.import");
  const [entries, setEntries] = useState<HubEntry[] | null | "failed">(null);
  const banks = useMemo(
    () =>
      Array.isArray(entries)
        ? entries.flatMap((e) => (e.kind === "questions" ? [{ file: e.file, probe: e.probe }] : []))
        : [],
    [entries],
  );
  const { data: status } = useQuery("hub.have", { banks });
  const [busy, setBusy] = useState<string | null>(null); // the file being added
  const [step, setStep] = useState<string | null>(null); // which piece of a plan is going in
  const [asking, setAsking] = useState<HubPlan | null>(null);
  const [start, setStart] = useState<IsoDate>(() => planToday());
  const [open, setOpen] = useState<HubEntry | null>(null); // whose details are open
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<Celebration | null>(null);

  const load = useCallback(async () => {
    setEntries(null);
    try {
      const r = await fetch(HUB_INDEX, { cache: "no-cache" });
      const list = r.ok ? parseHubIndex(await r.json()) : null;
      setEntries(list ?? "failed");
    } catch {
      setEntries("failed");
    }
  }, []);
  useEffect(() => void load(), [load]);

  /** The entry's file; null (with a toast) when it can't be fetched. The hash in the address skips an old copy. */
  const fetchText = async (e: HubEntry): Promise<string | null> => {
    try {
      const r = await fetch(`/hub/${e.file}?v=${e.hash.slice(0, 12)}`);
      if (r.ok) return hubText(await r.text());
    } catch {
      // offline: the same message as a missing file
    }
    toast(`**${e.name}** couldn't be loaded. Check your internet connection and try again.`, "error");
    return null;
  };

  const addQuestions = async (e: HubQuestions) => {
    setBusy(e.file);
    try {
      const text = await fetchText(e);
      if (text === null) return;
      const before = await newestPoint();
      const r = await importPack.run({
        text,
        fileName: e.file.replace("questions/", ""),
        fileHash: await sha256(text),
        label: e.name,
        keepIds: true,
      });
      if (!r) return; // the hook already showed the error
      if (!r.ok) return toast(r.errors[0], "error");
      setOpen(null);
      if (r.total || r.mocks) setLoaded({ questions: r.total, mocks: r.mocks });
      toast(
        r.total
          ? `**${r.name}** is in Practice: ${plural(r.total, "question")} added${r.existing ? `, ${r.existing} you already had` : ""}.`
          : `You already had every question of **${r.name}**${r.mocks ? `, so only its ${plural(r.mocks, "mock test")} were added` : ""}.`,
        "success",
        await undoSince(before),
      );
    } finally {
      setBusy(null);
    }
  };

  const addPlan = async (e: HubPlan, from: IsoDate | null, pieces: HubQuestions[] = []) => {
    setBusy(e.file);
    try {
      const texts: Promise<string | null>[] = [];
      for (const [i, b] of pieces.entries()) {
        // the next few files load while this one goes in
        for (let k = texts.length; k < Math.min(i + AHEAD, pieces.length); k++) texts.push(fetchText(pieces[k]));
        setStep(`Adding ${i + 1} of ${pieces.length}: **${b.name}**`);
        const text = await texts[i];
        if (text === null) return;
        const r = await importPack.run({
          text,
          fileName: b.file.replace("questions/", ""),
          fileHash: await sha256(text),
          label: `the questions of ${e.name}`, // the same for every piece, so they share one restore point
          keepIds: true,
        });
        if (!r) return;
        if (!r.ok) return toast(`**${b.name}**: ${r.errors[0]}`, "error");
      }
      setStep(null);
      const text = await fetchText(e);
      if (text === null) return;
      const before = await newestPoint();
      const r = await importPlan.run({ text: from ? planStartingOn(text, from) : text });
      if (!r) return;
      if (!r.ok) return toast(r.errors[0], "error");
      setAsking(null);
      toast(
        `**${r.name}** is your plan now: ${plural(r.days, "day")}, ${plural(r.tasks, "task")}${r.links ? `, ${plural(r.links, "linked question")}` : ""}. It is on the Planner.`,
        "special",
        await undoSince(before),
      );
    } finally {
      setBusy(null);
      setStep(null);
    }
  };

  /** Undo for the toast, only when this import kept a restore point (the first import of an empty Orbit doesn't, and
   *  an older point must not pass for it). `before` = the newest point's id before the import. */
  const undoSince = async (before: number | null) => ((await newestPoint()) === before ? undefined : undoChange());

  const add = (e: HubEntry) => {
    if (e.kind === "questions") return void addQuestions(e);
    setOpen(null); // the plan's own dialog takes over
    if (e.dates === "fixed" && !status?.plan && !e.uses.length) return void addPlan(e, null);
    setStart(planToday());
    setAsking(e);
  };

  const list = Array.isArray(entries) ? entries : NO_ENTRIES;
  const facets = useMemo(() => hubFacets(list, one), [list, one]);
  const sources = useMemo(() => hubFacets(list).from, [list]); // of the whole Hub: a source keeps its colour
  if (entries === null || !status) return <Loading label="Opening the Hub…" />;
  const have = (e: HubEntry) =>
    e.kind === "plan"
      ? status.plan === e.name
      : status.packs.includes(e.hash) ||
        (e.shelf === "mock" ? status.mocks.includes(e.name) : status.banks.includes(e.file));
  // one colour per source, so the cards of a source are easy to spot
  const tone = (e: HubEntry): HubTone =>
    HUB_TONES[
      Math.max(
        0,
        sources.findIndex((f) => f.label === e.group),
      ) % HUB_TONES.length
    ];
  const card = (e: HubEntry, className?: string) => (
    <HubCard
      key={e.file}
      entry={e}
      tone={tone(e)}
      have={have(e)}
      loading={busy === e.file}
      disabled={busy !== null}
      onOpen={() => setOpen(e)}
      onAdd={() => add(e)}
      className={className}
    />
  );
  const term = query.trim();
  const go = (to: { shelf?: HubShelf | "all" | null; picked?: string[]; keepQuery?: boolean }) => {
    if (!to.keepQuery) setQuery("");
    router.push(url(to.shelf ?? null, to.picked));
  };
  const found = hubFilter(list, { query, picked, shelf: one });
  const stocked = HUB_SHELF_LIST.map((s) => ({ shelf: s, items: list.filter((e) => hubShelf(e) === s) })).filter(
    (s) => s.items.length > 0,
  );
  const grid = (items: HubEntry[]) => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,180px),1fr))] gap-3.5 max-[440px]:grid-cols-2">
      {items.map((e) => card(e))}
    </div>
  );
  const nothing = (
    <EmptyState
      icon={<IconSearch />}
      title="Nothing matches"
      action={
        <Button variant="soft" onClick={() => go({ shelf: one })}>
          Clear search and filters
        </Button>
      }
    >
      Try fewer words, or take a filter off.
    </EmptyState>
  );
  const filter = (align: "phone-end" | "end") => (
    <FilterMenu
      groups={[
        { key: "tag", label: "Tag", choices: facets.tag },
        { key: "subject", label: "Subject", choices: facets.subject },
        { key: "from", label: "Source", choices: facets.from },
      ].filter((g) => g.choices.length > 0)}
      picked={picked}
      onChange={(f) => router.replace(url(view, f), { scroll: false })}
      align={align}
    />
  );
  const narrowed = term !== "" || picked.length > 0;

  return (
    <Page>
      {/* phone: room for the settings buttons in the top-right corner */}
      {view ? (
        <div className="max-[760px]:pt-8">
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <Heading level={1}>{one ? HUB_SHELVES[one].name : "Explore shelves"}</Heading>
            <div className="ml-auto flex flex-wrap gap-2 max-[760px]:ml-0">
              {one && (
                <Button variant="soft" onClick={() => go({ shelf: "all" })}>
                  Explore shelves
                </Button>
              )}
              <Button variant="secondary" icon={<IconChevronLeft />} onClick={() => go({})}>
                Back to Hub
              </Button>
            </div>
          </div>
          <Text variant="muted">
            {one ? HUB_SHELVES[one].about : "Everything in the Hub sits on one of these shelves, listed from A to Z."}
          </Text>
          {one && list.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <SearchField label={`Search ${HUB_SHELVES[one].name.toLowerCase()}`} value={query} onChange={setQuery} />
              {filter("phone-end")}
              <Text variant="small" className="text-gray">
                {plural(found.length, "item")}
              </Text>
            </div>
          )}
        </div>
      ) : left ? (
        <div className="max-[760px]:pt-8">
          {/* search and filter sit between the title and the button; without the room, on their own row under them */}
          <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Heading level={1}>Hub</Heading>
            {list.length > 0 && (
              <>
                <div className="order-last flex min-w-0 basis-full items-center gap-3 min-[1000px]:order-none min-[1000px]:flex-1 min-[1000px]:basis-0">
                  <SearchField
                    label="Search the Hub"
                    placeholder="Search by name, exam, subject or source"
                    value={query}
                    onChange={setQuery}
                    className="max-w-none!"
                  />
                  {filter("end")}
                  {narrowed && (
                    <Text variant="small" className="shrink-0 text-gray">
                      {plural(found.length, "item")}
                    </Text>
                  )}
                </div>
                <Button variant="soft" className="ml-auto max-[760px]:ml-0" onClick={() => go({ shelf: "all" })}>
                  Explore shelves
                </Button>
              </>
            )}
          </div>
          <Text variant="muted">Ready-made things to add to your Orbit with a click.</Text>
        </div>
      ) : (
        <div className="mx-auto grid max-w-[760px] justify-items-center gap-4 text-center max-[760px]:pt-8">
          <div>
            <Heading level={1}>What are you looking for?</Heading>
            <Text variant="muted" className="mt-1.5">
              Ready-made things to add to your Orbit with a click.
            </Text>
          </div>
          {list.length > 0 && (
            <div className="flex w-full flex-wrap items-center justify-center gap-2.5 text-left">
              <SearchField
                label="Search the Hub"
                placeholder="Search by name, exam, subject or source"
                value={query}
                onChange={setQuery}
                className="max-w-none!"
              />
              {filter("end")}
            </div>
          )}
        </div>
      )}

      <div className={cx("grid min-w-0 gap-8", view || left ? "mt-6" : "mt-9")}>
        {entries === "failed" ? (
          <EmptyState
            icon={<NavHub />}
            title="The Hub couldn't be loaded"
            action={
              <Button variant="primary" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            Check your internet connection. Everything already in your Orbit still works.
          </EmptyState>
        ) : list.length === 0 ? (
          <EmptyState icon={<NavHub />} title="Nothing here yet">
            New things to add will show up on this page.
          </EmptyState>
        ) : view === "all" ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-3.5">
            {shelvesByName(stocked.map((s) => s.shelf)).map((s) => {
              const n = stocked.find((x) => x.shelf === s)!.items.length;
              return (
                <Card
                  key={s}
                  className="flex flex-col gap-2 p-2.5!"
                  onClick={() => go({ shelf: s })}
                  label={`${HUB_SHELVES[s].name}: ${plural(n, "item")}`}
                >
                  <HubCover shelf={s} tone={shelfTone(s)} className="h-[120px]" />
                  <div className="grid gap-0.5 px-1 pb-1">
                    <Text className="leading-snug font-bold">{HUB_SHELVES[s].name}</Text>
                    <Text variant="hint">{plural(n, "item")}</Text>
                    <Text variant="hint">{HUB_SHELVES[s].about}</Text>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : one ? (
          found.length > 0 ? (
            grid(found)
          ) : (
            nothing
          )
        ) : narrowed ? (
          found.length > 0 ? (
            stocked.map(({ shelf: s }) => {
              const items = found.filter((e) => hubShelf(e) === s);
              if (!items.length) return null;
              return (
                <section key={s} className="grid gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Heading level={2}>{`${HUB_SHELVES[s].name} · ${items.length}`}</Heading>
                    {items.length > RESULTS && (
                      <SeeAll of={s} onClick={() => go({ shelf: s, picked, keepQuery: true })} />
                    )}
                  </div>
                  {grid(items.slice(0, RESULTS))}
                </section>
              );
            })
          ) : (
            nothing
          )
        ) : (
          <>
            {left ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3">
                {stocked.slice(0, FRONT_SHORTCUTS).map(({ shelf: s, items }) => (
                  <Card
                    key={s}
                    className="flex items-center gap-3 p-2!"
                    onClick={() => go({ shelf: s })}
                    label={`${HUB_SHELVES[s].name}: ${plural(items.length, "item")}`}
                  >
                    <HubCover shelf={s} tone={shelfTone(s)} className="h-[52px] w-[68px] shrink-0" />
                    <div className="min-w-0">
                      <Text className="leading-snug font-bold">{HUB_SHELVES[s].name}</Text>
                      <Text variant="hint">{plural(items.length, "item")}</Text>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-3">
                {stocked.slice(0, FRONT_SHORTCUTS).map(({ shelf: s }) => (
                  <Shortcut
                    key={s}
                    shelf={s}
                    tone={shelfTone(s)}
                    name={HUB_SHELVES[s].name}
                    onClick={() => go({ shelf: s })}
                  />
                ))}
                <Shortcut
                  shelf="all"
                  tone={HUB_TONES[HUB_TONES.length - 1]}
                  name="Explore shelves"
                  onClick={() => go({ shelf: "all" })}
                />
              </div>
            )}
            {stocked.slice(0, FRONT_ROWS).map(({ shelf: s, items }) => (
              <ScrollRow
                key={s}
                title={HUB_SHELVES[s].name}
                action={<SeeAll of={s} onClick={() => go({ shelf: s })} />}
              >
                {items.slice(0, ROW_ITEMS).map((e) => card(e, "w-[190px]"))}
              </ScrollRow>
            ))}
            <Tiles title="Browse by subject" facets={facets.subject} onPick={(p) => go({ picked: [p] })} />
            <Tiles title="Browse by exam or type" facets={facets.tag} onPick={(p) => go({ picked: [p] })} />
            <Tiles title="Browse by source" facets={facets.from} onPick={(p) => go({ picked: [p] })} />
          </>
        )}
      </div>

      <HubDetails
        entry={open}
        all={list}
        tone={tone}
        have={have}
        loading={busy !== null}
        onClose={() => setOpen(null)}
        onAdd={add}
      />
      <PlanDialog
        plan={asking}
        current={status.plan}
        start={start}
        onStart={setStart}
        pieces={list.filter((e): e is HubQuestions => e.kind === "questions")}
        have={have}
        pending={busy !== null}
        step={step}
        onClose={() => busy === null && setAsking(null)}
        onAdd={(pieces) => asking && void addPlan(asking, asking.dates === "any" ? start : null, pieces)}
      />
      {loaded && <ImportCelebration summary={loaded} onDone={() => setLoaded(null)} />}
    </Page>
  );
}

function SeeAll({ of: s, onClick }: { of: HubShelf; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      iconAfter={<IconArrowRight />}
      aria-label={`See all ${HUB_SHELVES[s].name.toLowerCase()}`}
      onClick={onClick}
    >
      See all
    </Button>
  );
}

/** A shelf's small drawing and name, one click from the front page. */
function Shortcut({
  shelf,
  tone,
  name,
  onClick,
}: {
  shelf: HubShelf | "all";
  tone: HubTone;
  name: string;
  onClick: () => void;
}) {
  return (
    <Card
      className="grid w-[132px] content-start gap-1.5 p-2! text-center max-[440px]:w-[100px]"
      onClick={onClick}
      label={name}
    >
      <HubCover shelf={shelf} tone={tone} className="h-[62px]" />
      <Text className="text-[0.85rem] leading-snug font-bold">{name}</Text>
    </Card>
  );
}

/** One row of coloured tiles, each a filter choice. */
function Tiles({ title, facets, onPick }: { title: string; facets: HubFacet[]; onPick: (value: string) => void }) {
  if (!facets.length) return null;
  return (
    <ScrollRow title={title}>
      {facets.map((f, i) => (
        <Card
          key={f.value}
          onClick={() => onPick(f.value)}
          label={`${f.label}: ${plural(f.count, "item")}`}
          className={cx("w-[190px] px-4! py-3!", TILE[i % TILE.length])}
        >
          <Text className="leading-snug font-bold">{f.label}</Text>
          <Text variant="hint">{plural(f.count, "item")}</Text>
        </Card>
      ))}
    </ScrollRow>
  );
}

/** Asked before a plan is added: its first day, which of the pieces it uses come with it, and that it replaces the
 *  plan there is. */
function PlanDialog({
  plan,
  current: now,
  start,
  onStart,
  pieces,
  have,
  pending,
  step,
  onClose,
  onAdd,
}: {
  plan: HubPlan | null;
  current: string | null;
  start: IsoDate;
  onStart: (d: IsoDate) => void;
  pieces: HubQuestions[]; // every mock and bank of the Hub
  have: (e: HubEntry) => boolean;
  pending: boolean;
  step: string | null; // what is going in now
  onClose: () => void;
  onAdd: (pieces: HubQuestions[]) => void;
}) {
  // keeps the last plan while the dialog fades out
  const [shown, setShown] = useState(plan);
  useEffect(() => {
    if (plan) setShown(plan);
  }, [plan]);
  const p = plan ?? shown;
  const [off, setOff] = useState<string[]>([]); // files left out
  // the plan it replaces, as it was on opening: once added, the new one must not warn about itself during the fade
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    if (!plan) return;
    setOff([]);
    setCurrent(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);
  const uses = (p?.uses ?? []).flatMap((u) => {
    const e = pieces.find((x) => x.file === u.file);
    return e ? [{ e, questions: u.questions, here: have(e) }] : [];
  });
  const adding = uses.filter((u) => !u.here && !off.includes(u.e.file)).map((u) => u.e);
  return (
    <Dialog
      open={plan !== null}
      onClose={onClose}
      title={p?.name ?? "Plan"}
      // the calendar is taller than this dialog: let it hang out instead of being cut off (a short window scrolls)
      className="[@media(min-height:700px)]:overflow-visible"
      footer={
        <>
          <Button variant="ghost" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={current ? "danger" : "primary"} loading={pending} onClick={() => onAdd(adding)}>
            {current ? "Replace my plan" : "Use this plan"}
          </Button>
        </>
      }
    >
      {p && (
        <div className="grid gap-4">
          {p.dates === "any" ? (
            <>
              <DatePicker label="First day" value={start} onChange={(d) => d && onStart(d)} />
              <Text variant="muted">{`It runs for ${plural(p.span, "day")}, up to **${formatLong(addDays(start, p.span - 1))}**.`}</Text>
            </>
          ) : (
            <Text variant="muted">{`${formatLong(p.starts_on)} → ${formatLong(p.ends_on)}`}</Text>
          )}
          {uses.length > 0 && (
            <div className="grid gap-2.5">
              <div>
                <Heading level={3}>What comes with it</Heading>
                <Text variant="small">
                  {step ??
                    (adding.length
                      ? `The plan links questions from these. ${plural(adding.length, "piece")} to add, ${hubSize(adding.reduce((n, e) => n + e.bytes, 0))}. Days lose the questions of a bank you leave out.`
                      : "The plan links questions from these. Nothing will be added.")}
                </Text>
              </div>
              <div className="grid max-h-[30vh] gap-2.5 overflow-y-auto pr-1">
                {uses.map(({ e, questions, here }) => (
                  <Checkbox
                    key={e.file}
                    checked={here || !off.includes(e.file)}
                    disabled={here || pending}
                    onChange={(on) => setOff((o) => (on ? o.filter((f) => f !== e.file) : [...o, e.file]))}
                    label={e.name}
                    description={[
                      e.shelf === "mock"
                        ? "Mock test"
                        : `${questions.toLocaleString("en-IN")} of its ${(e.practice + e.programming).toLocaleString("en-IN")} questions are in the plan`,
                      e.group,
                      here ? "already in your Orbit" : hubSize(e.bytes),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ))}
              </div>
            </div>
          )}
          {current && (
            <Callout tone="caution" title="this replaces your plan">
              {`Your plan **${current}** stops showing: its days, tasks, ticks, linked questions, milestones and **Mistake log**. Your questions and answers stay. You can press **Undo** right after, or roll back later in Settings.`}
            </Callout>
          )}
        </div>
      )}
    </Dialog>
  );
}
