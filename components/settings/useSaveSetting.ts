"use client";
// Saves one setting from a Settings screen and shows its error, if any. Every switch, dropdown and choice in
// components/settings/ saves through it the moment it changes (text boxes wait for their own Save).

import { useToast } from "@/components/ui";
import { useMutation } from "@/lib/db/client";
import type { SettingKey } from "@/lib/settings";

export function useSaveSetting(): (key: SettingKey, value: string) => Promise<void> {
  const toast = useToast();
  const { run } = useMutation("settings.set");
  return async (key, value) => {
    const r = await run({ key, value });
    if (r && !r.ok) toast(r.error, "error");
  };
}
