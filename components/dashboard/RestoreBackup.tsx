"use client";
// The "Bring my backup" card on the first visit (/?start=backup): drop progress.json from the "Export progress" zip
// (lib/backup.ts) and everything comes back: plan, questions, answers, mocks, ticks. The file is checked as
// soon as it lands and previewed; restoring REPLACES whatever is in this browser (`backup.import`). Once a
// plan is back, the app frame moves on to /today by itself.
// `bare` = only the drop zone, preview and Restore button, for Import progress in Settings → Data;
// `onDone` runs after a successful restore.

import { useEffect, useState, type ReactNode } from "react";
import { Button, Callout, FileInput, Heading, ImportProblems, Pill, Stat, Text, useToast } from "@/components/ui";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { useMutation } from "@/lib/db/client";
import { formatLong, todayIST } from "@/lib/dates";
import { parseBackup, type BackupParse } from "@/lib/backup";
import { dbGetAllTracks } from "@/lib/localMusicDb";
import {
  MISSING_MUSIC_EVENT,
  countManifestTracks,
  findMissingMusic,
  isMusicManifest,
  savePendingMissingMusic,
} from "@/lib/musicBackup";

export function RestoreBackup({ bare = false, onDone }: { bare?: boolean; onDone?: () => void } = {}) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [check, setCheck] = useState<BackupParse | null>(null);
  const [refused, setRefused] = useState<string[]>([]); // what the restore itself refused
  const restore = useMutation("backup.import");

  // check the file as soon as it lands
  useEffect(() => {
    const f = files[0];
    setRefused([]);
    if (!f) return setCheck(null);
    let live = true;
    f.text().then((t) => {
      if (!live) return;
      setText(t);
      setCheck(parseBackup(t));
    });
    return () => {
      live = false;
    };
  }, [files]);

  const sum = check?.summary ?? null;
  const manifest = isMusicManifest(check?.backup?.music_playlists) ? check.backup.music_playlists : null;
  const manifestTrackCount = manifest ? countManifestTracks(manifest) : 0;
  const errors = [...(check && !check.backup ? check.errors : []), ...refused];

  const go = async () => {
    const r = await restore.run({ text });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return setRefused(r.errors);
    if (manifest) {
      try {
        const existing = await dbGetAllTracks();
        const missing = findMissingMusic(manifest, existing);
        if (missing) {
          savePendingMissingMusic(missing);
          window.dispatchEvent(new CustomEvent(MISSING_MUSIC_EVENT));
        }
      } catch {
        // IndexedDB unavailable: skip the missing-music reminder
      }
    }
    setFiles([]);
    toast(
      r.plan
        ? `Welcome back! **${r.plan}** is restored: ${r.questions} questions, ${r.answers} answers.`
        : `Restored ${r.questions} questions and ${r.answers} answers. The backup had no plan, so add one above.`,
      "special",
      bare ? await undoChange() : undefined,
    );
    onDone?.();
    // with a plan back, the app frame moves on to /today by itself
  };

  const body: ReactNode = (
    <>
      <FileInput
        accept=".json,application/json"
        files={files}
        onChange={setFiles}
        title="Drop your progress.json here"
        description="From the unzipped Export progress file, or an older .json backup · checked the moment it lands"
        buttonLabel="Choose the backup"
      />

      {errors.length > 0 && <ImportProblems kind="backup" errors={errors} />}

      {check?.backup && sum && (
        <div className="grid gap-4 rounded-[18px] bg-sheet-2 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {sum.plan && <Pill tone="accent">{sum.plan}</Pill>}
            <Text variant="muted" as="span">{`Saved on ${formatLong(todayIST(sum.exportedAt))}`}</Text>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-4">
            <Stat value={sum.days} label="plan days" />
            <Stat value={sum.questions} label="questions" />
            <Stat value={sum.answers} label="answers" />
            <Stat value={sum.attempts} label="mock attempts" />
          </div>
          {check.backup.left_out?.includes("routines") && (
            <Text variant="muted" block>
              This backup was saved without the day routines, so the routines in this browser stay as they are.
            </Text>
          )}
          {manifest && manifestTrackCount > 0 && (
            <Callout tone="warn" title="Local songs not included">
              {`This backup lists **${manifestTrackCount}** local ${manifestTrackCount === 1 ? "song" : "songs"}${manifest.playlists.length ? ` across **${manifest.playlists.length}** ${manifest.playlists.length === 1 ? "playlist" : "playlists"}` : ""} from your previous session. Audio files can't be saved in a JSON backup, so you'll need to re-upload them in **Settings → Music → Playlists**.`}
            </Callout>
          )}
          <Callout tone="caution">
            {`CAUTION: Restoring replaces everything that is in this browser right now with the backup.${bare ? " Orbit keeps a restore point first, so you can roll back." : ""}`}
          </Callout>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" loading={restore.pending} onClick={go}>
              Restore this backup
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
    <section className="grid gap-3 rounded-[22px] bg-sheet p-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Heading level={3}>Already use Orbit? Restore your progress</Heading>
      </div>
      <Text variant="muted" block>
        Unzip the file you saved with **Export progress** and drop its **progress.json** here. Your plan, questions,
        answers, mocks and ticks come back exactly as they were.
      </Text>
      {body}
    </section>
  );
}
