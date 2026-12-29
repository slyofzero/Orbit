"use client";
// Question pack (/practice/pack): open-sky page with the title, real counts, Hub/Export/Delete actions,
// sky tabs for Questions, Mock tests, Topics and Upload, and each section's panel below.

import { useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { MocksPanel } from "@/components/manage/MocksPanel";
import { QuestionsPanel } from "@/components/manage/QuestionsPanel";
import { StoryBox } from "@/components/manage/StoryBox";
import { TopicsPanel } from "@/components/manage/TopicsPanel";
import { UploadPanel } from "@/components/manage/UploadPanel";
import { ImportCelebration, type Celebration } from "@/components/practice/ImportCelebration";
import { IconBox } from "@/components/icons";
import { Button, ConfirmDialog, EmptyState, Loading, Tabs, useToast } from "@/components/ui";
import { useTab } from "@/components/utils/useTab";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { downloadText } from "@/lib/download";
import { DELETE_PHRASE, MANAGE_TABS, fileNameOf, type ManageTab } from "@/lib/manage";

const TAB_LABEL: Record<ManageTab, string> = {
  questions: "Questions",
  "mock-tests": "Mock tests",
  topics: "Topics",
  upload: "Upload",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ManagePack() {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [tab, setTab] = useTab(MANAGE_TABS, "questions");
  const { data } = useQuery("manage.overview");
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteAll = useMutation("manage.deleteAll");
  const [loaded, setLoaded] = useState<Celebration | null>(null);

  if (!data) {
    return (
      <SkyPage section="practice" title="Question pack">
        <Loading label="Loading your pack…" />
      </SkyPage>
    );
  }

  const c = data.counts;
  const empty = c.total === 0 && c.mocks === 0 && data.topics.length === 0;
  const needsPack = tab === "questions" || tab === "mock-tests" || tab === "topics";
  const sub = empty
    ? "Empty"
    : `${plural(c.total, "question")}, ${plural(data.subjects.length, "subject")}, ${plural(c.mocks, "mock test")}, ${plural(c.packs, "pack")}`;

  /** Delete pack: the whole question bank (ConfirmDialog only calls it once the phrase is typed). */
  const wipe = async () => {
    const r = await deleteAll.run();
    if (!r) return false;
    toast(
      `Deleted the whole pack: ${plural(r.questions, "question")}, ${plural(r.mocks, "mock test")}, ${plural(r.packs, "pack")}.`,
      "neutral",
      await undoChange(),
    );
    return true;
  };

  /** Export pack: the whole bank as one question file. */
  const exportAll = async () => {
    setExporting(true);
    try {
      const r = await dbCall("manage.export", { packId: null });
      if (!r) return;
      const name = fileNameOf(r.file.name);
      downloadText(name, JSON.stringify(r.file, null, 2));
      toast(
        `Exported ${plural(r.questions, "question")}, ${plural(r.mocks, "mock test")} and ${plural(r.images, "picture")} to ${name}.`,
        "success",
      );
    } catch (e) {
      toast(`Export failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setExporting(false);
    }
  };

  return (
    <SkyPage
      section="practice"
      title="Question pack"
      sub={sub}
      actions={
        !empty ? (
          <>
            <Button variant="primary" size="sm" href="/hub">
              Import from Hub
            </Button>
            <Button variant="soft" size="sm" loading={exporting} onClick={exportAll}>
              Export
            </Button>
            <Button variant="soft" size="sm" onClick={() => setDeleting(true)}>
              Delete pack
            </Button>
          </>
        ) : undefined
      }
      tabs={
        <Tabs
          shape="sky"
          label="Question pack sections"
          value={tab}
          onChange={setTab}
          tabs={MANAGE_TABS.map((t) => ({ value: t, label: TAB_LABEL[t] }))}
        />
      }
    >
      <StoryBox className="mx-auto mt-1 mb-4 max-w-[860px] max-[620px]:h-[112px]" />

      <div key={tab} className="animate-card-in pt-2">
        {needsPack && empty ? (
          <div className="rounded-[14px] bg-sheet/85 p-6 text-ink">
            <EmptyState
              icon={<IconBox />}
              title="There is no question pack yet."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" href="/hub">
                    Import from Hub
                  </Button>
                  <Button variant="soft" onClick={() => setTab("upload")}>
                    Upload one
                  </Button>
                </div>
              }
            >
              Take a ready-made one from the Hub, upload your own, or ask an AI to write it.
            </EmptyState>
          </div>
        ) : tab === "questions" ? (
          <QuestionsPanel overview={data} />
        ) : tab === "topics" ? (
          <TopicsPanel overview={data} />
        ) : tab === "upload" ? (
          <UploadPanel onLoaded={setLoaded} />
        ) : (
          <MocksPanel overview={data} onLoaded={setLoaded} />
        )}
      </div>

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete the whole pack?"
        phrase={DELETE_PHRASE}
        heading="This deletes your whole question bank."
        warning={`It deletes **every** question (${plural(c.total, "question")}), mock test (${c.mocks}), topic and subject from Orbit, with all your answers, stats and mock results. Questions linked to your plan's days are unlinked. Your plan, its tasks and ticks stay. You can roll it back under **Settings → Data → Restore points**.`}
        keepLabel="Keep my questions"
        confirmLabel="Delete everything"
        pending={deleteAll.pending}
        onConfirm={wipe}
      />

      {loaded && <ImportCelebration summary={loaded} onDone={() => setLoaded(null)} />}
    </SkyPage>
  );
}
