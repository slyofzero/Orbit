"use client";
// Settings → Data → "What the export holds": what the export zip holds besides the files it always has. One switch per
// choice (lib/export/options.ts EXPORT_CHOICES); each is a setting (lib/settings.ts), saved at once, and both Export
// and the daily backup follow it.

import { IconBox } from "@/components/icons";
import { Callout, Switch, Text } from "@/components/ui";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useQuery } from "@/lib/db/client";
import { ALWAYS_IN_EXPORT, EXPORT_CHOICES, EXPORT_SETTING, exportOptions } from "@/lib/export/options";

export function ExportSettings() {
  const settings = useQuery("settings.all").data;
  const save = useSaveSetting();
  if (!settings) return null;
  const on = exportOptions(settings);

  const set = (key: keyof typeof EXPORT_SETTING, value: boolean) => save(EXPORT_SETTING[key], value ? "on" : "off");

  return (
    <div className="grid gap-2">
      <Text variant="small" block className="text-gray">
        {`Always in it: ${ALWAYS_IN_EXPORT.map((f) => `**${f}**`).join(", ")}. Choose what else goes in.`}
      </Text>
      {EXPORT_CHOICES.map((c) => (
        <Row key={c.key} icon={<IconBox />} tone="pond" title={c.title} about={c.about}>
          <Switch label={on[c.key] ? "On" : "Off"} checked={on[c.key]} onChange={(v) => set(c.key, v)} />
        </Row>
      ))}
      {!on.routinesFile && !on.routinesInProgress && (
        <Callout tone="caution" compact>
          Your day routines aren't in the export at all: turn on one of the two routine switches to keep them.
        </Callout>
      )}
    </div>
  );
}
