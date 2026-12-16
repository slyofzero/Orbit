"use client";
// Settings → Data (was v1's "Settings and backup" at the bottom of the dashboard): Export progress (a zip: the
// backup, the questions, the plan and the Mistake log, lib/export/zip.ts; the backup holds the settings too), Import
// progress (lib/backup.ts; importing replaces everything, so it shows the file's preview and a CAUTION before
// anything is restored), the daily backup (DailyBackupSettings), Change plan, Reset milestones to the plan file's own
// (with Undo), and Start fresh (deletes everything, clears the site's browser data and goes back to /onboarding).
// Import shows in place of the panel, not in a second dialog: this one already sits in the Settings dialog.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Divider, Heading, Text, useToast } from "@/components/ui";
import { DailyBackupSettings } from "@/components/dashboard/DailyBackupSettings";
import { RestoreBackup } from "@/components/dashboard/RestoreBackup";
import { useMutation } from "@/lib/db/client";
import { downloadBlob } from "@/lib/download";
import { exportProgress } from "@/lib/export/progress";
import { clearBrowserData } from "@/lib/siteData";

export function DataSettings({ onLeave }: { onLeave: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [wipe, setWipe] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fresh = useMutation("app.startFresh");
  const reset = useMutation("milestone.reset");
  const { run: restoreAll } = useMutation("milestone.restoreAll");

  const resetMilestones = async () => {
    const r = await reset.run();
    if (!r) return;
    if (!r.ok) return toast(r.errors.join(" "), "error");
    toast(`Milestones are back to the plan's own (**${r.count}**).`, "success", {
      label: "Undo",
      onClick: async () => {
        const u = await restoreAll({ rows: r.before });
        if (u && !u.ok) toast(`Couldn't undo: ${u.errors.join(" ")}`, "error");
      },
    });
  };

  const download = async () => {
    setExporting(true);
    try {
      const r = await exportProgress();
      downloadBlob(r.fileName, r.blob);
      toast(
        `Saved a zip with ${r.inside.join(", ")} (**${r.questions}** questions, **${r.answers}** answers) and your settings. Keep the file safe.`,
        "success",
      );
    } catch (e) {
      toast(`Couldn't export: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setExporting(false);
    }
  };

  // 🔴 deletes everything, then clears the browser's data for this site and starts over at /onboarding
  const startFresh = async () => {
    if (!(await fresh.run())) return; // the hook already showed the error
    await clearBrowserData();
    window.location.assign("/onboarding");
  };

  if (importing)
    return (
      <div className="grid gap-3">
        <Text variant="muted" block>
          Unzip the file saved with **Export progress** and drop its **progress.json** here. You see what is in it
          before anything changes.
        </Text>
        <Callout tone="caution">
          Importing REPLACES everything in this browser (plan, questions, answers, mocks, ticks, milestones, settings).
          Export progress first if you may want today's data back.
        </Callout>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="soft" onClick={() => setImporting(false)}>
            Back
          </Button>
          <Button variant="soft" loading={exporting} onClick={download}>
            Export progress first
          </Button>
        </div>
        <RestoreBackup
          bare
          onDone={() => {
            setImporting(false);
            onLeave();
          }}
        />
      </div>
    );

  return (
    <div className="grid gap-3">
      <Heading level={3}>Backup</Heading>
      <Text variant="small" block>
        Your progress and these settings live in this browser only. Export keeps a copy as a zip; Import brings one
        back.
      </Text>
      <div className="flex flex-wrap gap-2.5">
        <Button variant="soft" loading={exporting} onClick={download}>
          Export progress
        </Button>
        <Button variant="soft" onClick={() => setImporting(true)}>
          Import progress
        </Button>
      </div>
      <DailyBackupSettings />
      <Callout tone="caution">Do NOT clear this site's data in your browser without exporting first.</Callout>

      <Divider />
      <Heading level={3}>Plan</Heading>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="soft"
          onClick={() => {
            onLeave();
            router.push("/planner/manage");
          }}
        >
          Change plan
        </Button>
        <Button variant="soft" loading={reset.pending} onClick={resetMilestones}>
          Reset milestones to the plan&apos;s own
        </Button>
      </div>

      <Divider />
      <Heading level={3}>Start over</Heading>
      {!wipe ? (
        <Button variant="soft" className="justify-self-start" onClick={() => setWipe(true)}>
          Start fresh
        </Button>
      ) : (
        <div className="grid gap-2.5">
          <Text variant="small" block>
            Deletes your plan, questions, ticks, practice, mocks, milestones and settings, and clears this site's saved
            data. It can't be undone: export first if you may want it back.
          </Text>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="danger" loading={fresh.pending} onClick={startFresh}>
              Yes, delete everything
            </Button>
            <Button variant="soft" disabled={fresh.pending} onClick={() => setWipe(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
