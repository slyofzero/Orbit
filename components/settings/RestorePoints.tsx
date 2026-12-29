"use client";
// Settings → Data → "Restore points" (and the first visit → Import progress, so Start fresh can be rolled back): the
// copies Orbit keeps just before every edit and big change (docs/STORAGE.md §6), as a timeline from newest to oldest, each
// with Roll back and a download (that version as the export zip). The filled dot marks the version Orbit is showing now. While rolled back, "Back to latest" on top returns to where the user was before the first rollback. Every rollback asks
// first and says what leaves the screen; nothing is lost, since where you are now is kept too.

import { useState, type ReactNode } from "react";
import { Button, Callout, Dialog, IconButton, Pill, Spinner, Text, useToast } from "@/components/ui";
import { IconDownload } from "@/components/icons";
import { SettingButton } from "@/components/settings/SettingControls";
import { cx } from "@/components/utils/cx";
import { useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { downloadBlob } from "@/lib/download";
import { exportProgress, exportVersion } from "@/lib/export/progress";
import { RESTORE_KEEP, pointContents, pointTime, sinceText, sizeText } from "@/lib/restorePoints";

type Point = ResultOf<"restore.list">["points"][number];

/** One step of the timeline: a dot on the line, when it was, what came next, what it holds, and its button. The
 *  filled dot is the version Orbit is showing now ("You are here"); that one has no Roll back. */
function TimelineRow({
  when,
  title,
  about,
  tag,
  here = false,
  first,
  last,
  children,
}: {
  when: string;
  title: string;
  about: string;
  tag?: string;
  here?: boolean;
  first: boolean;
  last: boolean;
  children?: ReactNode;
}) {
  return (
    <li
      aria-current={here || undefined}
      className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 py-3 pl-7 max-[560px]:grid-cols-1"
    >
      {/* the line runs from the first dot to the last one */}
      {!(first && last) && (
        <span
          aria-hidden="true"
          className={cx("absolute left-[7px] w-0.5 bg-accent/45", first ? "top-5" : "top-0", last ? "h-5" : "bottom-0")}
        />
      )}
      <span
        aria-hidden="true"
        className={cx(
          "absolute top-[15px] left-0.5 size-3 rounded-full border-2 border-accent",
          here ? "bg-accent" : "bg-sheet",
        )}
      />
      <div className="grid gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="small">
            {when}
          </Text>
          {here && <Pill tone="accent">You are here</Pill>}
          {tag && <Pill tone="neutral">{tag}</Pill>}
        </span>
        <Text as="span" className="font-semibold">
          {title}
        </Text>
        <Text as="span" variant="small">
          {about}
        </Text>
      </div>
      {children && (
        <div className="flex items-center gap-2 justify-self-end max-[560px]:justify-self-start">{children}</div>
      )}
    </li>
  );
}

export function RestorePoints() {
  const toast = useToast();
  const { data, error } = useQuery("restore.list");
  const rollback = useMutation("restore.rollback");
  const clear = useMutation("restore.clear");
  const [picked, setPicked] = useState<Point | null>(null); // kept while the dialog fades out
  const [saving, setSaving] = useState<number | "now" | null>(null); // the version whose zip is being made
  const [asking, setAsking] = useState<"rollback" | "clear" | null>(null);
  if (!data)
    return error ? (
      <div className="grid justify-items-start gap-3">
        <Callout tone="caution" title="Restore points couldn't be read.">
          {`They are still saved. Close Orbit's other tabs and reload this one. What went wrong: ${error}`}
        </Callout>
        <SettingButton onClick={() => window.location.reload()}>Reload</SettingButton>
      </div>
    ) : (
      <Text variant="muted" block>
        Loading your restore points…
      </Text>
    );
  const { latest, points, current, now, bytes } = data;
  const toLatest = picked?.kind === "latest";
  const since = picked ? sinceText(picked) : "";

  const ask = (p: Point) => {
    setPicked(p);
    setAsking("rollback");
  };
  const go = async () => {
    if (!picked) return;
    const r = await rollback.run({ id: picked.id });
    if (!r) return; // the hook already showed the error
    setAsking(null);
    if (!r.ok) return toast(r.errors.join(" "), "error");
    toast(
      r.same
        ? "Orbit is already the same as that restore point, so nothing changed."
        : toLatest
          ? "You are back to the latest."
          : `Rolled back to **${pointTime(picked.created_at)}**. **Back to latest** in Settings → Data brings you back.`,
      r.same ? "neutral" : "success",
    );
  };
  /** The same zip as Export and the daily backup, of a version (or of what Orbit is showing now). */
  const download = async (p: Point | null) => {
    setSaving(p?.id ?? "now");
    try {
      const f = p ? await exportVersion(p) : await exportProgress();
      downloadBlob(f.fileName, f.blob);
      toast(`Saved **${f.fileName}** with ${f.inside.join(", ")}.`, "success");
    } catch (e) {
      toast(`Couldn't export: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setSaving(null);
    }
  };
  const downloadButton = (p: Point | null) => (
    <IconButton
      size="sm"
      label="Download this version as a zip"
      disabled={saving !== null}
      aria-busy={saving === (p?.id ?? "now")}
      onClick={() => void download(p)}
    >
      {saving === (p?.id ?? "now") ? <Spinner /> : <IconDownload />}
    </IconButton>
  );
  const clearAll = async () => {
    const n = await clear.run();
    if (n === undefined) return;
    setAsking(null);
    toast("Deleted all past versions. What Orbit is showing now stays as it is.", "success");
  };

  return (
    <>
      <Text variant="small" block>
        {`Orbit keeps a version of everything just before each change to your plan, questions, mock tests, topics, milestones or routines. The latest ${RESTORE_KEEP} edits and the latest ${RESTORE_KEEP} big changes (imports, bulk edits, deleting everything) are kept, in this browser only. Answers and ticks don't make a version.`}
      </Text>
      {points.length === 0 && !latest ? (
        <Text variant="muted" block className="pt-3">
          None yet. The first one appears after your next edit.
        </Text>
      ) : (
        <>
          <Text variant="small" block className="mt-3 mb-2 font-semibold text-ink">
            Newest first
          </Text>
          <ol className="m-0 grid list-none p-0">
            {latest ? (
              <TimelineRow
                when={pointTime(latest.created_at)}
                title="Where you were before you rolled back"
                about={pointContents(latest)}
                tag="Latest"
                first
                last={points.length === 0}
              >
                <SettingButton variant="primary" onClick={() => ask(latest)}>
                  Back to latest
                </SettingButton>
                {downloadButton(latest)}
              </TimelineRow>
            ) : (
              <TimelineRow
                when="Now"
                title="What Orbit is showing"
                about={pointContents(now)}
                here
                first
                last={points.length === 0}
              >
                {downloadButton(null)}
              </TimelineRow>
            )}
            {points.map((p, i) => (
              <TimelineRow
                key={p.id}
                when={pointTime(p.created_at)}
                title={p.label}
                about={pointContents(p)}
                tag={points.length > 1 && i === points.length - 1 ? "Oldest" : undefined}
                here={p.id === current}
                first={false}
                last={i === points.length - 1}
              >
                {p.id !== current && <SettingButton onClick={() => ask(p)}>Roll back</SettingButton>}
                {downloadButton(p)}
              </TimelineRow>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <Text variant="small" as="span">{`Space used: ${sizeText(bytes)} in this browser`}</Text>
            <SettingButton variant="danger" onClick={() => setAsking("clear")}>
              Delete past versions
            </SettingButton>
          </div>
        </>
      )}

      <Dialog
        open={asking === "rollback"}
        onClose={() => setAsking(null)}
        title={toLatest ? "Back to latest?" : "Roll back?"}
        footer={
          <>
            <Button variant="subtle" shape="box" disabled={rollback.pending} onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button variant="primary" shape="box" loading={rollback.pending} onClick={() => void go()}>
              {toLatest ? "Back to latest" : "Roll back"}
            </Button>
          </>
        }
      >
        {picked && (
          <div className="grid gap-3">
            <Text block>
              {`Everything (plan, questions, answers, mocks, ticks, settings) goes back to **${pointTime(picked.created_at)}**: ${pointContents(picked)}.`}
            </Text>
            <Callout tone="caution">
              {`${since ? `Your ${since} added since then leave the screen too.` : "Changes made since then leave the screen too."} Where you are now is kept, so you can come back to it from here.`}
            </Callout>
            <Text variant="muted" block>
              A big question bank can take a few seconds. Keep this tab open.
            </Text>
          </div>
        )}
      </Dialog>
      <Dialog
        open={asking === "clear"}
        onClose={() => setAsking(null)}
        title="Delete all past versions?"
        footer={
          <>
            <Button variant="subtle" shape="box" disabled={clear.pending} onClick={() => setAsking(null)}>
              Keep them
            </Button>
            <Button variant="danger" shape="box" loading={clear.pending} onClick={() => void clearAll()}>
              Delete past versions
            </Button>
          </>
        }
      >
        <Callout tone="caution" title="This cannot be undone.">
          {`Every past version${latest ? ", **the latest one included**," : ""} is deleted, so you can no longer roll back. What Orbit is showing now stays exactly as it is: your plan, questions, answers and settings are not touched.`}
        </Callout>
      </Dialog>
    </>
  );
}
