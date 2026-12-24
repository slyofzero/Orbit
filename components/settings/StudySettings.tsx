"use client";
// Settings → Study: your name, when the plan's day ends, when today's plan locks, when mistakes come back, routine
// reminders and your study style (the same setting as the Planner's Study style button, components/routine/RoutineStyle). How videos
// start is its own tab, Settings → Videos (VideoSettings).
// Dropdowns, switches and choices save the moment they change (a new day end or lock hour opens the current page
// again, AppFrame's `dayKey`). The two text boxes wait for their own Save (the name also on Enter): their draft lives
// in SettingsDialog, so closing the dialog can say it was dropped.

import { useState } from "react";
import { Divider, Switch, Text, useToast } from "@/components/ui";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import {
  SettingButton,
  SettingDropdown,
  SettingTextArea,
  SettingTextField,
} from "@/components/settings/SettingControls";
import { NUDGE_NOTES, REMINDER_NOTES, chime } from "@/components/utils/chime";
import { askDesktop, desktopAllowed, desktopNotice } from "@/components/utils/desktopNotice";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { STUDY_STYLE_EXAMPLE } from "@/components/routine/RoutineStyle";
import { useMutation } from "@/lib/db/client";
import { LOCK_HOUR, LOCK_MIN, LOCK_NEVER, lockLabel } from "@/lib/dashboard";
import { DAY_END_MAX, DAY_ENDS_AT } from "@/lib/dates";
import { REVISIT_DEFAULT } from "@/lib/mistakes";
import {
  NAME_MAX,
  REVISIT_DAYS_MAX,
  REVISIT_DAYS_MIN,
  ROUTINE_STYLE_MAX,
  dayEndLabel,
  type Settings,
} from "@/lib/settings";

/** The Study text boxes: a draft until their own Save (or Enter in the name). Everything else saves at once. */
type Drafted = "name" | "routine_style";
export type StudyDraft = Partial<Record<Drafted, string>>;

const DAY_ENDS = Array.from({ length: DAY_END_MAX + 1 }, (_, h) => ({
  value: String(h),
  label: `${dayEndLabel(h)}${h === DAY_ENDS_AT ? " (default)" : ""}`,
}));
const LOCKS = Array.from({ length: LOCK_NEVER - LOCK_MIN + 1 }, (_, i) => {
  const h = LOCK_MIN + i;
  return {
    value: String(h),
    description: h === LOCK_NEVER ? "Only past days lock" : undefined,
    label: h === LOCK_NEVER ? "Never" : `${lockLabel(h)}${h === LOCK_HOUR ? " (default)" : ""}`,
  };
});
const REVISIT = Array.from({ length: REVISIT_DAYS_MAX - REVISIT_DAYS_MIN + 1 }, (_, i) => {
  const n = REVISIT_DAYS_MIN + i;
  return { value: String(n), label: `${n} day${n === 1 ? "" : "s"}${n === REVISIT_DEFAULT ? " (default)" : ""}` };
});

const REMINDERS = [
  { value: "on", label: "Sound and message" },
  { value: "silent", label: "Message only" },
  { value: "off", label: "Off" },
];

