"use client";
// Settings → Data (was v1's "Settings and backup" at the bottom of the dashboard): Export progress (a zip: the
// backup and, as the user chooses under "In the export" (ExportSettings), the questions, the plan, the Mistake log
// and the routines, lib/export/; the backup holds the settings too), Import
// progress (lib/backup.ts; importing replaces everything, so it shows the file's preview and a CAUTION before
// anything is restored), the daily backup (DailyBackupSettings), whether the browser keeps the data (StorageSetting), Change plan, Reset milestones to the plan file's own
// (with Undo), Restore points (RestorePoints: roll back a big change, and back to latest), and Start fresh (in a red box; opens a dialog where you type "start fresh" before it deletes
// everything, clears the site's browser data and goes back to /onboarding).
// Each action is a SettingRow: what it does on the left, its button on the right.
// Import shows in place of the panel, not in a second dialog: this one already sits in the Settings dialog.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Callout, ConfirmDialog, Divider, Text, useToast } from "@/components/ui";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import { ExportSettings } from "@/components/settings/ExportSettings";
import { SettingButton } from "@/components/settings/SettingControls";
import { DailyBackupSettings } from "@/components/settings/DailyBackupSettings";
import { StorageSetting } from "@/components/settings/StorageSetting";
import { RestorePoints } from "@/components/settings/RestorePoints";
import { RestoreBackup } from "@/components/dashboard/RestoreBackup";
import { useMutation } from "@/lib/db/client";
import { downloadBlob } from "@/lib/download";
import { exportProgress } from "@/lib/export/progress";
import { clearBrowserData } from "@/lib/siteData";

/** What the user types to confirm Start fresh (ConfirmDialog: any case, spaces around it ignored). */
const CONFIRM_WORDS = "start fresh";

export function DataSettings({ onLeave }: { onLeave: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [wipe, setWipe] = useState(false); // the Start fresh dialog is open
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
  // (ConfirmDialog calls it only once "start fresh" is typed)
  const startFresh = async () => {
    if (!(await fresh.run())) return false; // the hook already showed the error
    await clearBrowserData();
    window.location.assign("/onboarding");
    return true;
  };

  if (importing)
    return (
      <div className="grid gap-3">
        <Text variant="muted" block>
          Drop the zip saved with **Export progress** here, or its **progress.json**. You see what is in it before
          anything changes.
        </Text>
        <Callout tone="caution">
          Importing REPLACES everything in this browser (plan, questions, answers, mocks, ticks, milestones, settings).
          Orbit keeps a restore point first, so you can roll back under **Restore points**. Courses are the exception:
          the file's courses are added to yours or bring them up to date, and none is removed.
        </Callout>
        <div className="flex flex-wrap gap-2.5">
          <SettingButton onClick={() => setImporting(false)}>Back</SettingButton>
          <SettingButton loading={exporting} onClick={download}>
            Export progress first
          </SettingButton>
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
    <div>
      <GroupTitle>Backup</GroupTitle>
      <Row
        title="Export and import"
        about="Your progress and these settings live in this browser only. **Export** saves a copy as a zip you can keep; **Import** brings one back and replaces everything in this browser, except your courses: those it adds to."
      >
        <div className="grid gap-1 max-[560px]:flex max-[560px]:flex-wrap max-[560px]:gap-2">
          <SettingButton loading={exporting} onClick={download}>
            Export
          </SettingButton>
          <SettingButton onClick={() => setImporting(true)}>Import</SettingButton>
        </div>
      </Row>
      <DailyBackupSettings />
      <StorageSetting />
      <div className="mt-2">
        <Callout tone="caution" compact>
          Do NOT clear this site's data in your browser without exporting first.
        </Callout>
      </div>

      <Divider />
      <div className="rounded-sm border border-accent/45 bg-accent-soft/40 p-4">
        <GroupTitle>Restore points</GroupTitle>
        <RestorePoints />
      </div>

      <Divider />
      <GroupTitle>In the export</GroupTitle>
      <ExportSettings />

      <Divider />
      <GroupTitle>Plan</GroupTitle>
      <Row title="Change plan" about="Open the plan page to load a new plan file in place of this one.">
        <SettingButton
          onClick={() => {
            onLeave();
            router.push("/planner/manage");
          }}
        >
          Change plan
        </SettingButton>
      </Row>
      <Row
        title="Reset milestones"
        about="Put the milestones back to the ones in the plan file, dropping the ones you added or moved. You can undo it."
      >
        <SettingButton loading={reset.pending} onClick={resetMilestones}>
          Reset milestones
        </SettingButton>
      </Row>

      <Divider />
      <GroupTitle>Start over</GroupTitle>
      <div className="rounded-sm border border-red/45 bg-red-soft/60 px-4">
        <Row
          title="Start fresh"
          about="Delete everything in Orbit and begin again from the welcome screen. Restore points stay, so it can be rolled back, except for your courses."
        >
          <SettingButton variant="danger" onClick={() => setWipe(true)}>
            Start fresh
          </SettingButton>
        </Row>
      </div>
      <ConfirmDialog
        open={wipe}
        onClose={() => setWipe(false)}
        title="Start fresh?"
        phrase={CONFIRM_WORDS}
        heading="This deletes everything you see."
        warning="It deletes your plan, questions, ticks, practice, mocks, milestones, courses and settings, and clears this site's saved data, then takes you to the welcome screen. Restore points stay: to undo it, pick **Import progress** on the welcome screen and roll back. **Courses are not in restore points**: only an export brings back your answers, notes and drafts. For good? Use **Delete past versions** first. Clearing this site's data in the browser deletes them too, so **Export** what you must not lose."
        keepLabel="Keep my data"
        confirmLabel="Delete everything"
        pending={fresh.pending}
        onConfirm={startFresh}
      />
    </div>
  );
}
