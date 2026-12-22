"use client";
// Asks the browser to keep Orbit's storage once the database is open (rules: lib/keepStorage.ts). Shows nothing;
// the result is in Settings → Data (components/settings/StorageSetting.tsx).

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useDbStatus } from "@/lib/db/client";
import { askToKeep, readStorage, shouldAskToKeep } from "@/lib/keepStorage";

const ASKED_KEY = "orbit.storage.askedAt"; // when Orbit last asked by itself (ms)

export function KeepStorage() {
  const path = usePathname();
  const open = useDbStatus().info !== null;

  useEffect(() => {
    if (!open) return;
    let live = true;
    void (async () => {
      const { state } = await readStorage(navigator.storage);
      if (!live) return;
      try {
        const asked = Number(localStorage.getItem(ASKED_KEY)) || null;
        if (!shouldAskToKeep({ state, path, askedAt: asked, now: Date.now() })) return;
        localStorage.setItem(ASKED_KEY, String(Date.now())); // before asking, so other tabs don't ask too
      } catch {
        return; // can't remember asking, so don't risk asking on every visit
      }
      await askToKeep(navigator.storage);
    })();
    return () => {
      live = false;
    };
  }, [open, path]);

  return null;
}
