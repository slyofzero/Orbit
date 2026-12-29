// Colours and styles for the mock exam screen (always light, white, Arial, blue, no rooftop).
// Fixed hex colours live here in one place so every exam part stays consistent.

import type { CSSProperties } from "react";
import type { ExamStatus } from "@/lib/exam";

export const EXAM_HEX = {
  bg: "#ffffff",
  panel: "#f5f7fa",
  strip: "#f2f5f9",
  border: "#c8d1dc",
  rule: "#dde3ea",
  ink: "#1a1a1a",
  muted: "#59636e",
  navy: "#22364d",
  navyHover: "#1a2a3d",
  navyBtnHover: "#2e4866",
  navyBtnBorder: "#5c738d",
  blue: "#1d66b5",
  blueHover: "#165496",
  blueSoft: "#e6f0fb",
  green: "#1e8449",
  greenDot: "#27ae60",
  greenSoft: "#e6f4ec",
  red: "#c0392b",
  redSoft: "#fceae8",
  purple: "#6c3483",
  purpleSoft: "#f2e8f6",
  timerLow: "#ffd066",
  timerCrit: "#ff8a80",
  white: "#ffffff",
  inputBg: "#eef2f6",
} as const;

/** CSS token overrides applied to the exam root so shared inputs/dialogs always render in light exam colours. */
export const EXAM_VARS: CSSProperties = {
  colorScheme: "light",
  color: EXAM_HEX.ink,
  fontFamily: "Arial, Helvetica, sans-serif",
  "--pad": EXAM_HEX.bg,
  "--sheet": EXAM_HEX.bg,
  "--sheet-2": EXAM_HEX.strip,
  "--ink": EXAM_HEX.ink,
  "--ink-2": "#334155",
  "--gray": EXAM_HEX.muted,
  "--line": EXAM_HEX.border,
  "--line-2": EXAM_HEX.rule,
  "--accent": EXAM_HEX.blue,
  "--accent-soft": EXAM_HEX.blueSoft,
  "--on-accent": EXAM_HEX.white,
  "--accent-dark": EXAM_HEX.blueHover,
  "--lip": EXAM_HEX.border,
  "--green": EXAM_HEX.green,
  "--green-soft": EXAM_HEX.greenSoft,
  "--red": EXAM_HEX.red,
  "--red-soft": EXAM_HEX.redSoft,
  "--violet": EXAM_HEX.purple,
  "--violet-soft": EXAM_HEX.purpleSoft,
  "--blue": EXAM_HEX.blue,
  "--blue-soft": EXAM_HEX.blueSoft,
  "--amber": "#8a5414",
  "--amber-soft": "#fce2b4",
  "--wood-dark": EXAM_HEX.border,
} as CSSProperties;

export const EXAM_STATUS_LABEL: Record<ExamStatus, string> = {
  not_visited: "Not visited",
  not_answered: "Not answered",
  answered: "Answered",
  marked: "Marked for review",
  answered_marked: "Answered and marked",
};

/** Exact shape and colour class for each of the five real-exam palette states. */
export const EXAM_BADGE_CLASS: Record<ExamStatus, string> = {
  not_visited: "rounded-[3px] border border-[#b7c0cc] bg-[#ffffff] text-[#1a1a1a]",
  not_answered: "rounded-t-[4px] rounded-b-[14px] border border-[#a93226] bg-[#c0392b] text-[#ffffff]",
  answered: "rounded-t-[14px] rounded-b-[4px] border border-[#196f3d] bg-[#1e8449] text-[#ffffff]",
  marked: "rounded-full border border-[#5b2c6f] bg-[#6c3483] text-[#ffffff]",
  answered_marked: "rounded-full border border-[#5b2c6f] bg-[#6c3483] text-[#ffffff]",
};

/** Outline button style matching the real computer-based test footer. */
export const EXAM_BTN_OUTLINE =
  "min-h-[40px]! rounded-[4px]! border border-[#b7c0cc]! bg-[#ffffff]! px-3.5! text-sm! font-medium! text-[#1a1a1a]! hover:bg-[#f2f5f9]! focus-visible:bg-[#f2f5f9]! disabled:opacity-45 disabled:hover:bg-[#ffffff]!";

/** Primary blue button style ("Save and next"). */
export const EXAM_BTN_PRIMARY =
  "min-h-[40px]! rounded-[4px]! border border-[#165496]! bg-[#1d66b5]! px-4! text-sm! font-semibold! text-[#ffffff]! hover:bg-[#165496]! focus-visible:bg-[#165496]! disabled:opacity-45";

/** Top bar button style on dark navy. */
export const EXAM_BTN_TOP =
  "min-h-[38px]! rounded-[4px]! border border-[#5c738d]! bg-transparent! px-3! max-[420px]:px-1.5! text-sm! font-normal! text-[#ffffff]! hover:bg-[#2e4866]! focus-visible:bg-[#2e4866]! aria-[pressed=true]:bg-[#2e4866]! aria-[pressed=true]:border-[#ffffff]!";

/** Full-width navy Submit button in the palette. */
export const EXAM_BTN_SUBMIT =
  "min-h-[42px]! w-full rounded-[4px]! border border-[#1a2a3d]! bg-[#22364d]! px-4! text-sm! font-semibold! text-[#ffffff]! hover:bg-[#1a2a3d]! focus-visible:bg-[#1a2a3d]!";
