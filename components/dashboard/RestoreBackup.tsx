"use client";
// The "Already use Orbit?" card at the bottom of /onboarding: drop the "Export progress" zip, or its
// progress.json (lib/export/readZip.ts), and everything comes back: plan, questions, answers, mocks, ticks, courses. The file is checked as
// soon as it lands and previewed; restoring REPLACES whatever is in this browser (`backup.import`), except courses: those are added to the ones here (`courses.import`). Once a
// plan is back, the app frame moves on to /dashboard by itself.
// `bare` = only the drop zone, preview and Restore button, for Import progress in Settings → Data;
// `onDone` runs after a successful restore.

import { useEffect, useState, type ReactNode } from "react";
import { Button, Callout, FileInput, Heading, ImportProblems, Pill, Stat, Text, useToast } from "@/components/ui";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { useMutation } from "@/lib/db/client";
import { formatLong, todayIST } from "@/lib/dates";
import { readBackupFile, type BackupFile } from "@/lib/export/readZip";
import { hashImage } from "@/lib/images";

export function RestoreBackup({ bare = false, onDone }: { bare?: boolean; onDone?: () => void } = {}) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [files, setFiles] = useState<File[]>([]);
  const [read, setRead] = useState<BackupFile | null>(null);
  const [refused, setRefused] = useState<string[]>([]); // what the restore itself refused
  const restore = useMutation("backup.import");
  const addCourses = useMutation("courses.import");

  // check the file as soon as it lands
  useEffect(() => {
    const f = files[0];
    setRefused([]);
    if (!f) return setRead(null);
    let live = true;
    f.arrayBuffer()
      .then((b) => readBackupFile(new Uint8Array(b), hashImage))
      .then((r) => live && setRead(r))
      .catch(() => live && setRefused(["This file can't be read. Choose it again."]));
    return () => {
      live = false;
    };
  }, [files]);

  const check = read?.progress ?? null;
  const sum = check?.summary ?? null;
  const courses = read?.courses?.tables.courses.length ?? 0;
  const errors = [...(read?.errors ?? []), ...refused];

  const go = async () => {
    if (!read) return;
    const r = read.text === null ? null : await restore.run({ text: read.text });
    if (r === undefined) return; // the hook already showed the error
    if (r && !r.ok) return setRefused(r.errors);
    if (read.courses) {
      const c = await addCourses.run({ backup: read.courses, files: read.files });
      if (!c) return;
      if (c.skipped.length)
        toast(
          `Left alone, because this browser has another part in ${c.skipped.length === 1 ? "it" : "them"}: **${c.skipped.join(", ")}**.`,
          "error",
        );
    }
    setFiles([]);
    if (!r) {
      toast(`Your ${courses === 1 ? "course is" : `${courses} courses are`} back.`, "special");
      return onDone?.();
    }
    toast(
      r.plan
        ? `Welcome back! **${r.plan}** is restored: ${r.questions} questions, ${r.answers} answers.`
        : `Restored ${r.questions} questions and ${r.answers} answers. The backup had no plan, so add one above.`,
      "special",
      bare ? await undoChange() : undefined,
    );
    onDone?.();
    // with a plan back, the app frame moves on to /dashboard by itself
  };

  const body: ReactNode = (
    <>
      <FileInput
        accept=".zip,.json,application/zip,application/json"
        files={files}
        onChange={setFiles}
        title="Drop your backup here"
        description="The orbit-backup zip that Export progress saved, or its progress.json · checked the moment it lands"
        buttonLabel="Choose the backup"
      />

      {errors.length > 0 && <ImportProblems kind="backup" errors={errors} />}

      {check?.backup && sum && (
        <div className="grid gap-4 rounded-[18px] border border-line bg-sheet-2/70 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {sum.plan && <Pill tone="accent">{sum.plan}</Pill>}
            <Text variant="muted" as="span">{`Saved on ${formatLong(todayIST(sum.exportedAt))}`}</Text>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-4">
            <Stat value={sum.days} label="plan days" />
            <Stat value={sum.questions} label="questions" />
            <Stat value={sum.answers} label="answers" />
            <Stat value={sum.attempts} label="mock attempts" />
            {courses > 0 && <Stat value={courses} label={courses === 1 ? "course" : "courses"} />}
          </div>
          {read && read.missing > 0 && <MissingFiles n={read.missing} />}
          {check.backup.left_out?.includes("routines") && (
            <Text variant="muted" block>
              This backup was saved without the day routines, so the routines in this browser stay as they are.
            </Text>
          )}
          <Callout tone="caution">
            {`CAUTION: Restoring replaces everything that is in this browser right now with the backup. Courses are the exception: they are added to the ones here, and the newer version of each thing stays.${bare ? " Orbit keeps a restore point first, so you can roll back." : ""}`}
          </Callout>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" loading={restore.pending || addCourses.pending} onClick={go}>
              Restore this backup
            </Button>
            <Button variant="ghost" onClick={() => setFiles([])}>
              Pick another file
            </Button>
          </div>
        </div>
      )}

      {read?.courses && !read.text && !errors.length && (
        <div className="grid gap-4 rounded-[18px] border border-line bg-sheet-2/70 p-4">
          <Text block>
            {`${courses === 1 ? "One course" : `${courses} courses`}, and nothing else of Orbit. They are added to the courses here; nothing is replaced.`}
          </Text>
          {read.missing > 0 && <MissingFiles n={read.missing} />}
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" loading={addCourses.pending} onClick={go}>
              Add these courses
            </Button>
            <Button variant="ghost" onClick={() => setFiles([])}>
              Pick another file
            </Button>
          </div>
        </div>
      )}
    </>
  );

  if (bare) return <div className="grid gap-3">{body}</div>;
  return (
    <section
      className="grid animate-card-in gap-3 rounded-[22px] border border-dashed border-line bg-sheet/70 p-5"
      style={{ animationDelay: "480ms", animationFillMode: "both" }}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-2xl" aria-hidden="true">
          🛟
        </span>
        <Heading level={3}>Already use Orbit? Restore your progress</Heading>
        <Pill tone="neutral">or</Pill>
      </div>
      <Text variant="muted" block>
        Drop the zip you saved with **Export progress** here. Your plan, questions, answers, mocks, ticks and courses
        come back exactly as they were, so you can skip the steps above.
      </Text>
      {body}
    </section>
  );
}

const MissingFiles = ({ n }: { n: number }) => (
  <Text variant="muted" block>
    {`${n === 1 ? "One PDF or picture" : `${n} PDFs or pictures`} of these courses ${n === 1 ? "isn't" : "aren't"} in this file. Use the whole zip to get ${n === 1 ? "it" : "them"} back.`}
  </Text>
);
