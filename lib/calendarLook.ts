// Pure display helpers for components/ui/Calendar.tsx.
// Turns a date and its CalendarDay metadata into the visual state, bar tone, shape cues and screen-reader label.

import type { IsoDate } from "@/lib/dates";

export type CalendarTone = "blue" | "green" | "amber" | "accent" | "red" | "hi" | "neutral";

/** What one date shows. `tag` = a short label (e.g. a milestone name or "1 left").
 *  `label` is shown quietly beneath the line on wide screens and read out by screen readers. */
export type CalendarDay = { tone?: CalendarTone; done?: boolean; tag?: string; label?: string };

export type CalendarDayKind = "outside" | "done" | "left" | "today" | "milestone" | "plain";

export type CalendarDayBox = "plain" | "accent" | "exam";

export type CalendarDayLook = {
  kind: CalendarDayKind;
  lineTone: CalendarTone | "none";
  showCheck: boolean;
  showLeftText: boolean;
  showTag: boolean;
  boxStyle: CalendarDayBox;
  ariaLabel: string;
};

/** Resolve how one calendar cell looks and reads for assistive technology. */
export function resolveCalendarDay({
  formattedDate,
  inMonth,
  isToday,
  day,
}: {
  date: IsoDate;
  formattedDate: string;
  inMonth: boolean;
  isToday: boolean;
  day?: CalendarDay;
}): CalendarDayLook {
  const parts = [formattedDate];
  if (isToday) parts.push("today");
  if (day?.label) parts.push(day.label);
  if (day?.done) parts.push("done");
  const isWorkLeft = Boolean(inMonth && !day?.done && day?.tone === "red" && !day?.tag);
  if (isWorkLeft) parts.push("work left");
  if (day?.tag) parts.push(day.tag);

  const ariaLabel = parts.join(", ");

  if (!inMonth) {
    return {
      kind: "outside",
      lineTone: "none",
      showCheck: false,
      showLeftText: false,
      showTag: false,
      boxStyle: "plain",
      ariaLabel,
    };
  }

  const isExamMilestone = Boolean(day?.tag && day?.tone === "red");
  const boxStyle: CalendarDayBox = isToday ? "accent" : isExamMilestone ? "exam" : "plain";

  if (day?.done) {
    return {
      kind: "done",
      lineTone: "green",
      showCheck: true,
      showLeftText: false,
      showTag: Boolean(day.tag),
      boxStyle,
      ariaLabel,
    };
  }

  if (day?.tag) {
    return {
      kind: isExamMilestone ? "milestone" : "left",
      lineTone: day.tone ?? "red",
      showCheck: false,
      showLeftText: false,
      showTag: true,
      boxStyle,
      ariaLabel,
    };
  }

  if (day?.tone === "red") {
    return {
      kind: "left",
      lineTone: "red",
      showCheck: false,
      showLeftText: true,
      showTag: false,
      boxStyle,
      ariaLabel,
    };
  }

  if (isToday) {
    return {
      kind: "today",
      lineTone: day?.tone ?? "accent",
      showCheck: false,
      showLeftText: false,
      showTag: false,
      boxStyle,
      ariaLabel,
    };
  }

  return {
    kind: "plain",
    lineTone: day?.tone ?? "neutral",
    showCheck: false,
    showLeftText: false,
    showTag: false,
    boxStyle,
    ariaLabel,
  };
}
