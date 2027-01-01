"use client";
// Orbit Hub (/hub): ready-made plans, question banks, mock tests and programming sets shipped as static files in
// public/hub/. Uses SkyPage (no section): search, exam/subject dropdown, kind pills (Everything, Plans, Question
// banks, Mock tests, Programming), then the stalls of a spice bazaar (HubStreet), details dialog and plan import dialog.

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { HubDetails } from "@/components/hub/HubDetails";
import { HubStreet } from "@/components/hub/HubStreet";
import { PlanDialog } from "@/components/hub/PlanDialog";
import { IconSearch } from "@/components/icons";
import { NavHub } from "@/components/navIcons";
import { ImportCelebration, type Celebration } from "@/components/practice/ImportCelebration";
import { sha256 } from "@/components/practice/PracticeOnboarding";
import { Button, Dropdown, EmptyState, Loading, TextField, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { planToday, type IsoDate } from "@/lib/dates";
import {
  HUB_INDEX,
  hubFacets,
  hubFilter,
  hubText,
  parseHubIndex,
  planStartingOn,
  type HubEntry,
  type HubPlan,
  type HubQuestions,
} from "@/lib/hub";
import { HUB_STALLS, hubUrl, shelfFromUrl, stallOf, type HubShelf, type HubStallKey } from "@/lib/hubShelves";

type KindKey = "all" | HubStallKey;

const KINDS: readonly { key: KindKey; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "plan", label: HUB_STALLS.plan },
  { key: "bank", label: HUB_STALLS.bank },
  { key: "mock", label: HUB_STALLS.mock },
  { key: "programming", label: HUB_STALLS.programming },
];

const programmingUrl = (picked: string[]) =>
  `/hub?${new URLSearchParams([["shelf", "programming"], ...picked.map((value) => ["f", value])])}`;
const NO_ENTRIES: HubEntry[] = [];
const AHEAD = 4;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const newestPoint = async () => (await dbCall("restore.newest").catch(() => null))?.id ?? null;

function matchesKind(entry: HubEntry, kind: KindKey): boolean {
  if (kind === "all") return true;
  if (kind === "programming") return entry.kind === "questions" && entry.programming > 0;
  return stallOf(entry) === kind;
}

function initialKind(shelfParam: string | null): KindKey {
  if (shelfParam === "programming") return "programming";
  const shelf = shelfFromUrl(shelfParam);
  if (shelf && shelf !== "all") return shelf;
  return "all";
}

