// The user's own settings (table `settings`, one row per key). Every key, its default and its check live here;
// the settings.* queries (lib/db/queries/settings.ts) refuse anything this file doesn't accept. The table is in the
// backup (lib/backup.ts), so Export progress carries every setting and Import progress brings them back. A value
// that fails its check (an old or hand-edited backup) reads as the default.

import { validateAgentUrl } from "@/lib/agent/validate";
import { LOCK_MIN, LOCK_NEVER } from "@/lib/dashboard";
import { DAY_END_MAX } from "@/lib/dates";

export const NAME_MAX = 40;
/** Mistakes come back this many days after their day, at least and at most (Settings → Study). */
export const REVISIT_DAYS_MIN = 1;
export const REVISIT_DAYS_MAX = 30;
/** The longest "how I like to study" text for the routine prompt (Planner → Routine). */
export const ROUTINE_STYLE_MAX = 3000;

/** Every setting there is, with its default. A key with no row reads as its default. */
export const SETTING_DEFAULTS = {
  /** what the dashboard greeting calls you ("Good morning, Asha"); "" = no name */
  name: "",
  /** "1" = the user pressed "Skip for now" on /onboarding: the app opens without a plan; "" = not skipped */
  setup_skipped: "",
  /** light · dark · system. A copy of the browser's own choice (lib/theme.ts), so a backup carries it;
   *  "" = never chosen since settings had it (the browser's choice stays) */
  theme: "",
  /** cosmic events: on = on their own and from the sparkle button · asked = only from the button · off = never */
  cosmic: "on",
  /** the faint twinkling stars behind every page (components/background/ambient/AmbientCanvas.tsx): on · off */
  ambient: "on",
  /** the study buddy in the side rail (components/companion): on · off */
  buddy: "on",
  /** the hour (IST, 0 = midnight) the plan's day ends the next morning (lib/dates.ts planClock), "0" to DAY_END_MAX */
  day_ends_at: "3",
  /** the hour (IST) today's tasks and linked questions lock for editing (lib/dashboard.ts dayLock), LOCK_MIN to 23,
   *  or LOCK_NEVER (24): today never locks, only past days */
  lock_hour: "9",
  /** days after a plan day (or its last tick) its mistakes come back when no date was chosen (lib/db/queries/mistakes.ts) */
  revisit_days: "3",
  /** how the user likes to study, in their words (sources, techniques, session lengths…): put into every routine
   *  prompt (lib/prompts/routinePrompt.ts); "" = none */
  routine_style: "",
  /** videos played in Orbit (components/ui/VideoClip.tsx, lib/video.ts `videoDefaults`): the speed each one starts
   *  at, its caption size (YouTube's -2 to 2: 50% to 200%, 0 = 100%; 3 from before reads 200%), whether captions start
   *  on, and whether pressing play opens it full screen (Settings → Videos, Planner → Study style) */
  video_speed: "1",
  video_caption_size: "0",
  video_captions: "off",
  video_fullscreen: "off",
  /** what the export zip holds besides the files it always has (lib/export/options.ts, Settings → Data): on · off.
   *  plan.json, questions.json, mistakes.json, stats.json and routines.json as files of their own, and whether progress.json
   *  carries the day routines */
  export_plan: "on",
  export_questions: "on",
  export_mistakes: "on",
  export_stats: "on",
  export_routines: "off",
  routines_in_progress: "on",
  /** local AI agent connection (lib/agent/, Settings → Local Agent): on · off */
  agent_enabled: "off",
  /** connector protocol: bridge (Orbit localhost bridge for Claude / Antigravity) · openai · ollama */
  agent_connector: "bridge",
  /** target agent when connector is bridge: claude · antigravity · custom */
  agent_target: "claude",
  /** localhost endpoint URL; "" = default for the selected connector */
  agent_url: "",
  /** optional bearer token / shared secret for the local endpoint */
  agent_token: "",
  /** optional model name (for OpenAI-compatible, Ollama, or Claude model override) */
  agent_model: "",
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = { [K in SettingKey]: string };

export const isSettingKey = (k: string): k is SettingKey => Object.hasOwn(SETTING_DEFAULTS, k);

/** The values a choice setting may hold ("" is always allowed: it means the default). */
const CHOICES: Partial<Record<SettingKey, readonly string[]>> = {
  setup_skipped: ["1"],
  theme: ["light", "dark", "system"],
  cosmic: ["on", "asked", "off"],
  ambient: ["on", "off"],
  buddy: ["on", "off"],
  video_speed: ["0.25", "0.5", "0.75", "1", "1.25", "1.5", "1.75", "2"],
  video_caption_size: ["-2", "-1", "0", "1", "2", "3"],
  video_captions: ["on", "off"],
  video_fullscreen: ["on", "off"],
  export_plan: ["on", "off"],
  export_questions: ["on", "off"],
  export_mistakes: ["on", "off"],
  export_stats: ["on", "off"],
  export_routines: ["on", "off"],
  routines_in_progress: ["on", "off"],
  agent_enabled: ["on", "off"],
  agent_connector: ["bridge", "openai", "ollama"],
  agent_target: ["claude", "antigravity", "custom"],
};

/** A whole number from `min` to `max` written as plain digits, or null. */
function wholeIn(raw: string, min: number, max: number): number | null {
  if (!/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

/** Checks and tidies one setting's value. `value` is what is stored ("" deletes the row: back to the default). */
export function checkSetting(key: string, raw: string): { value: string | null; error: string | null } {
  if (!isSettingKey(key)) return { value: null, error: `"${key}" isn't a setting.` };
  if (key === "name") {
    const v = raw.replace(/\s+/g, " ").trim();
    if (v.length > NAME_MAX) return { value: null, error: `Your name can be at most ${NAME_MAX} characters.` };
    return { value: v, error: null };
  }
  const v = raw.trim();
  if (v === "") return { value: "", error: null };
  if (key === "routine_style") {
    if (v.length > ROUTINE_STYLE_MAX)
      return { value: null, error: `Your study style can be at most ${ROUTINE_STYLE_MAX} characters.` };
    return { value: v, error: null };
  }
  const choices = CHOICES[key];
  if (choices) {
    if (!choices.includes(v)) return { value: null, error: `"${key}" is one of ${choices.join(", ")}.` };
    return { value: v, error: null };
  }
  if (key === "day_ends_at") {
    const n = wholeIn(v, 0, DAY_END_MAX);
    if (n === null) return { value: null, error: `The day can end at midnight or up to ${DAY_END_MAX} AM.` };
    return { value: String(n), error: null };
  }
  if (key === "lock_hour") {
    const n = wholeIn(v, LOCK_MIN, LOCK_NEVER);
    if (n === null) return { value: null, error: `Today can lock from ${LOCK_MIN} AM to 11 PM, or never.` };
    return { value: String(n), error: null };
  }
  if (key === "revisit_days") {
    const n = wholeIn(v, REVISIT_DAYS_MIN, REVISIT_DAYS_MAX);
    if (n === null)
      return { value: null, error: `Mistakes come back after ${REVISIT_DAYS_MIN} to ${REVISIT_DAYS_MAX} days.` };
    return { value: String(n), error: null };
  }
  if (key === "agent_url") {
    const c = validateAgentUrl(v);
    if (c.error !== null) return { value: null, error: c.error };
    return { value: c.url ?? "", error: null };
  }
  if (key === "agent_token" || key === "agent_model") {
    if (v.length > 500) return { value: null, error: "Too long (at most 500 characters)." };
    return { value: v, error: null };
  }
  return { value: v, error: null };
}

/** Rows from the table → every setting, defaults filled in. Unknown keys and values that fail their check are ignored. */
export function readSettings(rows: readonly { key: string; value: string }[]): Settings {
  const out: Settings = { ...SETTING_DEFAULTS };
  for (const r of rows) {
    if (!isSettingKey(r.key)) continue;
    const c = checkSetting(r.key, r.value);
    if (c.value) out[r.key] = c.value;
  }
  return out;
}

/** "Midnight", "1 AM" … for the hour the day ends. */
export const dayEndLabel = (h: number) => (h === 0 ? "Midnight" : `${h} AM`);
