"use client";
// /progress/numbers: Your numbers in the open sky (SkyPage section="progress"). Tabs: Overview | Topics | Questions.
// Supports ?subject=<id> (when coming from a potted plant on /progress) and ?q=<question id> for direct history links.

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { QuestionHistory } from "@/components/stats/QuestionHistory";
import { StatsOverview } from "@/components/stats/StatsOverview";
import { StatsQuestions } from "@/components/stats/StatsQuestions";
import { StatsTopics } from "@/components/stats/StatsTopics";
import { IconBars } from "@/components/icons";
import { Button, ConfirmDialog, EmptyState, Loading, Tabs, useToast } from "@/components/ui";
import { useTab } from "@/components/utils/useTab";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { todayIST } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import type { QuestionShow } from "@/lib/stats";

const TABS = ["overview", "topics", "questions"] as const;

export default function StatsPage() {
  return (
    <Suspense fallback={null}>
      <Numbers />
    </Suspense>
  );
}

function Numbers() {
  const question = useSearchParams().get("q");
  if (question) return <QuestionHistory key={question} questionId={question} />;
  return <Stats />;
}

function Stats() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useTab(TABS, "overview");
  const today = useMemo(() => todayIST(), []);
  const { data } = useQuery("stats.summary", { today });
  const initialSubject = searchParams.get("subject") ?? "";
  const [subject, setSubject] = useState(initialSubject);
  const [show, setShow] = useState<QuestionShow>("all");
  const [clearing, setClearing] = useState(false);
  const clear = useMutation("stats.clear");
  const toast = useToast();
  const undoChange = useUndoChange();

  useEffect(() => {
    const fromUrl = searchParams.get("subject");
    if (fromUrl !== null) setSubject(fromUrl);
  }, [searchParams]);

  if (!data) return <Loading label="Loading your stats…" />;
  const empty = data.totals.shown === 0;

  const clearIt = async () => {
    const result = await clear.run();
    if (!result) return false;
    setTab("overview");
    toast(
      `Stats cleared: ${result.answers} answer${result.answers === 1 ? "" : "s"} and ${result.attempts} mock attempt${result.attempts === 1 ? "" : "s"} deleted.`,
      "success",
      await undoChange(),
    );
    return true;
  };

  return (
    <SkyPage
      section="progress"
      title="Your numbers"
      sub={empty ? undefined : `From the ${data.totals.total} questions you can practise`}
      actions={
        <Button variant="soft" size="sm" disabled={empty} onClick={() => setClearing(true)}>
          Clear stats
        </Button>
      }
      tabs={
        empty ? undefined : (
          <Tabs
            shape="sky"
            label="Stats sections"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "topics", label: "Topics" },
              { value: "questions", label: "Questions" },
            ]}
          />
        )
      }
    >
      <ConfirmDialog
        open={clearing}
        onClose={() => setClearing(false)}
        title="Clear all stats?"
        phrase="clear stats"
        heading="This deletes your whole answer history."
        warning={`It deletes **every answer** you have given (${data.totals.shown}, practice and mocks) with its time, and **every finished mock attempt** with its score. Questions on your plan that were ticked by answering them get **unticked**, so past days can show as not done. Your questions, mocks, plan tasks and topic ratings stay. You can roll it back under **Settings → Data → Restore points**.`}
        keepLabel="Keep my stats"
        confirmLabel="Clear stats"
        pending={clear.pending}
        onConfirm={clearIt}
      />

      {empty ? (
        <div className="mt-8">
          <EmptyState
            icon={<IconBars />}
            title="No answers yet"
            action={<Button href="/practice">Go to Practice</Button>}
          >
            Practise a topic or take a mock. Every answer, and the time you spend on each question, shows up here.
          </EmptyState>
        </div>
      ) : (
        <div key={tab} className="mt-4 animate-card-in">
          {tab === "overview" ? (
            <StatsOverview
              data={data}
              onSubject={(id) => {
                setSubject(id);
                setTab("topics");
              }}
              onMistakes={() => {
                setShow("mistakes");
                setTab("questions");
              }}
            />
          ) : tab === "topics" ? (
            <StatsTopics data={data} subject={subject} onSubject={setSubject} />
          ) : (
            <StatsQuestions data={data} subject={subject} onSubject={setSubject} show={show} onShow={setShow} />
          )}
        </div>
      )}
    </SkyPage>
  );
}
