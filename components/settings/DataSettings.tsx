"use client";
// Settings → Data: caution box first, Export / Import, daily backup, browser storage, what the export holds, restore
// points, change plan, reset milestones (with Undo), and Start fresh (type "start fresh" to confirm).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconCalendar, IconDownload, IconRefresh, IconTrash, IconUpload } from "@/components/icons";
import { Callout, ConfirmDialog, Text, useToast } from "@/components/ui";
import { DailyBackupSettings } from "@/components/settings/DailyBackupSettings";
import { ExportSettings } from "@/components/settings/ExportSettings";
import { RestorePoints } from "@/components/settings/RestorePoints";
import { SettingButton } from "@/components/settings/SettingControls";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import { StorageSetting } from "@/components/settings/StorageSetting";
import { RestoreBackup } from "@/components/dashboard/RestoreBackup";
import { useMutation } from "@/lib/db/client";
import { downloadBlob } from "@/lib/download";
import { exportProgress } from "@/lib/export/progress";
import { clearBrowserData } from "@/lib/siteData";

const CONFIRM_WORDS = "start fresh";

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

  const startFresh = async () => {
    if (!(await fresh.run())) return false;
    await clearBrowserData();
    window.location.assign("/?start=choose");
    return true;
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
          Orbit keeps a restore point first, so you can roll back under **Restore points**.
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
    <div className="grid gap-[9px]">
      <div role="alert" className="mb-1 rounded-[11px] border-2 border-red bg-transparent px-[17px] py-[13px] text-ink">
        <Text as="span" block className="font-semibold text-ink">
          Your work lives in this browser only
        </Text>
        <Text as="span" block className="text-ink">
          Do not clear this site&apos;s data without exporting first.
        </Text>
      </div>

      <Row
        icon={<IconUpload />}
        tone="pond"
        title="Export progress"
        about="Everything: plan, questions, answers, mocks and settings, in one zip."
      >
        <SettingButton variant="primary" loading={exporting} onClick={download}>
          Export
        </SettingButton>
      </Row>

      <Row
        icon={<IconDownload />}
        tone="pond"
        title="Import progress"
        about="Brings a saved copy back. It replaces what is here."
      >
        <SettingButton variant="strong" onClick={() => setImporting(true)}>
          Import
        </SettingButton>
      </Row>

      <DailyBackupSettings />
      <StorageSetting />

      <GroupTitle>What the export holds</GroupTitle>
      <ExportSettings />

      <GroupTitle>Restore points</GroupTitle>
      <div className="rounded-[12px] bg-sheet-2 p-4">
        <RestorePoints />
      </div>

      <GroupTitle>Plan</GroupTitle>
      <Row
        icon={<IconCalendar />}
        tone="pond"
        title="Change plan"
        about="Open the plan page to load a new plan file in place of this one."
      >
        <SettingButton
          onClick={() => {
            onLeave();
            router.push("/plan/list");
          }}
        >
          Change plan
        </SettingButton>
      </Row>
      <Row
        icon={<IconRefresh />}
        tone="pond"
        title="Reset milestones"
        about="Put the milestones back to the ones in the plan file. You can undo it."
      >
        <SettingButton loading={reset.pending} onClick={resetMilestones}>
          Reset milestones
        </SettingButton>
      </Row>

      <GroupTitle>Start over</GroupTitle>
      <div className="rounded-[12px] border-2 border-red/45 bg-red-soft/50">
        <Row
          icon={<IconTrash />}
          tone="red"
          className="bg-transparent!"
          title="Start fresh"
          about="Deletes everything and begins from the first screen. Restore points stay."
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
        warning="It deletes your plan, questions, ticks, practice, mocks, milestones and settings, and clears this site's saved data, then takes you to the welcome screen. Restore points stay: to undo it, pick **Import progress** on the welcome screen and roll back. For good? Use **Delete past versions** first. Clearing this site's data in the browser deletes them too, so **Export** what you must not lose."
        keepLabel="Keep my data"
        confirmLabel="Delete everything"
        pending={fresh.pending}
        onConfirm={startFresh}
      />
    </div>
  );
}
