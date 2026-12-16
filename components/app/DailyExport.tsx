"use client";
// Saves the daily backup on the first visit of each plan day (lib/export/daily.ts), once the page has settled: so only
// after the day before has ended (3 AM by default, Settings → Study → The day ends at). Shows
// nothing, except when the browser wants the user's OK for the folder again: then a dialog, because the browser
// only asks after a click. Also looks when you come back to a tab left open since yesterday, and when the day
// ends while the tab stays open.

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog, Text, useToast } from "@/components/ui";
import {
  allowFolder,
  folderPermission,
  placeName,
  readExportConfig,
  saveExport,
  writeExportConfig,
  type ExportTo,
} from "@/lib/export/daily";
import { autoExportStep } from "@/lib/export/dailyRules";
import { dayEndsAt, planToday, type IsoDate } from "@/lib/dates";

/** Let the page load its own data first. */
const SETTLE_MS = 4000;

export function DailyExport() {
  const toast = useToast();
  const path = usePathname();
  const [ask, setAsk] = useState<ExportTo | null>(null);
  const [open, setOpen] = useState(false);
  const tried = useRef<IsoDate | null>(null); // one try a day per page load, so a failure doesn't nag

  const save = async (to: ExportTo) => {
    try {
      if (await saveExport({ daily: true })) toast(`Today's backup is saved in ${placeName(to)}.`, "success");
    } catch (e) {
      toast(`Couldn't save today's backup: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    let timer = 0;
    let live = true;
    const look = async () => {
      const today = planToday();
      if (document.visibilityState !== "visible" || tried.current === today) return;
      const config = await readExportConfig();
      if (!config) return;
      const permission = await folderPermission(config.to);
      const step = autoExportStep({ config, today, path, permission });
      if (!live || step === "wait" || tried.current === today) return;
      tried.current = today;
      if (step === "save") return saveRef.current(config.to);
      setAsk(config.to);
      setOpen(true);
    };
    let atEnd = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void look().catch((e) => console.warn("Daily backup:", e)), SETTLE_MS);
      // a tab left open past the day's end looks again then (capped: browsers fire long timers at once)
      window.clearTimeout(atEnd);
      atEnd = window.setTimeout(soon, Math.min(dayEndsAt(planToday()) - Date.now() + 1000, 2 ** 31 - 1));
    };
    soon();
    document.addEventListener("visibilitychange", soon);
    window.addEventListener("focus", soon);
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearTimeout(atEnd);
      document.removeEventListener("visibilitychange", soon);
      window.removeEventListener("focus", soon);
    };
  }, [path]);

  const notToday = async () => {
    setOpen(false);
    const config = await readExportConfig();
    if (config) await writeExportConfig({ ...config, notNow: planToday() });
  };

  const allow = async () => {
    if (!ask) return;
    const ok = await allowFolder(ask).catch(() => false);
    if (!ok) {
      toast("Today's backup wasn't saved: the browser has no access to the folder.", "error");
      return notToday();
    }
    setOpen(false);
    await save(ask);
  };

  // Not drawn until it is first needed: in dev, Next's segment explorer wraps layouts differently on the server
  // and in the browser, so a dialog's useId drawn during the first paint mismatches (a hydration warning).
  // Kept once shown, so it still fades out.
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    if (open) setNeeded(true);
  }, [open]);
  if (!needed && !open) return null;

  return (
    <Dialog
      open={open}
      onClose={() => void notToday()}
      title="Save today's backup?"
      footer={
        <>
          <Button variant="soft" onClick={() => void notToday()}>
            Not today
          </Button>
          <Button onClick={() => void allow()}>Save backup</Button>
        </>
      }
    >
      <Text block>
        {`Your browser needs your OK to save in ${ask ? placeName(ask) : "the folder"}. If it offers **Allow on every visit**, choose that and Orbit saves each day without asking.`}
      </Text>
    </Dialog>
  );
}
