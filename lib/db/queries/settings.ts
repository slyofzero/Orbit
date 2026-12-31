// Settings: the user's own settings (table `settings`; keys, defaults and checks in lib/settings.ts).
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";
import type { Sql } from "@/lib/db/sql";
import { addFocusTime } from "@/lib/focusTime";
import { checkSetting, readSettings, SETTING_DEFAULTS } from "@/lib/settings";

const MAX_KEYS = Object.keys(SETTING_DEFAULTS).length + 50;

/** Every setting, read inside another query (the worker has no copy of the page's settings). */
export const settingsIn = (sql: Sql) =>
  readSettings(sql.all<{ key: string; value: string }>(`SELECT key, value FROM settings LIMIT ${MAX_KEYS}`));

/** One checked value; "" removes the row, so it reads as the default. */
export function saveSetting(sql: Sql, key: string, value: string): void {
  if (value === "") sql.run("DELETE FROM settings WHERE key = ?", [key]);
  else
    sql.run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, Date.now()],
    );
}

export const settingsQueries = {
  /** Every setting, defaults filled in for keys with no row. */
  "settings.all": read(["settings"], (sql) => settingsIn(sql)),

  /** Saves one setting (checked by lib/settings.ts). An empty value removes the row, so it reads as the default. */
  "settings.set": write(["settings"], (sql, p: { key: string; value: string }) => {
    const c = checkSetting(p.key, p.value);
    if (c.value === null) return { ok: false as const, error: c.error! };
    saveSetting(sql, p.key, c.value);
    return { ok: true as const, value: c.value };
  }),

  /** Saves several settings together (Settings → Study's Save changes): every value is checked first, and if one
   *  is refused nothing is saved. One write, so the page restarts once for a new day end and lock hour together. */
  "settings.setMany": write(["settings"], (sql, p: { values: Record<string, string> }) => {
    const checked: [string, string][] = [];
    for (const [key, value] of Object.entries(p.values)) {
      const c = checkSetting(key, value);
      if (c.value === null) return { ok: false as const, error: c.error! };
      checked.push([key, c.value]);
    }
    for (const [key, value] of checked) saveSetting(sql, key, value);
    return { ok: true as const, saved: checked.length };
  }),

  /** Adds elapsed Focus timer milliseconds to an IST day's study total (lib/focusTime.ts). */
  "focus.addTime": write(["settings"], (sql, p: { day: string; ms: number }) => {
    // the row itself, not the checked settings: those read as "" when it is damaged, and this write would wipe it
    const prev =
      sql.all<{ value: string }>("SELECT value FROM settings WHERE key = 'focus_time' LIMIT 1")[0]?.value ?? "";
    const next = addFocusTime(prev, p.day, p.ms);
    if (next !== prev) saveSetting(sql, "focus_time", next);
    return { ok: true as const };
  }),
};
