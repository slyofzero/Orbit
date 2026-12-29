"use client";
// Mock tests page (/practice/mocks): the next test's wide ticket, every full mock hung on a line as a kite sheet,
// short tests built from practice questions, and (behind Tests | History) the kites chart and attempt stubs.

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import {
  AttemptStub,
  KiteSky,
  MockTurn,
  MockSheet,
  NextMockTicket,
  ShortTestCard,
  ShortTestLedge,
  type KiteSkyPoint,
} from "@/components/mocks";
import { RopeRow, useWindowWidth } from "@/components/rooftop/RopeRow";
import { IconClock } from "@/components/icons";
import { Button, Dropdown, EmptyState, Heading, Loading, Tabs, Text, useToast } from "@/components/ui";
import { pushQuery } from "@/components/utils/useTab";
import { WEEKDAYS_SHORT, daysBetween, formatShort, todayIST, weekday } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import type { BuiltKind } from "@/lib/exam";
import { groupBySubject, ratingOf, rotateMocks, type MockCard, type MockHistoryRow } from "@/lib/practice";

const TILTS = [-1.1, 0.8, -0.6, 1.2, -0.9] as const;
const HISTORY_PAGE = 12;

const introHref = (mockId: string) => `/exam?mock=${encodeURIComponent(mockId)}`;
const attemptHref = (a: Pick<MockHistoryRow, "id" | "status">) =>
  a.status === "in_progress"
    ? `/exam?attempt=${encodeURIComponent(a.id)}`
    : `/practice/review?attempt=${encodeURIComponent(a.id)}`;

const STATUS_LABEL: Record<MockHistoryRow["status"], string> = {
  submitted: "Submitted",
  in_progress: "In progress",
  abandoned: "Quit",
  failed: "Failed",
};

const duration = (minutes: number) => (minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);
const num = (n: number) => String(Math.round(n * 100) / 100);
const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });

function sheetDetail(m: MockCard): string {
  return `${duration(m.minutes)}, ${m.questions} question${m.questions === 1 ? "" : "s"}`;
}