export function HubPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [kind, setKind] = useState<KindKey>(() => initialKind(params.get("shelf")));
  const picked = params.getAll("f");
  const selectedFacet = picked[0] ?? "";

  const toast = useToast();
  const undoChange = useUndoChange();
  const importPack = useMutation("pack.import");
  const importPlan = useMutation("plan.import");

  const [entries, setEntries] = useState<HubEntry[] | null | "failed">(null);
  const banks = useMemo(
    () =>
      Array.isArray(entries)
        ? entries.flatMap((entry) => (entry.kind === "questions" ? [{ file: entry.file, probe: entry.probe }] : []))
        : [],
    [entries],
  );
  const { data: status } = useQuery("hub.have", { banks });
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [asking, setAsking] = useState<HubPlan | null>(null);
  const [start, setStart] = useState<IsoDate>(() => planToday());
  const [open, setOpen] = useState<HubEntry | null>(null);
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<Celebration | null>(null);

  useEffect(() => {
    setKind(initialKind(params.get("shelf")));
  }, [params]);

  const load = useCallback(async () => {
    setEntries(null);
    try {
      const response = await fetch(HUB_INDEX, { cache: "no-cache" });
      const list = response.ok ? parseHubIndex(await response.json()) : null;
      setEntries(list ?? "failed");
    } catch {
      setEntries("failed");
    }
  }, []);
  useEffect(() => void load(), [load]);

  const fetchText = async (entry: HubEntry): Promise<string | null> => {
    try {
      const response = await fetch(`/hub/${entry.file}?v=${entry.hash.slice(0, 12)}`);
      if (response.ok) return hubText(await response.text());
    } catch {
      // offline: same message as a missing file
    }
    toast(`**${entry.name}** couldn't be loaded. Check your internet connection and try again.`, "error");
    return null;
  };

  const undoSince = async (before: number | null) => ((await newestPoint()) === before ? undefined : undoChange());

  const addQuestions = async (entry: HubQuestions) => {
    setBusy(entry.file);
    try {
      const text = await fetchText(entry);
      if (text === null) return;
      const before = await newestPoint();
      const result = await importPack.run({
        text,
        fileName: entry.file.replace("questions/", ""),
        fileHash: await sha256(text),
        label: entry.name,
        keepIds: true,
      });
      if (!result) return;
      if (!result.ok) return toast(result.errors[0], "error");
      setOpen(null);
      if (result.total || result.mocks) setLoaded({ questions: result.total, mocks: result.mocks });
      toast(
        result.total
          ? `**${result.name}** is in Practice: ${plural(result.total, "question")} added${result.existing ? `, ${result.existing} you already had` : ""}.`
          : `You already had every question of **${result.name}**${result.mocks ? `, so only its ${plural(result.mocks, "mock test")} were added` : ""}.`,
        "success",
        await undoSince(before),
      );
    } finally {
      setBusy(null);
    }
  };

  const addPlan = async (entry: HubPlan, from: IsoDate | null, pieces: HubQuestions[] = []) => {
    setBusy(entry.file);
    try {
      const texts: Promise<string | null>[] = [];
      for (const [index, piece] of pieces.entries()) {
        for (let next = texts.length; next < Math.min(index + AHEAD, pieces.length); next++) {
          texts.push(fetchText(pieces[next]));
        }
        setStep(`Adding ${index + 1} of ${pieces.length}: **${piece.name}**`);
        const text = await texts[index];
        if (text === null) return;
        const result = await importPack.run({
          text,
          fileName: piece.file.replace("questions/", ""),
          fileHash: await sha256(text),
          label: `the questions of ${entry.name}`,
          keepIds: true,
        });
        if (!result) return;
        if (!result.ok) return toast(`**${piece.name}**: ${result.errors[0]}`, "error");
      }
      setStep(null);
      const text = await fetchText(entry);
      if (text === null) return;
      const before = await newestPoint();
      const result = await importPlan.run({ text: from ? planStartingOn(text, from) : text });
      if (!result) return;
      if (!result.ok) return toast(result.errors[0], "error");
      setAsking(null);
      toast(
        `**${result.name}** is your plan now: ${plural(result.days, "day")}, ${plural(result.tasks, "task")}${result.links ? `, ${plural(result.links, "linked question")}` : ""}. It is on Today and Plan.`,
        "special",
        await undoSince(before),
      );
    } finally {
      setBusy(null);
      setStep(null);
    }
  };

  const add = (entry: HubEntry) => {
    if (entry.kind === "questions") return void addQuestions(entry);
    setOpen(null);
    if (entry.dates === "fixed" && !status?.plan && !entry.uses.length) return void addPlan(entry, null);
    setStart(planToday());
    setAsking(entry);
  };

  const list = Array.isArray(entries) ? entries : NO_ENTRIES;
  const facets = useMemo(() => hubFacets(list), [list]);

  const filterOptions = useMemo(
    () => [
      { value: "", label: "Any subject or exam" },
      ...facets.tag.map((facet) => ({ value: facet.value, label: facet.label, group: "Exam or type" })),
      ...facets.subject.map((facet) => ({ value: facet.value, label: facet.label, group: "Subject" })),
      ...facets.from.map((facet) => ({ value: facet.value, label: facet.label, group: "Source" })),
    ],
    [facets],
  );

  const pickKind = (next: KindKey) => {
    setKind(next);
    const shelf: HubShelf | null = next === "plan" || next === "bank" || next === "mock" ? next : null;
    router.replace(next === "programming" ? programmingUrl(picked) : hubUrl(shelf, picked), { scroll: false });
  };

  const pickFacet = (value: string) => {
    const nextPicked = value ? [value] : [];
    const shelf: HubShelf | null = kind === "plan" || kind === "bank" || kind === "mock" ? kind : null;
    router.replace(kind === "programming" ? programmingUrl(nextPicked) : hubUrl(shelf, nextPicked), { scroll: false });
  };

  const clearAll = () => {
    setQuery("");
    setKind("all");
    router.replace("/hub", { scroll: false });
  };

  if (entries === null || !status) return <Loading label="Opening the Hub…" />;

  const have = (entry: HubEntry) =>
    entry.kind === "plan"
      ? status.plan === entry.name
      : status.packs.includes(entry.hash) ||
        (entry.shelf === "mock" ? status.mocks.includes(entry.name) : status.banks.includes(entry.file));

  const lookOf = (entry: HubEntry) => Math.max(0, list.indexOf(entry));

  const matching = hubFilter(list, { query, picked });
  const found = matching.filter((entry) => matchesKind(entry, kind));

  return (
    <SkyPage title="Hub" sub="Ready-made things to add to your Orbit with a click.">
      <div className="grid gap-7">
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
        ) : (
          <>
            <div className="grid gap-3">
              <div className="grid grid-cols-1 items-start gap-[10px] sm:grid-cols-2">
                <TextField
                  type="search"
                  aria-label="Search the Hub"
                  placeholder="Search by name, exam or subject"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="[&_input]:min-h-[46px]! [&_input]:rounded-[9px]! [&_input]:border-2! [&_input]:border-line! [&_input]:bg-sheet-2! [&_input]:px-3! [&_input]:text-[16px]! [&_input]:text-ink! [&_input]:placeholder:text-gray!"
                />
                <div className="[&_button]:min-h-[46px]! [&_button]:rounded-[9px]! [&_button]:border-2! [&_button]:border-line! [&_button]:bg-sheet-2! [&_button]:px-3! [&_button]:text-[16px]! [&_button]:text-ink!">
                  <Dropdown
                    aria-label="Filter by exam, subject or source"
                    options={filterOptions}
                    value={selectedFacet}
                    onChange={pickFacet}
                    placeholder="Any subject or exam"
                    searchable={filterOptions.length > 10}
                  />
                </div>
              </div>

              <div
                className="flex max-w-full justify-self-start overflow-x-auto rounded-[14px] bg-wood-dark p-[5px] shadow-[0_4px_0_#0004] [scrollbar-width:none]"
                role="group"
                aria-label="Filter by kind"
              >
                {KINDS.map((item) => {
                  const active = kind === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => pickKind(item.key)}
                      className={cx(
                        "min-h-11 flex-none cursor-pointer rounded-[10px] px-[15px] py-1 font-body text-[16px] font-medium whitespace-nowrap focus-visible:outline-none",
                        active
                          ? "bg-[#ffc670] text-book-ink"
                          : "text-cream hover:bg-white/10 focus-visible:bg-white/10",
                      )}
                    >
                      {txt(item.label)}
                      {item.key !== "all" && (
                        <span className={cx("ml-1.5 tabular-nums", !active && "text-glow")}>
                          {matching.filter((entry) => matchesKind(entry, item.key)).length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {found.length === 0 ? (
              <EmptyState
                icon={<IconSearch />}
                title="Nothing matches"
                action={
                  <Button variant="soft" onClick={clearAll}>
                    Clear search and filters
                  </Button>
                }
              >
                Try fewer words, or take a filter off.
              </EmptyState>
            ) : (
              <HubStreet
                key={kind}
                items={found}
                kind={kind}
                searching={query.trim() !== ""}
                lookOf={lookOf}
                have={have}
                busy={busy}
                onKind={(next) => {
                  pickKind(next);
                  window.scrollTo({ top: 0 });
                }}
                onOpen={setOpen}
                onAdd={add}
              />
            )}
          </>
        )}
      </div>

      <HubDetails
        entry={open}
        all={list}
        lookOf={lookOf}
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
        pieces={list.filter((entry): entry is HubQuestions => entry.kind === "questions")}
        have={have}
        pending={busy !== null}
        step={step}
        onClose={() => busy === null && setAsking(null)}
        onAdd={(pieces) => asking && void addPlan(asking, asking.dates === "any" ? start : null, pieces)}
      />
      {loaded && <ImportCelebration summary={loaded} onDone={() => setLoaded(null)} />}
    </SkyPage>
  );
}
