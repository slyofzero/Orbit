// Group 4: moving to a new session. Every setting, and everything else the user has, must be in progress.json and come
// back from it: another browser that imports the file shows the same Orbit and goes on from there. It also keeps the
// list of what is NOT in progress.json because it belongs to one browser, so nothing new can be left out unnoticed.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { exportOptions } from "@/lib/export/options";
import { SETTING_DEFAULTS, type SettingKey } from "@/lib/settings";
import { ok } from "@/scripts/checks/helpers";
import {
  CHOSEN,
  clockNow,
  day,
  form,
  newSession,
  Orbit,
  sound,
  TODAY,
  wait,
  withClock,
  world,
  World,
} from "@/scripts/checks/flows/world";

const KEYS = Object.keys(SETTING_DEFAULTS) as SettingKey[];
const settings = (o: Orbit) => o.do("settings.all");
const chosen = CHOSEN as Record<SettingKey, string>;
const allChosen = (o: Orbit) => KEYS.filter((k) => settings(o)[k] !== chosen[k]);
const asWorld = (o: Orbit): World =>
  Object.setPrototypeOf(Object.assign(new World(), { db: o.db, sql: o.sql }), World.prototype) as World;

withClock(() => {
  console.log("flows 4: every setting goes with progress.json");
  ok(
    KEYS.every((k) => k in CHOSEN && chosen[k] !== SETTING_DEFAULTS[k]) && Object.keys(CHOSEN).length === KEYS.length,
    `all ${KEYS.length} settings are tested here, each with a value that isn't the default (a new setting must be added to CHOSEN in flows/world.ts)`,
  );
  const o = world();
  for (const k of KEYS) {
    const alone = new Orbit();
    const saved = alone.do("settings.set", { key: k, value: chosen[k] });
    const file = alone.progress();
    const there = newSession(file);
    ok(
      saved.ok &&
        file.includes(`"key":"${k}"`) &&
        settings(there)[k] === chosen[k] &&
        KEYS.every((x) => x === k || settings(there)[x] === SETTING_DEFAULTS[x]),
      `${k}: saved, in progress.json, and back in a new session`,
    );
  }
  ok(o.do("settings.setMany", { values: CHOSEN }).ok && !allChosen(o).length, "all of them at once");
  const file = o.progress();
  const next = newSession(file);
  ok(!allChosen(next).length, "all of them in a new session");
  const other = world();
  other.do("settings.setMany", { values: { name: "Someone else", cosmic: "off", lock_hour: "24" } });
  other.do("backup.import", { text: file });
  ok(!allChosen(other).length, "over an Orbit with other settings: the file's win");
  const plain = newSession(new Orbit().progress());
  ok(
    KEYS.every((k) => settings(plain)[k] === SETTING_DEFAULTS[k]),
    "an Orbit nobody changed: the defaults",
  );
  other.do("backup.import", { text: world().progress() });
  ok(
    settings(other).name === "" && settings(other).cosmic === SETTING_DEFAULTS.cosmic,
    "a file where a setting was never changed puts it back to the default",
  );
  ok(!allChosen(newSession(newSession(next.progress()).progress())).length, "from session to session to session");

  console.log("flows 4: the settings still do their job there");
  {
    const w = asWorld(next);
    const late = { today: TODAY, hour: 19 };
    ok(w.do("plan.unlinkDay", { ...late, dayId: w.dayId(0) }).ok, "today still locks at 8 PM, not at 9 AM");
    ok(!w.do("plan.unlinkDay", { today: TODAY, hour: 20, dayId: w.dayId(0) }).ok, "…and at 8 PM it does lock");
    w.answer("c2", "incorrect", 1, { day: day(1) });
    ok(
      w.do("mistakes.due", { today: day(6) }) === 0 && w.do("mistakes.due", { today: day(7) }) === 1,
      "mistakes still come back after 6 days",
    );
    ok(
      w.do("routine.promptData", { date: TODAY }).style === CHOSEN.routine_style,
      "the study style is in the routine prompt",
    );
    ok(
      JSON.stringify(exportOptions(settings(next))) === JSON.stringify(exportOptions(settings(o))) &&
        !exportOptions(settings(next)).plan,
      "the export holds what was chosen",
    );
  }
  {
    const bad = JSON.parse(world().progress()) as { tables: Record<string, object[]> };
    bad.tables.settings = [
      { key: "lock_hour", value: "99", updated_at: 1 },
      { key: "from_the_future", value: "x", updated_at: 1 },
      { key: "name", value: "Asha", updated_at: 1 },
    ];
    const s = settings(newSession(JSON.stringify(bad)));
    ok(
      s.lock_hour === SETTING_DEFAULTS.lock_hour && s.name === "Asha" && !("from_the_future" in s),
      "a wrong or unknown setting in the file is ignored, the good ones arrive",
    );
  }

  console.log("flows 4: everything else goes with progress.json too");
  {
    const a = lived();
    const text = a.progress();
    const b = asWorld(newSession(text));
    sound(b, "in the new session");
    ok(b.progress() === text, "exporting there again gives the very same file");
    const at = Date.now();
    const here = screens(a);
    wait(at - Date.now()); // the same moment in both: strength fades with time
    const there = screens(b);
    for (const name of Object.keys(here)) ok(here[name] === there[name], `${name}: the same in both`);

    const go = (w: World) => {
      wait(120_000);
      w.do("plan.tickTask", { taskId: w.tasks(1)[0].id, done: true });
      w.answer("c3", "correct", 700, { day: day(1) });
      w.do("manage.restoreQuestion", { id: w.id("b2") });
      w.do("mistakes.revisit", { dayId: w.dayId(0), on: day(4) });
      w.do("manage.saveQuestion", {
        id: w.id("a4"),
        form: form(w, { text: "Question a4", options: ["p", "q"], tags: "later" }),
        target: null,
      });
      w.do("routine.tick", { date: TODAY, step: "review:0", done: true });
      w.do("mock.submit", { attemptId: w.do("mock.start", { mockId: w.mock() }), times: {} });
    };
    const time = Date.now();
    go(a);
    wait(time - Date.now()); // the same moments in both
    go(b);
    sound(b, "after going on there");
    const at2 = Date.now();
    const on = screens(a);
    wait(at2 - Date.now());
    const there2 = screens(b);
    const differ = Object.keys(on).filter((n) => on[n] !== there2[n]);
    ok(
      !differ.length,
      `going on in the new session gives the same as going on in the old one${differ.length ? ` [${differ.join(", ")}]` : ""}`,
    );
  }
  {
    const a = lived();
    a.do("settings.set", { key: "routines_in_progress", value: "off" });
    const text = a.progress();
    const b = world();
    b.do("routine.tick", { date: TODAY, step: "learn:0", done: true });
    b.do("backup.import", { text });
    ok(
      !text.includes('"day_routines":') && b.do("routine.get", { date: TODAY })!.done.join() === "learn:0",
      "Routines in progress.json turned off: the file has none, and the other session keeps its own",
    );
    ok(
      newSession(text).do("routine.get", { date: TODAY }) === null,
      "…so a new session has none (that is what the setting says)",
    );
  }

  console.log("flows 4: what stays in one browser");
  {
    const LOCAL: Record<string, string> = {
      "orbit.theme": "the theme, read before the page shows; a copy is the setting `theme`",
      "orbit.planner.clockMode": "Planner: the day clock or the Pomodoro",
      "orbit.pomodoro": "a Pomodoro that is running",
      "orbit.nudges": "the smart nudges already said, so several tabs say each once",
      "orbit.missed": "what was said while no tab was in view, shown on coming back to this browser",
      "orbit.activity": "when Orbit was last used in this browser, for the smart nudges",
      "orbit.routine.reminded": "the routine slot last announced, so several tabs announce it once",
      "orbit.routine.waiting": "since when the routine's current step waits for its first reminder, in this browser",
      "orbit.routine.remindLog": "which routine reminders already fired in this browser",
      "orbit.routine.current": "the routine quest/step currently focused in this browser",
      "orbit.audio.last": "last played audio track and position for Ctrl+. resume in this browser",
      "orbit-local-music": "IndexedDB name for offline uploaded audio blobs kept on this device",
      "orbit:missing-music":
        "temporary sessionStorage handoff for the missing-playlists modal across the backup restore redirect",
      "orbit.storage.askedAt": "when Orbit last asked this browser to keep its data",
      "orbit-auto-export": "the daily backup's folder on this computer",
      "orbit-ambient-levels": "per-sound volumes for the corner Sounds panel on this device",
      "orbit.focus.task": "the task last picked for the Focus timer in this browser",
      "orbit.review.marked": "same-day wrong/skipped questions marked as reviewed in this browser",
    };
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) =>
        statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : [],
      );
    const root = join(import.meta.dir, "..", "..", "..");
    const found = new Set<string>();
    const unclear: string[] = [];
    for (const f of ["app", "components", "lib"].flatMap((d) => files(join(root, d)))) {
      const code = readFileSync(f, "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "");
      const name = (v: string) => {
        const text =
          /^["'`]([^"'`]+)["'`]$/.exec(v)?.[1] ?? new RegExp(`\\b${v}\\s*=\\s*["']([^"']+)["']`).exec(code)?.[1];
        if (text) found.add(text);
        else unclear.push(`${v} in ${f.slice(root.length + 1)}`);
      };
      for (const m of code.matchAll(/(?:local|session)Storage\s*\.\s*(?:setItem|getItem)\(\s*([^,)]+)/g))
        if (!m[1].startsWith('"${')) name(m[1].trim());
      for (const m of code.matchAll(/indexedDB\.open\(\s*([^,)]+)/g)) name(m[1].trim());
    }
    const extra = [...found].filter((k) => !(k in LOCAL));
    ok(
      !extra.length && !unclear.length,
      `nothing else is kept outside the database${extra.length + unclear.length ? ` [${[...extra, ...unclear].join(", ")}]: make it a setting (lib/settings.ts), or say here why it belongs to one browser` : ""}`,
    );
    ok(
      Object.keys(LOCAL).every((k) => found.has(k)),
      "…and each of those is still in use",
    );
  }
});

/** An Orbit somebody has used for a while: a bit of everything the app can save. */
function lived(): World {
  const o = world();
  o.do("settings.setMany", { values: { ...CHOSEN, routines_in_progress: "on", lock_hour: "9" } });
  o.do("plan.tickDay", { dayId: o.dayId(-2), done: true });
  o.do("plan.tickTask", { taskId: o.tasks(0)[2].id, done: true });
  o.answer("a1", "correct", 5000, { day: day(-2) });
  o.answer("a3", "incorrect", 9000, { day: TODAY });
  o.answer("b2", "correct", 100, { day: TODAY });
  o.answer("b3", "skipped", 300, { day: TODAY });
  o.answer("c1", "correct", 60_000);
  o.do("question.daySubmit", { date: TODAY }); // the day's practice page stays submitted there
  o.do("bookmark.save", { id: o.id("a1"), note: "Look again: $x^2$ ✨" });
  o.do("manage.rateTopic", { id: o.topic("Vectors"), rating: "shaky" });
  o.do("manage.suspendQuestion", { id: o.id("b2"), reason: "unclear" });
  o.do("manage.removeQuestion", { id: o.id("c1") });
  o.do("mistakes.revisit", { dayId: o.dayId(0), on: day(2) });
  o.do("routine.tick", { date: TODAY, step: "learn:1", done: true });
  o.do("milestone.add", { form: { name: "Mine", date: day(8), note: "Added by hand" } });
  o.do("plan.applyPatch", {
    ...clockNow,
    text: JSON.stringify({
      days: [
        {
          date: day(6),
          title: "Catch up",
          kind: "buffer",
          tasks: ["Tidy"],
          pending: [o.id("a2")],
          mistakes: [o.id("a3")],
        },
      ],
    }),
  });
  const pic = `h${"b2".repeat(16)}`;
  o.do("image.add", { hash: pic, bytes: new Uint8Array([0, 200, 255, 7]), mime: "image/png", width: 3, height: 2 });
  o.do("manage.saveQuestion", {
    id: null,
    form: form(o, { text: `With a picture ![p](img:${pic})`, tags: "Mine, basics" }),
    target: null,
  });
  const id = o.do("mock.start", { mockId: o.mock() });
  o.do("mock.save", {
    attemptId: id,
    current: 2,
    items: [
      { questionId: o.id("m1"), response: { choice: [1], typed: null }, visited: true, marked: true, timeMs: 4000 },
    ],
  });
  o.do("mock.submit", { attemptId: id, times: {} });
  return o;
}

/** What each screen shows, as text. Ids that mean something only inside one browser (tasks, answers, milestones…) are blanked. */
function screens(o: World): Record<string, string> {
  const q = o.id("a3");
  const attempt = o.do("dashboard.mocks")[0].id;
  const topics = o.do("practice.topics", clockNow);
  const facets = topics.facets.map((f) => `${f.topic_id} ${f.difficulty} ${f.tags.length} ${f.n}`).sort(); // listed by tag id
  const all: Record<string, unknown> = {
    "the dashboard": [
      o.do("dashboard.hero", clockNow),
      o.do("dashboard.calendar"),
      o.agenda(0),
      o.do("dashboard.week", clockNow),
      o.do("dashboard.mocks"),
      o.do("dashboard.weakest"),
      o.do("dashboard.standing", clockNow),
      o.do("dashboard.milestones"),
    ],
    "the planner": [
      o.do("planner.days"),
      o.do("planner.pending", clockNow),
      o.do("planner.tasks", { search: "", when: "all", kind: null, today: TODAY, page: 0, days: 50 }),
    ],
    "every day in Edit plan": o.do("plan.editDays")!.days.map((d) => o.do("plan.editDay", { dayId: d.id })),
    "the day's practice page": [-2, -1, 0, 1].map((n) => o.do("question.day", { date: day(n), today: TODAY })),
    "the routine": [o.do("routine.get", { date: TODAY }), o.do("routine.dates", { from: day(-30), to: day(30) })],
    "the Mistake log": [
      o.do("mistakes.log"),
      o.do("mistakes.due", { today: day(9) }),
      o.do("mistakes.day", { date: day(6) }),
    ],
    "catching up": o.do("catchUp.day", { date: day(6) }),
    Practice: [o.do("practice.counts"), { ...topics, facets }, o.do("practice.programming"), o.do("practice.mocks")],
    "the bookmarks": o.do("bookmark.list"),
    Stats: [o.do("stats.summary", clockNow), o.do("stats.questions", {}), o.do("stats.history", { questionId: q })],
    "Manage pack": [
      o.do("manage.overview"),
      o.do("manage.mocks"),
      o.do("manage.packs"),
      o.do("manage.mock", { id: o.mock() }),
      o.do("manage.question", { id: o.id("a1") }),
    ],
    "a finished mock test": [
      o.do("mock.attempt", { attemptId: attempt }),
      o.do("mock.attemptNames", { attemptId: attempt }),
      o.do("mock.audit", { mockId: o.mock() }),
    ],
    "the pictures": [
      o.do("image.usage", { limit: 50 }),
      [...o.do("image.get", { hash: `h${"b2".repeat(16)}` })!.bytes],
    ],
    "the plan file": o.do("plan.export"),
    "the question file": o.do("manage.export", { packId: null }),
    "the settings": settings(o),
  };
  return Object.fromEntries(
    Object.entries(all).map(([k, v]) => [
      k,
      JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && !Number.isInteger(x) ? Number(x.toFixed(9)) : x)) // the last digits depend on the order of adding
        .replace(/"(tk|an|ms|sc|tg|at)_[^"]*"/g, '"$1"'),
    ]),
  );
}
