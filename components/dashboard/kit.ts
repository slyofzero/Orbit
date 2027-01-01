"use client";
// Shared bits of the dashboard's sections: the day-kind colours and labels.

import type { PillTone } from "@/components/ui";
import type { PlanDayKind } from "@/types/tables";

export const KIND_LABEL: Record<PlanDayKind, string> = {
  study: "study",
  light: "light",
  mock: "mock",
  crunch: "short day",
  buffer: "buffer",
  exam: "exam",
  taper: "taper",
};
export const KIND_PILL: Record<PlanDayKind, PillTone> = {
  study: "blue",
  light: "green",
  mock: "accent-solid",
  crunch: "amber",
  buffer: "neutral",
  exam: "red-solid",
  taper: "hi",
};
