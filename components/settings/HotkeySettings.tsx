"use client";
// Settings → Hotkeys: every keyboard shortcut in Orbit, read from the one list in lib/hotkeys.ts, grouped by where it
// works. Ctrl shows as Cmd on a Mac.

import { Fragment, useEffect, useState } from "react";
import { Divider, Kbd, Text } from "@/components/ui";
import { SettingGroupTitle, SettingRow } from "@/components/settings/SettingRow";
import { HOTKEYS, isMac, keyText } from "@/lib/hotkeys";

export function HotkeySettings() {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac(navigator.userAgent)), []);
  return (
    <div>
      {HOTKEYS.map((g, i) => (
        <Fragment key={g.title}>
          {i > 0 && <Divider />}
          <SettingGroupTitle>{g.title}</SettingGroupTitle>
          <Text variant="small" block>
            {g.where}
          </Text>
          {g.keys.map((h) => (
            <SettingRow key={h.does} title={h.does}>
              <span className="inline-flex items-center gap-1.5">
                {h.keys.map((k, j) => (
                  <Fragment key={k}>
                    {j > 0 && (
                      <Text as="span" variant="small">
                        or
                      </Text>
                    )}
                    <Kbd>{keyText(k, mac)}</Kbd>
                  </Fragment>
                ))}
              </span>
            </SettingRow>
          ))}
        </Fragment>
      ))}
    </div>
  );
}
