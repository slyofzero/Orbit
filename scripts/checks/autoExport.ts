// check.ts section: the daily backup. Run: bun run check
import { autoExportStep, type AutoExport } from "@/lib/autoExportRules";
import { ok } from "@/scripts/checks/helpers";

console.log("daily backup (lib/autoExportRules.ts)");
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
  ok(
    step(on, "granted", "/exam") === "wait" && step(on, "prompt", "/onboarding") === "wait",
    "a mock test and the setup are left alone",
  );
}