export function StudySettings({
  s,
  draft,
  setDraft,
}: {
  s: Settings;
  draft: StudyDraft;
  setDraft: (d: StudyDraft) => void;
}) {
  const toast = useToast();
  const set = useSaveSetting();
  const many = useMutation("settings.setMany");

  const shown = (k: Drafted) => draft[k] ?? s[k];
  const pick = (k: Drafted, v: string) => {
    const next = { ...draft, [k]: v };
    if (v.trim() === s[k]) delete next[k]; // back to the saved value: nothing to save
    setDraft(next);
  };
  const discard = (k: Drafted) => {
    const next = { ...draft };
    delete next[k];
    setDraft(next);
  };
  /** Saves one text box; the other stays as it is. */
  const save = async (k: Drafted) => {
    const value = draft[k];
    if (value === undefined) return;
    const r = await many.run({ values: { [k]: value } });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    discard(k);
    const v = value.trim();
    if (k === "name") toast(v ? `Hello, **${v}**! The greeting uses your name now.` : "Name removed.", "success");
    else toast(v ? "Saved. Every routine prompt now carries your study style." : "Study style cleared.", "success");
  };
  /** Saves the choice and plays an example of it, the same toast and sound as a real reminder (RoutineReminder). */
  const setReminders = (v: string) => {
    set("routine_reminders", v);
    if (v === "off") return toast("Routine reminders are off: no sound and no message.");
    if (v === "on") chime(REMINDER_NOTES);
    // nothing to open: a click only closes the example
    toast("Example · Now: **Revise your notes** · Morning study, until 10:30", "neutral", {
      label: "Open",
      onClick: () => {},
      whole: true,
    });
  };
  /** The same for the smart nudges (components/app/Nudges.tsx). */
  const setNudges = (v: string) => {
    set("nudges", v);
    if (v === "off") return toast("Smart nudges are off.");
    if (v === "on") chime(NUDGE_NOTES);
    toast(
      "Example · You've been away for **45 min**, and 2 tasks and 5 questions are left today. Ready to pick it up again?",
      "neutral",
      { label: "Open", onClick: () => {}, whole: true },
    );
  };
  // on only if the browser allows them too: the setting alone shows nothing
  const [allowed, setAllowed] = useState(desktopAllowed);
  const desktop = s.desktop_notices === "on" && allowed;
  /** Turning it on asks the browser first, then shows one. */
  const setDesktop = async (on: boolean) => {
    if (!on) return set("desktop_notices", "off");
    const answer = await askDesktop();
    setAllowed(desktopAllowed());
    if (answer === "unsupported") return toast("This browser can't show notices outside the page.", "error");
    if (answer === "denied")
      return toast(
        "Your browser blocks notifications from Orbit. Allow them with the icon beside the address bar, then turn this on again.",
        "error",
      );
    await set("desktop_notices", "on");
    if (desktopNotice("Reminders will look like this while Orbit is in the background."))
      toast("On. An example should show on your computer now.", "success");
    else toast("This browser can't show notices outside the page.", "error");
  };
  const name = shown("name");
  const style = shown("routine_style");

  return (
    <div>
      <GroupTitle>You and your days</GroupTitle>
      <Row title="Your name" about="The dashboard greets you with it.">
        <div className="flex items-center gap-2">
          {draft.name !== undefined && (
            <SettingButton variant="primary" loading={many.pending} onClick={() => void save("name")}>
              Save
            </SettingButton>
          )}
          <SettingTextField
            aria-label="Your name"
            placeholder="Optional"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => pick("name", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save("name");
              if (e.key === "Escape" && draft.name !== undefined) {
                e.preventDefault(); // undo the typing, don't close the dialog
                discard("name");
              }
            }}
          />
        </div>
      </Row>
      <Row
        title="The day ends at"
        about={`Until then the day before is still **Today**: you can finish its tasks and keep your streak. Pick **Midnight** to end days on the dot. Changing it opens the current page again.`}
      >
        <SettingDropdown options={DAY_ENDS} value={s.day_ends_at} onChange={(v) => set("day_ends_at", v)} />
      </Row>
      <Row
        title="Today's plan locks at"
        about="After this hour today's tasks and linked questions can't be edited or unlinked, so the plan stays honest. You can still tick tasks and solve questions. Past days are always locked."
      >
        <SettingDropdown options={LOCKS} value={s.lock_hour} onChange={(v) => set("lock_hour", v)} />
      </Row>
      <Row
        title="Mistakes come back after"
        about="When you don't pick a date for a day's mistakes, they come back this many days after the day (or its last tick). Dates you picked stay as they are."
      >
        <SettingDropdown options={REVISIT} value={s.revisit_days} onChange={(v) => set("revisit_days", v)} />
      </Row>
      <Row
        title="Routine reminders"
        about="When the next item of today's routine starts, Orbit tells you on whatever page you are, and a click opens it. Orbit has to be open in a tab. Reminders wait while you take a mock test. Pick an option to try it."
      >
        <SettingDropdown options={REMINDERS} value={s.routine_reminders} onChange={setReminders} />
      </Row>
      <Row
        title="Smart nudges"
        about="Now and then Orbit speaks up by itself: when you have been away with work left, are behind on your routine, could lose your streak, or need a break. At most 6 a day, and never at night, in a mock test or while the Pomodoro runs. Pick an option to try it."
      >
        <SettingDropdown options={REMINDERS} value={s.nudges} onChange={setNudges} />
      </Row>
      <Row
        title="Notices outside Orbit"
        about="While Orbit is in a background tab, reminders and nudges show as notifications from your computer. Your browser has to allow them too."
      >
        <Switch label={desktop ? "On" : "Off"} checked={desktop} onChange={(on) => void setDesktop(on)} />
      </Row>

      <Divider />
      <GroupTitle>Study style</GroupTitle>
      <div className="grid gap-2 py-3">
        <Text as="span" variant="small">
          How **you** like to study: the sources you trust, your techniques, how long you focus. Every routine prompt
          carries it, and it wins over the prompt's own defaults.
        </Text>
        <SettingTextArea
          aria-label="How you like to study"
          rows={6}
          maxLength={ROUTINE_STYLE_MAX}
          value={style}
          onChange={(e) => pick("routine_style", e.target.value)}
          placeholder={STUDY_STYLE_EXAMPLE}
        />
        {/* always as tall as the buttons, so Save and Discard appearing never push the page down */}
        <div className="flex min-h-[33px] flex-wrap items-center justify-end gap-2">
          <Text variant="hint" className="mr-auto tabular-nums">{`${style.length} / ${ROUTINE_STYLE_MAX}`}</Text>
          {draft.routine_style !== undefined && (
            <>
              <SettingButton onClick={() => discard("routine_style")} disabled={many.pending}>
                Discard
              </SettingButton>
              <SettingButton variant="primary" loading={many.pending} onClick={() => void save("routine_style")}>
                Save
              </SettingButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