export function MocksTab() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const view = search.get("mocks") === "history" ? "history" : "tests";
  const toast = useToast();
  const { data } = useQuery("practice.mocks");
  const { data: open } = useQuery("mock.open");
  const build = useMutation("mock.build");
  const [subject, setSubject] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [mockPage, setMockPage] = useState<number | null>(null);
  const windowWidth = useWindowWidth();
  const { data: milestones } = useQuery("dashboard.milestones");
  const [shownHistory, setShownHistory] = useState(HISTORY_PAGE);

  const groups = useMemo(() => groupBySubject(data?.topics ?? []), [data]);

  const orderedMocks = useMemo(() => rotateMocks(data?.mocks ?? []), [data?.mocks]);
  const paletteByName = useMemo(() => {
    const map = new Map<string, number>();
    (data?.mocks ?? []).forEach((m, i) => map.set(m.name, i % 5));
    return map;
  }, [data?.mocks]);

  const fullMockNames = useMemo(() => new Set((data?.mocks ?? []).map((m) => m.name)), [data?.mocks]);

  const skyPoints = useMemo<KiteSkyPoint[]>(() => {
    const rows = (data?.history ?? [])
      .filter(
        (a) =>
          a.status === "submitted" &&
          a.score !== null &&
          a.max_score !== null &&
          a.max_score > 0 &&
          fullMockNames.has(a.name),
      )
      .reverse();
    return rows.map((a, idx) => ({
      id: a.id,
      name: a.name,
      date: shortDate(a.started_at),
      percent: Math.max(0, Math.min(100, Math.round(((a.score ?? 0) / (a.max_score || 1)) * 100))),
      paletteIndex: paletteByName.get(a.name) ?? idx % 5,
      onOpen: () => router.push(attemptHref(a)),
    }));
  }, [data?.history, fullMockNames, paletteByName, router]);

  if (!data) {
    return (
      <SkyPage title="Mock tests" sub="The music and the rooftop switch off while you sit one." section="practice">
        <Loading label="Loading mock tests…" />
      </SkyPage>
    );
  }

  const subjectId = subject ?? groups[0]?.id ?? null;
  const topicId = topic ?? data.topics[0]?.id ?? null;
  const weak = data.topics.filter((t) => ratingOf(t.rating) !== "know").length;
  const canBuild = data.practiceQuestions > 0 && groups.length > 0;
  const busy = !!open;
  const nextMock = orderedMocks[0] ?? null;

  // Two rows of sheets at a time, starting at the page that holds the next mock. A phone shows four.
  const columns = windowWidth < 900 ? 1 : windowWidth < 1150 ? 4 : 5;
  const perPage = windowWidth < 900 ? 4 : columns * 2;
  const pages = Math.max(1, Math.ceil(data.mocks.length / perPage));
  const nextAt = Math.max(0, nextMock ? data.mocks.findIndex((m) => m.id === nextMock.id) : 0);
  const page = Math.min(mockPage ?? Math.floor(nextAt / perPage), pages - 1);
  const shownMocks = data.mocks.slice(page * perPage, page * perPage + perPage);
  const takenOn = (name: string) => {
    const last = data.history.find((a) => a.name === name && a.status === "submitted");
    return last ? shortDate(last.started_at) : null;
  };

  const today = todayIST();
  const planned = nextMock ? (milestones ?? []).find((m) => m.name === nextMock.name && m.on_date >= today) : undefined;
  const plannedIn = planned ? daysBetween(today, planned.on_date) : 0;
  const nextWhen = planned
    ? `${plannedIn === 0 ? "Today" : plannedIn === 1 ? "Tomorrow" : `In ${plannedIn} days`}, ${WEEKDAYS_SHORT[weekday(planned.on_date)]} ${formatShort(planned.on_date)}`
    : "Up next";

  const setView = (v: string) => {
    if (v === view) return;
    setMockPage(null);
    const p = new URLSearchParams(search.toString());
    if (v === "history") p.set("mocks", "history");
    else p.delete("mocks");
    pushQuery(pathname, p);
  };

  const startBuilt = (kind: BuiltKind, ids?: { subjectId?: string; topicId?: string }) => async () => {
    const id = await build.run({ kind, ...ids });
    if (id) router.push(introHref(id));
    else if (id === null) toast("No practice questions match that test yet.", "error");
  };

  const visibleHistory = data.history.slice(0, shownHistory);
  const remainingHistory = data.history.length - visibleHistory.length;

  return (
    <SkyPage
      title="Mock tests"
      sub="The music and the rooftop switch off while you sit one."
      section="practice"
      actions={
        <Button size="sm" variant="soft" href="/practice/pack?tab=mock-tests">
          Edit mock tests
        </Button>
      }
      tabs={
        <Tabs
          label="Mock tests"
          shape="sky"
          value={view}
          onChange={setView}
          tabs={[
            { value: "tests", label: "Tests" },
            { value: "history", label: "History", count: data.history.length || undefined },
          ]}
        />
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)]">
        {open && (
          <NextMockTicket
            busy
            name={`${open.name} is still running`}
            note="You left it open, and its timer hasn't stopped."
            actionLabel="Go back to it"
            href={`/exam?attempt=${encodeURIComponent(open.id)}`}
          />
        )}

        {view === "tests" && (
          <>
            {!open && nextMock && (
              <NextMockTicket
                name={nextMock.name}
                when={nextWhen}
                meta={`${nextMock.questions} question${nextMock.questions === 1 ? "" : "s"}, ${duration(nextMock.minutes)}${nextMock.full_screen === 1 ? ", full screen" : ""}`}
                paletteIndex={paletteByName.get(nextMock.name) ?? 0}
                actionLabel="Start"
                href={introHref(nextMock.id)}
              />
            )}

            <section>
              <div className="mt-[34px] mb-3">
                <Heading level={2} className="text-[28px]! leading-[1.2]! text-on-sky!">
                  Every full mock
                </Heading>
                <Text className="text-on-sky-2!">The higher the kite, the higher the score.</Text>
              </div>
              {data.mocks.length === 0 ? (
                <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
                  <EmptyState
                    icon={<IconClock />}
                    title="No mock tests yet"
                    action={
                      <Button variant="primary" href="/practice/pack?tab=mock-tests">
                        Add a mock test
                      </Button>
                    }
                  >
                    Add one in the question pack, or take a short test below.
                  </EmptyState>
                </div>
              ) : (
                <>
                  <RopeRow columns={columns} gap={18} className="mb-[22px] gap-y-9!">
                    {shownMocks.map((m, i) => {
                      const outOf = m.marks > 0 ? Math.round(m.marks * 100) / 100 : 100;
                      const scored = m.best !== null;
                      return (
                        <MockSheet
                          key={m.id}
                          name={m.name}
                          score={scored ? Math.round((m.best ?? 0) * 100) / 100 : undefined}
                          outOf={outOf}
                          when={scored ? `Taken ${takenOn(m.name) ?? "before"}` : `${num(outOf)} marks`}
                          detail={sheetDetail(m)}
                          state={scored ? "done" : nextMock?.id === m.id ? "next" : "later"}
                          tilt={TILTS[i % TILTS.length]}
                          paletteIndex={paletteByName.get(m.name) ?? i % 5}
                          onOpen={() => {
                            if (busy) {
                              toast("Finish or quit the test in progress first.", "error");
                              return;
                            }
                            router.push(introHref(m.id));
                          }}
                        />
                      );
                    })}
                  </RopeRow>
                  <MockTurn
                    page={page}
                    pages={pages}
                    from={page * perPage + 1}
                    to={page * perPage + shownMocks.length}
                    total={data.mocks.length}
                    onPage={setMockPage}
                  />
                </>
              )}
            </section>

            {canBuild && (
              <section>
                <div className="mt-[34px] mb-3">
                  <Heading level={2} className="text-[28px]! leading-[1.2]! text-on-sky!">
                    Short tests
                  </Heading>
                  <Text className="text-on-sky-2!">Made from your practice questions. New ones come first.</Text>
                </div>
                <ShortTestLedge>
                  <ShortTestCard
                    kind="subject"
                    title="One subject"
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy || !subjectId}
                        loading={build.pending}
                        onClick={startBuilt("subject", { subjectId: subjectId ?? undefined })}
                      >
                        Start, up to 20
                      </Button>
                    }
                  >
                    <Dropdown
                      label={<span className="sr-only">Subject</span>}
                      value={subjectId}
                      onChange={setSubject}
                      options={groups.map((g) => ({ value: g.id, label: g.name }))}
                    />
                  </ShortTestCard>

                  <ShortTestCard
                    kind="topic"
                    title="One topic"
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy || !topicId}
                        loading={build.pending}
                        onClick={startBuilt("topic", { topicId: topicId ?? undefined })}
                      >
                        Start, up to 10
                      </Button>
                    }
                  >
                    <Dropdown
                      label={<span className="sr-only">Topic</span>}
                      searchable
                      value={topicId}
                      onChange={setTopic}
                      options={data.topics.map((t) => ({ value: t.id, label: t.name, group: t.subject_name }))}
                    />
                  </ShortTestCard>

                  {weak > 0 && (
                    <ShortTestCard
                      kind="weak"
                      title="Weak topics"
                      description="Topics you rated Shaky or No idea."
                      action={
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          loading={build.pending}
                          onClick={startBuilt("weak")}
                        >
                          Start, up to 15
                        </Button>
                      }
                    />
                  )}

                  <ShortTestCard
                    kind="quick"
                    title="Quick mix"
                    description="15 questions from different subjects."
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        loading={build.pending}
                        onClick={startBuilt("quick")}
                      >
                        Start
                      </Button>
                    }
                  />
                </ShortTestLedge>
              </section>
            )}
          </>
        )}

        {view === "history" && (
          <>
            <KiteSky points={skyPoints} />

            <section>
              <div className="mt-[34px] mb-3">
                <Heading level={2} className="text-[28px]! leading-[1.2]! text-on-sky!">
                  Every attempt
                </Heading>
                <Text className="text-on-sky-2!">{`${data.history.length}, newest first.`}</Text>
              </div>

              {data.history.length === 0 ? (
                <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
                  <EmptyState
                    icon={<IconClock />}
                    title="No attempts yet"
                    action={
                      <Button variant="primary" onClick={() => setView("tests")}>
                        See the tests
                      </Button>
                    }
                  >
                    Sit a mock and its score will fly here.
                  </EmptyState>
                </div>
              ) : (
                <>
                  <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(330px,1fr))] gap-x-5 gap-y-4 max-[899px]:grid-cols-[minmax(0,1fr)]">
                    {visibleHistory.map((a, i) => {
                      const prevScored = data.history
                        .slice(i + 1)
                        .find((x) => x.status === "submitted" && x.score !== null && x.max_score);
                      const isScored = a.status === "submitted" && a.score !== null && (a.max_score ?? 0) > 0;
                      const scoreVal = isScored ? Math.round((a.score ?? 0) * 100) / 100 : null;
                      const maxVal = a.max_score ? Math.round(a.max_score * 100) / 100 : 100;
                      const delta =
                        isScored && prevScored && prevScored.max_score === a.max_score && prevScored.score !== null
                          ? Math.round(((a.score ?? 0) - prevScored.score) * 100) / 100
                          : null;
                      return (
                        <AttemptStub
                          key={a.id}
                          name={a.name}
                          date={shortDate(a.started_at)}
                          score={scoreVal}
                          outOf={maxVal}
                          status={STATUS_LABEL[a.status]}
                          delta={delta}
                          paletteIndex={paletteByName.get(a.name) ?? i % 5}
                        >
                          <Button
                            size="sm"
                            variant={a.status === "in_progress" ? "primary" : "soft"}
                            href={attemptHref(a)}
                          >
                            {a.status === "in_progress" ? "Resume" : "Review"}
                          </Button>
                        </AttemptStub>
                      );
                    })}
                  </div>

                  {remainingHistory > 0 && (
                    <div className="flex justify-center">
                      <Button variant="soft" onClick={() => setShownHistory((n) => n + HISTORY_PAGE)}>
                        {`Show ${Math.min(HISTORY_PAGE, remainingHistory)} more`}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>
    </SkyPage>
  );
}
