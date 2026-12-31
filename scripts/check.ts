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
import "@/scripts/checks/calcKeys";
import "@/scripts/checks/editing";
import "@/scripts/checks/dates";
import "@/scripts/checks/dayClock";
import "@/scripts/checks/settings";
import "@/scripts/checks/images";
import "@/scripts/checks/planFile";
import "@/scripts/checks/questionFile";
import "@/scripts/checks/backup";
import "@/scripts/checks/musicBackup";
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
import "@/scripts/checks/strictDay";
import "@/scripts/checks/reviewedQuestions";
import "@/scripts/checks/missed";
import "@/scripts/checks/sounds";
import "@/scripts/checks/quiet";
import "@/scripts/checks/players";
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
import "@/scripts/checks/nudges";
import "@/scripts/checks/video";
import "@/scripts/checks/hotkeys";
import "@/scripts/checks/pomodoro";
import "@/scripts/checks/focusTime";
import "@/scripts/checks/stats";
import "@/scripts/checks/milestones";
import "@/scripts/checks/logoCycle";
import "@/scripts/checks/pageTitle";
import "@/scripts/checks/rooftop";
import "@/scripts/checks/rooftopPlaces";
import "@/scripts/checks/kolam";
import "@/scripts/checks/books";
import "@/scripts/checks/todayScene";
import "@/scripts/checks/calendarLook";
import "@/scripts/checks/questionHouse";
import "@/scripts/checks/routineHills";
import "@/scripts/checks/hub";
import "@/scripts/checks/flows/single";
import "@/scripts/checks/flows/combined";
import "@/scripts/checks/flows/numbers";
import "@/scripts/checks/flows/carry";
import "@/scripts/checks/flows/random";
import "@/scripts/checks/coverage"; // last

if (results.failed) {
  console.log(`\n${results.failed} FAILED`);
  process.exit(1);
}
console.log("\nALL OK");
