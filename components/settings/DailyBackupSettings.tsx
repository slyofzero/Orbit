"use client";
// The daily backup's part of Settings → Data (components/settings/DataSettings.tsx), one SettingRow (what it does on the
// left, its buttons on the right): pick the folder, see the last save, save now, change or turn off
// (lib/export/daily.ts). Picking a folder saves a first backup at once, so you see that it works.

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui";
import { SettingButton } from "@/components/settings/SettingControls";
import { SettingRow } from "@/components/settings/SettingRow";
import {
  allowFolder,
  canPickFolder,
  onExportConfig,
  pickFolder,
  placeName,
  readExportConfig,
  saveExport,
  writeExportConfig,
  type ExportConfig,
} from "@/lib/export/daily";

const when = (ms: number) =>
  new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

export function DailyBackupSettings() {
  const toast = useToast();
  const [config, setConfig] = useState<ExportConfig | null | undefined>(undefined); // undefined = not read yet
  const [folders, setFolders] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    readExportConfig().then(setConfig, () => setConfig(null));
  }, []);
  useEffect(() => {
    setFolders(canPickFolder());
    load();
    return onExportConfig(load);
  }, [load]);

  /** Runs one button's work; anything that fails is shown. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast(`Couldn't save the backup: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const choose = () =>
    run(async () => {
      const to = canPickFolder() ? await pickFolder() : "downloads";
      if (!to) return;
      await writeExportConfig({ to, lastDay: null, lastAt: null, notNow: null });
      if (await saveExport({ daily: false }))
        toast(`Daily backup is on. The first one is saved in ${placeName(to)}.`, "success");
    });

  const saveNow = (c: ExportConfig) =>
    run(async () => {
      if (!(await allowFolder(c.to))) throw new Error("the browser has no access to the folder.");
      if (await saveExport({ daily: false })) toast(`Backup saved in ${placeName(c.to)}.`, "success");
    });

  const turnOff = () =>
    run(async () => {
      await writeExportConfig(null);
      toast("Daily backup is off. The files already saved stay where they are.", "success");
    });

  if (config === undefined) return null;
  return (
    <SettingRow
      title="Daily backup"
      about={
        config
          ? `Goes to ${placeName(config.to)} on your first visit after each day ends. ${config.lastAt ? `Last saved ${when(config.lastAt)}.` : "Nothing saved yet."}`
          : folders
            ? "Pick a folder once, and Orbit saves your progress there on your first visit after each day ends."
            : "Orbit downloads your progress on your first visit after each day ends. (To save in a folder you pick, use Chrome or Edge.)"
      }
    >
      <div className="flex flex-wrap justify-end gap-2.5 max-[560px]:justify-start">
        {config ? (
          <>
            <SettingButton loading={busy} onClick={() => void saveNow(config)}>
              Save now
            </SettingButton>
            {folders && (
              <SettingButton disabled={busy} onClick={() => void choose()}>
                Change folder
              </SettingButton>
            )}
            <SettingButton disabled={busy} onClick={() => void turnOff()}>
              Turn off
            </SettingButton>
          </>
        ) : (
          <SettingButton loading={busy} onClick={() => void choose()}>
            {folders ? "Choose a folder" : "Turn on"}
          </SettingButton>
        )}
      </div>
    </SettingRow>
  );
}
