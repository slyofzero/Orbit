// Logic test suite. Must print "ALL OK". Run: bun run check
// Uses bun's built-in SQLite to verify the schemas (db/platform/, db/schema.sql); the app itself uses the WASM build in a worker.
// One file per area in scripts/checks/ (each prints its own section when imported, in this order);
// shared helpers (ok, freshDb, seed…) are in scripts/checks/helpers.ts. Add a new area: a file there + a line here.
import "@/scripts/checks/watch"; // first: it watches the queries the others run
import { results } from "@/scripts/checks/helpers";
import "@/scripts/checks/schema";
import "@/scripts/checks/db";
import "@/scripts/checks/platform";
import "@/scripts/checks/upgrade";
import "@/scripts/checks/markdown";
import "@/scripts/checks/calculator";
import "@/scripts/checks/editing";
import "@/scripts/checks/dates";
import "@/scripts/checks/dayClock";
import "@/scripts/checks/settings";
import "@/scripts/checks/images";
import "@/scripts/checks/planFile";
import "@/scripts/checks/questionFile";
import "@/scripts/checks/backup";
import "@/scripts/checks/restorePoints";
import "@/scripts/checks/autoExport";
import "@/scripts/checks/keepStorage";
import "@/scripts/checks/export";
import "@/scripts/checks/importFix";
import "@/scripts/checks/runway";
import "@/scripts/checks/quotes";
import "@/scripts/checks/grading";
import "@/scripts/checks/dashboard";
import "@/scripts/checks/planner";
import "@/scripts/checks/dayTicks";
import "@/scripts/checks/mistakes";
import "@/scripts/checks/catchUp";
import "@/scripts/checks/studyContext";
import "@/scripts/checks/practice";
import "@/scripts/checks/session";
import "@/scripts/checks/exam";
import "@/scripts/checks/manage";
import "@/scripts/checks/mockEdit";
import "@/scripts/checks/questionEdit";
import "@/scripts/checks/suspend";
import "@/scripts/checks/bookmarks";
import "@/scripts/checks/routine";
import "@/scripts/checks/routineEdit";
import "@/scripts/checks/video";
import "@/scripts/checks/hotkeys";
import "@/scripts/checks/pomodoro";
import "@/scripts/checks/stats";
import "@/scripts/checks/milestones";
import "@/scripts/checks/companion";
import "@/scripts/checks/logoCycle";
import "@/scripts/checks/cosmos";
import "@/scripts/checks/cosmicSchedule";
import "@/scripts/checks/constellations";
import "@/scripts/checks/transit";
import "@/scripts/checks/pageTitle";
import "@/scripts/checks/hub";
import "@/scripts/checks/courses";
import "@/scripts/checks/online";
import "@/scripts/checks/pdf";
import "@/scripts/checks/flows/single";
import "@/scripts/checks/flows/courses";
import "@/scripts/checks/flows/combined";
import "@/scripts/checks/flows/numbers";
import "@/scripts/checks/flows/carry";
import "@/scripts/checks/flows/random";

await import("@/scripts/checks/coverage"); // last: only once every file above is done, the ones that wait included

if (results.failed) {
  console.log(`\n${results.failed} FAILED`);
  process.exit(1);
}
console.log("\nALL OK");
