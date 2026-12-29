"use client";
// Settings → Study: your name, when the plan's day ends, when today's plan locks, when mistakes come back, routine
// reminders, smart nudges, notices outside Orbit, and your study style (the same setting as the Routine's Study style
// button, components/routine/RoutineStyle). Dropdowns, switches and choices save the moment they change; the two text
// boxes wait for their own Save (the name also on Enter).

import { useState } from "react";
import { IconBell, IconClock, IconEye, IconLock, IconPencil, IconRefresh, IconFourStar } from "@/components/icons";
import { Switch, Text, useToast } from "@/components/ui";
import {
  SettingButton,
  SettingDropdown,
  SettingTextArea,
  SettingTextField,
} from "@/components/settings/SettingControls";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { NUDGE_NOTES, REMINDER_NOTES, chime } from "@/components/utils/chime";
import { askDesktop, desktopAllowed, desktopNotice } from "@/components/utils/desktopNotice";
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
    if (v.trim() === s[k]) delete next[k];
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
    if (!r) return;
    if (!r.ok) return toast(r.error, "error");
    discard(k);
    const v = value.trim();
    if (k === "name") toast(v ? `Hello, **${v}**! The greeting uses your name now.` : "Name removed.", "success");
    else toast(v ? "Saved. Every routine prompt now carries your study style." : "Study style cleared.", "success");
  };
  const playReminderExample = (v: string) => {
    if (v === "off") return toast("Routine reminders are off: no sound and no message.");
    if (v === "on") chime(REMINDER_NOTES);
    toast("Example · Now: **Revise your notes** · Morning study, until 10:30", "neutral", {
      label: "Open",
      onClick: () => {},
      whole: true,
    });
  };
  const playNudgeExample = (v: string) => {
    if (v === "off") return toast("Smart nudges are off.");
    if (v === "on") chime(NUDGE_NOTES);
    toast(
      "Example · You've been away for **45 min**, and 2 tasks and 5 questions are left today. Ready to pick it up again?",
      "neutral",
      { label: "Open", onClick: () => {}, whole: true },
    );
  };
  const setReminders = (v: string) => {
    set("routine_reminders", v);
    playReminderExample(v);
  };
  const setNudges = (v: string) => {
    set("nudges", v);
    playNudgeExample(v);
  };
  const [allowed, setAllowed] = useState(desktopAllowed);
  const desktop = s.desktop_notices === "on" && allowed;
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
    <div className="grid gap-2.5">
      <Row icon={<IconPencil />} tone="leaf" title="Your name" about="Used on Today when you finish everything.">
        <div className="flex flex-wrap items-center gap-2">
          <SettingTextField
            aria-label="Your name"
            placeholder="Optional"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => pick("name", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save("name");
              if (e.key === "Escape" && draft.name !== undefined) {
                e.preventDefault();
                discard("name");
              }
            }}
          />
          <SettingButton
            variant={draft.name !== undefined ? "primary" : "strong"}
            disabled={draft.name === undefined}
            loading={many.pending}
            onClick={() => void save("name")}
          >
            Save
          </SettingButton>
        </div>
      </Row>

      <Row
        icon={<IconClock />}
        tone="leaf"
        title="The day ends at"
        about="Until then, the day before is still **Today**, so a late night keeps your streak."
      >
        <SettingDropdown options={DAY_ENDS} value={s.day_ends_at} onChange={(v) => set("day_ends_at", v)} />
      </Row>

      <Row
        icon={<IconLock />}
        tone="leaf"
        title="Today locks at"
        about="After this hour today's tasks can't be edited, so the plan stays honest. You can still tick them."
      >
        <SettingDropdown options={LOCKS} value={s.lock_hour} onChange={(v) => set("lock_hour", v)} />
      </Row>

      <Row
        icon={<IconRefresh />}
        tone="leaf"
        title="Mistakes come back after"
        about="When you don't pick a date yourself."
      >
        <SettingDropdown options={REVISIT} value={s.revisit_days} onChange={(v) => set("revisit_days", v)} />
      </Row>

      <Row
        icon={<IconBell />}
        tone="leaf"
        title="Routine reminders"
        about="A chime and a message when the next step starts."
      >
        <div className="flex flex-wrap items-center gap-2">
          <SettingDropdown options={REMINDERS} value={s.routine_reminders} onChange={setReminders} />
          <SettingButton variant="subtle" onClick={() => playReminderExample(s.routine_reminders)}>
            Example
          </SettingButton>
        </div>
      </Row>

      <Row
        icon={<IconBell />}
        tone="leaf"
        title="Nudges"
        about="Now and then Orbit speaks up: work left, a streak at risk, time for a break. At most 6 a day."
      >
        <div className="flex flex-wrap items-center gap-2">
          <SettingDropdown options={REMINDERS} value={s.nudges} onChange={setNudges} />
          <SettingButton variant="subtle" onClick={() => playNudgeExample(s.nudges)}>
            Example
          </SettingButton>
        </div>
      </Row>

      <Row
        icon={<IconEye />}
        tone="leaf"
        title="Notices outside Orbit"
        about="Show reminders and nudges from your computer while Orbit is in a background tab."
      >
        <Switch label={desktop ? "On" : "Off"} checked={desktop} onChange={(on) => void setDesktop(on)} />
      </Row>

      <GroupTitle>Study style</GroupTitle>
      <div className="grid gap-2.5 rounded-[13px] bg-sheet-2 p-4">
        <div className="flex items-start gap-3">
          <span
            className="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-[#3a6b52] p-2.5 text-[#fff8ea] [&_svg]:size-[22px]"
            aria-hidden="true"
          >
            <IconFourStar />
          </span>
          <Text as="span" variant="small" className="leading-snug text-gray">
            How **you** like to study: the sources you trust, your techniques, how long you focus. Every routine prompt
            carries it.
          </Text>
        </div>
        <SettingTextArea
          aria-label="How you like to study"
          rows={5}
          maxLength={ROUTINE_STYLE_MAX}
          value={style}
          onChange={(e) => pick("routine_style", e.target.value)}
          placeholder={STUDY_STYLE_EXAMPLE}
        />
        <div className="flex min-h-[36px] flex-wrap items-center justify-end gap-2">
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
