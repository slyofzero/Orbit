"use client";
// Settings → Data: whether the browser keeps Orbit's data, the space used, and a button to ask it to
// (lib/keepStorage.ts).

import { useEffect, useState } from "react";
import { IconCheck, IconDisk } from "@/components/icons";
import { useToast } from "@/components/ui";
import { SettingButton } from "@/components/settings/SettingControls";
import { SettingRow } from "@/components/settings/SettingRow";
import { askToKeep, readStorage, storageAbout, type StorageInfo } from "@/lib/keepStorage";

export function StorageSetting() {
  const toast = useToast();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void readStorage(navigator.storage).then(setInfo);
  }, []);

  const ask = async () => {
    setBusy(true);
    const kept = await askToKeep(navigator.storage);
    setInfo(await readStorage(navigator.storage));
    setBusy(false);
    if (kept) toast("The browser will keep Orbit's data.", "success");
    else toast("The browser said no for now. Turn on **Daily backup** so you always have a copy.", "error");
  };

  if (!info) return null;
  return (
    <SettingRow icon={<IconDisk />} tone="pond" title="Browser storage" about={storageAbout(info)}>
      <SettingButton
        variant={info.state === "may_clear" ? "strong" : "subtle"}
        disabled={info.state !== "may_clear"}
        loading={busy}
        icon={info.state === "kept" ? <IconCheck /> : undefined}
        onClick={() => void ask()}
      >
        {info.state === "kept" ? "Data is kept" : "Keep my data"}
      </SettingButton>
    </SettingRow>
  );
}
