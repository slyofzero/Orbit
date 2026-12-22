"use client";
// Settings → Data: whether the browser keeps Orbit's data, the space used, and a button to ask it to
// (lib/keepStorage.ts).

import { useEffect, useState } from "react";
import { IconCheck } from "@/components/icons";
import { useToast } from "@/components/ui";
import { SettingButton } from "@/components/settings/SettingControls";
import { SettingRow } from "@/components/settings/SettingRow";
import { askToKeep, readStorage, storageAbout, type StorageInfo } from "@/lib/keepStorage";

export function StorageSetting() {
  const toast = useToast();
  const [info, setInfo] = useState<StorageInfo | null>(null); // null = not read yet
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
    <SettingRow title="Browser storage" about={storageAbout(info)}>
      {/* always shown: highlighted when there is something to ask, greyed out when the data is kept or the browser
          can't say. Not a switch: a site can ask for this, but only the browser's own settings can take it back. */}
      <SettingButton
        variant={info.state === "may_clear" ? "primary" : "subtle"}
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
