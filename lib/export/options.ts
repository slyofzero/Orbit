// What the export zip holds (lib/export/zip.ts). AGENTS.md, study-context.json and progress.json are always in it;
// the rest the user turns on and off in Settings → Data → "In the export". Each choice is a setting
// (lib/settings.ts), so a backup carries it, and Export and the daily backup (lib/export/daily.ts) both follow it.

import type { Settings } from "@/lib/settings";

export interface ExportOptions {
  plan: boolean; // plan.json
  questions: boolean; // questions.json
  mistakes: boolean; // mistakes.json
  stats: boolean; // stats.json (lib/export/stats.ts)
  routinesFile: boolean; // routines.json (lib/export/routines.ts)
  routinesInProgress: boolean; // the day routines inside progress.json (off: `left_out: ["routines"]`, lib/backup.ts)
  prompts: boolean; // the prompts/ folder (lib/export/prompts.ts)
  courses: boolean; // courses.json and courses/files/ (lib/courses/backup.ts)
}

/** The setting behind each choice. */
export const EXPORT_SETTING = {
  plan: "export_plan",
  questions: "export_questions",
  mistakes: "export_mistakes",
  stats: "export_stats",
  routinesFile: "export_routines",
  routinesInProgress: "routines_in_progress",
  prompts: "export_prompts",
  courses: "export_courses",
} as const satisfies Record<keyof ExportOptions, keyof Settings>;

/** The settings → the choices. Anything but "off" is on. */
export function exportOptions(s: Pick<Settings, (typeof EXPORT_SETTING)[keyof ExportOptions]>): ExportOptions {
  const on = (k: keyof ExportOptions) => s[EXPORT_SETTING[k]] !== "off";
  return {
    plan: on("plan"),
    questions: on("questions"),
    mistakes: on("mistakes"),
    stats: on("stats"),
    routinesFile: on("routinesFile"),
    routinesInProgress: on("routinesInProgress"),
    prompts: on("prompts"),
    courses: on("courses"),
  };
}

/** The files that are always in the zip, in words for Settings. */
export const ALWAYS_IN_EXPORT = ["AGENTS.md", "study-context.json", "progress.json"] as const;

/** The choices as Settings shows them, in order. */
export const EXPORT_CHOICES: { key: keyof ExportOptions; title: string; about: string }[] = [
  {
    key: "plan",
    title: "Plan file",
    about: "**plan.json**: your plan as a plan file, to load again or share. It has no progress.",
  },
  {
    key: "questions",
    title: "Questions file",
    about: "**questions.json**: every question and mock test, to import again or share.",
  },
  {
    key: "mistakes",
    title: "Mistakes file",
    about: "**mistakes.json**: the Mistake log on its own, small enough to give an AI chat.",
  },
  {
    key: "stats",
    title: "Stats file",
    about:
      "**stats.json**: what the Stats page shows (accuracy, time and strength per subject and topic, the last 14 days).",
  },
  {
    key: "routinesFile",
    title: "Routines file",
    about: "**routines.json**: your day routines and the steps you ticked, easy to read. Nothing imports it.",
  },
  {
    key: "routinesInProgress",
    title: "Routines in progress.json",
    about:
      "Keep your day routines inside **progress.json**, the file Import takes. Off: importing it keeps the routines that browser already has.",
  },
  {
    key: "prompts",
    title: "AI prompts",
    about:
      "**prompts/**: every AI prompt Orbit gives (new plan, day changes, linking questions, today's routine, questions, mock tests), with the files they need, listed in **AGENTS.md**. An AI agent working in the backup folder can use them without you copying prompts out of Orbit.",
  },
  {
    key: "courses",
    title: "Courses",
    about:
      "**courses.json** and **courses/files/**: your courses with your answers, notes, drafts and PDFs. Off: the zip is smaller, but the courses can't be restored from it.",
  },
];
