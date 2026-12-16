// check.ts section: the daily backup. Run: bun run check
import { autoExportStep, type AutoExport } from "@/lib/export/dailyRules";
import { planToday } from "@/lib/dates";
import { ok } from "@/scripts/checks/helpers";

console.log("daily backup (lib/export/dailyRules.ts)");
{
  const today = "2026-12-08";
  const on: AutoExport = { to: "downloads", lastDay: "2026-12-07", lastAt: 1, notNow: null };
  const step = (config: AutoExport | null, permission: PermissionState = "granted", path = "/dashboard") =>
    autoExportStep({ config, today, path, permission });
  ok(step(null) === "wait", "off: nothing is saved");
  ok(step(on) === "save", "first visit of the day: saves");
  ok(step({ ...on, lastDay: null }) === "save", "never saved yet: saves");
  ok(step({ ...on, lastDay: today }) === "wait", "already saved today: waits");
  ok(step(on, "prompt") === "ask" && step(on, "denied") === "ask", "no access to the folder: asks");
  ok(step({ ...on, notNow: today }, "prompt") === "wait", "said Not today: not asked again that day");
  ok(step({ ...on, notNow: "2026-12-07" }, "prompt") === "ask", "…but asked again the next day");
  ok(step({ ...on, notNow: today }) === "save", "access came back after Not today: saves");
  ok(step({ ...on, lastDay: "2026-12-09" }) === "wait", "an older backup noted a later (calendar) date: waits");
  ok(
    step(on, "granted", "/exam") === "wait" && step(on, "prompt", "/onboarding") === "wait",
    "a mock test and the setup are left alone",
  );
}
{
  // `today` is the plan's today, so the backup waits for the day-end hour (3 AM IST by default)
  const on: AutoExport = { to: "downloads", lastDay: "2026-12-07", lastAt: 1, notNow: null };
  const at = (iso: string, ends = 3) =>
    autoExportStep({ config: on, today: planToday(Date.parse(iso), ends), path: "/dashboard", permission: "granted" });
  ok(at("2026-12-08T01:30:00+05:30") === "wait", "1:30 AM: the 7th hasn't ended yet, no backup");
  ok(at("2026-12-08T03:00:00+05:30") === "save", "3 AM: the 7th has ended, saves");
  ok(at("2026-12-08T00:10:00+05:30", 0) === "save", "day ends at midnight: saves just after");
  ok(at("2026-12-08T04:30:00+05:30", 5) === "wait", "day ends at 5 AM: still waits at 4:30");
}
