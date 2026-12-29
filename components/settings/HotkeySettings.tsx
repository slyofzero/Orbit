"use client";
// Settings → Keys: every keyboard shortcut in Orbit, read from the one list in lib/hotkeys.ts, grouped by where it
// works. Ctrl shows as Cmd on a Mac.

import { Fragment, useEffect, useState } from "react";
import { IconKeyboard } from "@/components/icons";
import { Kbd, Text } from "@/components/ui";
import { SettingGroupTitle, SettingRow } from "@/components/settings/SettingRow";
import { HOTKEYS, isMac, keyText } from "@/lib/hotkeys";

export function HotkeySettings() {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac(navigator.userAgent)), []);
  return (
    <div className="grid gap-1">
      {HOTKEYS.map((g, i) => (
        <Fragment key={g.title}>
          <SettingGroupTitle className={i === 0 ? "mt-0" : undefined}>{g.title}</SettingGroupTitle>
          <Text variant="small" block className="mb-1 text-gray">
            {g.where}
          </Text>
          <div className="grid gap-2">
            {g.keys.map((h) => (
              <SettingRow key={h.does} icon={<IconKeyboard />} tone="wood" title={h.does}>
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  {h.keys.map((k, j) => (
                    <Fragment key={k}>
                      {j > 0 && (
                        <Text as="span" variant="small" className="text-gray">
                          or
                        </Text>
                      )}
                      <Kbd>{keyText(k, mac)}</Kbd>
                    </Fragment>
                  ))}
                </span>
              </SettingRow>
            ))}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
