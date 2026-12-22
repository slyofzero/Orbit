// The Courses app (docs/COURSES.md): its logic on both stores, the files it travels in, merging, marking, the backup,
// going online with the pretend server, and the upgrade that made room for it.
// `twin` runs everything on the memory store AND the browser's SQL at once and compares every answer, so whatever is
// tested here is tested on both.
import { Database } from "bun:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { buildCoursesBackup, mergeCoursesBackup, readCoursesBackup } from "@/lib/courses/backup";
import {
  packCourseFile,
  readCourseFile,
  readCourseJson,
  type CourseFile,
  type FeedbackFile,
  type HandinFile,
  type SharedPost,
} from "@/lib/courses/file";
import {
  COURSE_READS as R,
  COURSE_WRITES as W,
  type Ctx,
  type ItemInput,
  type QuestionInput,
} from "@/lib/courses/logic";
import { MemoryCloud, memoryService } from "@/lib/courses/memoryService";
import { MAX_PDF_BYTES, webUrl } from "@/lib/courses/rules";
import { SAMPLE_STUDENT, buildSample } from "@/lib/courses/sample";
import { storeApi } from "@/lib/courses/sampleApi";
import { fromForm, newForm, toForm } from "@/lib/courses/questions";
import { samplePdf } from "@/lib/courses/samplePdf";
import { readShelf } from "@/lib/courses/shelf";
import { COURSE_TABLES, KEY, memoryStore, type CourseStore, type StoredFile } from "@/lib/courses/store";
import {
  adoptOnline,
  joinOnline,
  openFile,
  publishOnline,
  pullCourse,
  sendWaiting,
  startSync,
} from "@/lib/courses/sync";
import { COPY_ORDER } from "@/lib/db/queries/replace";
import { QUERIES } from "@/lib/db/queries";
import { sqlStore } from "@/lib/db/queries/courses";
import { transaction, type Sql } from "@/lib/db/sql";
import { readBackupFile } from "@/lib/export/readZip";
import { zipBackup } from "@/lib/export/zip";
import { hashImage } from "@/lib/images";
import { examplePlan } from "@/lib/prompts/planPrompt";
import { applyChanges } from "@/lib/platform/upgrade";
import { bunSql, freshDb, ok, platformSchema } from "@/scripts/checks/helpers";

const TODAY = "2026-12-10";
const NOW = Date.parse(`${TODAY}T08:00:00+05:30`);
let clock = NOW;
const ctx = (): Ctx => ({ now: (clock += 1000), today: TODAY });
const throws = (fn: () => unknown, has = ""): boolean => {
  try {
    fn();
    return false;
  } catch (e) {
    return (e as Error).message.includes(has);
  }
};
const throwsSoon = async (p: Promise<unknown>, has = "") =>
  p.then(
    () => false,
    (e: Error) => e.message.includes(has),
  );

// ------------------------------------------------------------------------------------------------------- the two stores
const sorted = (x: unknown): unknown =>
  Array.isArray(x)
    ? x.map(sorted)
    : x && typeof x === "object" && !(x instanceof Uint8Array)
      ? Object.fromEntries(
          Object.entries(x)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, sorted(v)]),
        )
      : x;
const text = (x: unknown) => JSON.stringify(sorted(x)) ?? "nothing";
const apart: string[] = [];
function twin(): CourseStore & { sql: Sql } {
  const mem = memoryStore();
  const sql = bunSql(freshDb());
  const real = sqlStore(sql, NOW);
  const both = <T>(what: string, a: T, b: T, list = false): T => {
    const t = (x: T) => (list ? (x as unknown[]).map(text).sort().join() : text(x));
    if (t(a) !== t(b)) apart.push(`${what}: ${t(a).slice(0, 200)} / ${t(b).slice(0, 200)}`);
    return b;
  };
  return {
    sql,
    get: (t, k) => both(`get ${t}`, mem.get(t, k), real.get(t, k)),
    // with a limit the two may pick different rows: only the number has to agree
    list: (t, w, n) =>
      n && n < 1000
        ? (both(`count ${t}`, mem.list(t, w, n).length, real.list(t, w, n).length), real.list(t, w, n))
        : both(`list ${t}`, mem.list(t, w, n), real.list(t, w, n), true),
    put: (t, row) => (mem.put(t, structuredClone(row)), real.put(t, row)),
    remove: (t, k) => (mem.remove(t, k), real.remove(t, k)),
    hasFile: (h) => both("hasFile", mem.hasFile(h), real.hasFile(h)),
    file: (h) => {
      const [a, b] = [mem.file(h), real.file(h)];
      both("file", a?.bytes.length, b?.bytes.length);
      return b && { hash: b.hash, mime: b.mime, bytes: b.bytes };
    },
    putFile: (f) => (mem.putFile(f), real.putFile(f)),
    useFiles: (i, h) => (mem.useFiles(i, h), real.useFiles(i, h)),
    name: () => both("name", mem.name(), real.name()),
    setName: (n) => (mem.setName(n), real.setName(n)),
  };
}
const sound = (s: { sql: Sql }) => !s.sql.all("PRAGMA foreign_key_check").length;

const pdf = async (words: string): Promise<StoredFile> => {
  const bytes = samplePdf([{ lines: [{ text: words, y: 100 }] }]);
  return { hash: await hashImage(bytes), mime: "application/pdf", bytes };
};
const BLANK: ItemInput = {
  name: "",
  kind: "page",
  topic: "Week 1",
  on_date: null,
  note: null,
  url: null,
  from_sec: null,
  to_sec: null,
  file_hash: null,
  file_name: null,
  file_size: null,
  attachments: [],
  results: "later",
};
const Q = (type: QuestionInput["type"], stem: string, body: QuestionInput["body"], answer: object): QuestionInput => ({
  type,
  stem,
  marks: 2,
  negative_marks: type === "mcq" ? 1 : 0,
  body,
  answer: { explanation: "SECRET-WHY", ...answer },
});
/** One of every question type. */
const QUESTIONS: QuestionInput[] = [
  Q("mcq", "One?", { options: ["a", "b", "c"] }, { correct: 1 }),
  Q("msq", "Some?", { options: ["a", "b", "c"] }, { correct: [0, 2] }),
  Q("nat", "How many?", {}, { value: 3.5, tolerance: 0.1 }),
  Q("str", "Which word?", { match: "exact", case_sensitive: false }, { accepted: ["span"] }),
  Q("code", "Write it.", { starter: "def f():" }, {}),
];

interface Class {
  teacher: ReturnType<typeof twin>;
  course: string;
  pdf: string;
  video: string;
  later: string;
  now: string;
  draft: string;
  file: StoredFile;
}
async function classroom(): Promise<Class> {
  const teacher = twin();
  const course = W.make(teacher, { name: "Test course", about: "About it", teacher: "Prof. Test" }, ctx()).id;
  const file = await pdf("Hello course");
  const add = (item: Partial<ItemInput>, questions?: QuestionInput[], files?: StoredFile[]) =>
    W.saveItem(teacher, { course, item: { ...BLANK, ...item }, questions, files }, ctx()).id;
  const doc = { file_hash: file.hash, file_name: "notes.pdf", file_size: file.bytes.length };
  const out = {
    teacher,
    course,
    file,
    pdf: add({ name: "The notes", kind: "pdf", on_date: TODAY, ...doc }, undefined, [file]),
    video: add({
      name: "A clip",
      kind: "video",
      url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
      from_sec: 5,
      to_sec: 60,
    }),
    later: add({ name: "Problem set", kind: "assignment", on_date: TODAY }, QUESTIONS),
    now: add({ name: "Quick check", kind: "assignment", results: "now" }, [
      Q("mcq", "Yes?", { options: ["yes", "no"] }, { correct: 0 }),
    ]),
    draft: add({ name: "DRAFT-NAME", note: "DRAFT-NOTE" }),
  };
  W.shareItems(teacher, { ids: [out.pdf, out.video, out.later, out.now], shared: true }, ctx());
  return out;
}
/** Through the real bytes, as a person would send it. */
async function travel<T>(made: { file: T; files: StoredFile[] }): Promise<{ file: T; files: StoredFile[] }> {
  const r = await readCourseFile(packCourseFile(made as never), hashImage);
  if (!r.ok) throw new Error(r.errors.join(" "));
  return r as unknown as { file: T; files: StoredFile[] };
}
async function student(c: Class, name: string) {
  const s = twin();
  const got = await travel<CourseFile>(R.buildCourse(c.teacher, { course: c.course }, ctx()));
  W.shared(c.teacher, { course: c.course, revision: got.file.revision, at: got.file.saved_at }, ctx());
  W.applyCourse(s, got, ctx());
  W.rename(s, { name });
  return s;
}
const questionsOf = (s: CourseStore, item: string) =>
  s.list("course_questions", { item_id: item }).sort((a, b) => a.position - b.position);
function solve(s: CourseStore, item: string, right: boolean, name: string) {
  const given = right
    ? [{ choice: [1] }, { choice: [2, 0] }, { typed: "3.55" }, { typed: " Span " }, { typed: "def f(): return 1" }]
    : [{ choice: [0] }, { choice: [0] }, { typed: "9" }, { typed: "no" }, { typed: "?" }];
  questionsOf(s, item).forEach((q, i) =>
    W.answer(s, { item, question: q.id, answer: { choice: null, typed: null, ...given[i] } }, ctx()),
  );
  W.submit(s, { item, name }, ctx());
}
const me = (s: CourseStore, course: string) => s.get("courses", course)!.me_id;

console.log("courses: the course file");
{
  const c = await classroom();
  const made = R.buildCourse(c.teacher, { course: c.course }, ctx());
  const raw = JSON.stringify(made.file);
  ok(!raw.includes("DRAFT"), "a draft is never in the file");
  ok(made.file.items.length === 4 && made.files.length === 1, "the shared items and their PDF are");
  const key = (item: string) => made.file.questions.filter((q) => q.item_id === item).map((q) => q.answer);
  ok(
    key(c.later).every((a) => a === null) && raw.split("SECRET-WHY").length === 2,
    "answers and explanations whose results come later are left out",
  );
  ok(key(c.now)[0]?.correct === 0, "answers that students see right away are in");
  const sharing = R.sharing(c.teacher, { course: c.course });
  ok(sharing.drafts === 1 && sharing.shared === 4 && sharing.withKeys.join() === "Quick check", "Share counts them");
  const empty = twin();
  const id = W.make(empty, { name: "Empty", about: "", teacher: "T" }, ctx()).id;
  ok(
    throws(() => R.buildCourse(empty, { course: id }, ctx()), "Nothing is shared"),
    "nothing shared: no file",
  );

  const s = await student(c, "Ana");
  ok(
    s.list("course_items").length === 4 && s.get("courses", c.course)!.role === "take",
    "a student opens it and has the course",
  );
  ok(!!R.file(s, { hash: c.file.hash }), "…with its PDF");
  ok(
    s.sql.get<{ n: number }>("SELECT count(*) AS n FROM item_files")!.n === 1,
    "…which the database knows belongs to that reading",
  );
  ok(R.item(s, { item: c.now }) !== null, "…and can open an assignment");

  // a new version
  solve(s, c.later, true, "Ana");
  W.tick(s, { item: c.pdf, done: true }, ctx());
  W.keepPlace(s, { item: c.pdf, page: 3, summary: "It says hello" }, ctx());
  W.saveNote(s, { item: c.pdf, label: "key", anchor: { page: 1, quote: "Hello" }, body: "PRIVATE-NOTE" }, ctx());
  const mine = W.post(s, { course: c.course, item: c.pdf, title: "Why?", body: "Because?", name: "Ana" }, ctx()).id;
  const shown = c.teacher.get("course_items", c.pdf)!;
  W.saveItem(c.teacher, { course: c.course, id: c.pdf, item: { ...shown, name: "The notes, again" } }, ctx());
  W.shareItems(c.teacher, { ids: [c.draft], shared: true }, ctx());
  W.removeItem(c.teacher, { item: c.video }, ctx());
  const v2 = await travel<CourseFile>(R.buildCourse(c.teacher, { course: c.course }, ctx()));
  const r = W.applyCourse(s, v2, ctx());
  ok(r.status === "updated" && r.newItems === 1, "a newer version updates the course");
  ok(
    !!s.get("course_submissions", `${c.later}~${me(s, c.course)}`)?.submitted_at &&
      !!s.get("course_item_states", c.pdf)?.done_at &&
      s.get("course_item_states", c.pdf)?.summary === "It says hello" &&
      s.list("course_notes").length === 1 &&
      !!s.get("course_posts", mine),
    "…and answers, ticks, notes and posts stay",
  );
  ok(!s.get("course_items", c.video), "…what was removed goes, when nothing of the student's was on it");
  W.removeItem(c.teacher, { item: c.later }, ctx());
  W.shared(c.teacher, { course: c.course, revision: v2.file.revision, at: v2.file.saved_at }, ctx());
  W.applyCourse(s, await travel<CourseFile>(R.buildCourse(c.teacher, { course: c.course }, ctx())), ctx());
  ok(!!s.get("course_items", c.later)?.gone_at, "…and is kept and marked when there was");
  ok(W.applyCourse(s, v2, ctx()).status === "older", "an older file changes nothing");
  ok(W.applyCourse(c.teacher, v2, ctx()).status === "own", "your own course file doesn't make you a student");
  ok(
    !JSON.stringify(R.buildHandin(s, { course: c.course }, ctx())).includes("PRIVATE-NOTE"),
    "private notes stay home",
  );
  ok(sound(s) && sound(c.teacher), "both databases are sound");
}

console.log("courses: handing in, marking, feedback");
{
  const c = await classroom();
  const [ana, ben] = [await student(c, "Ana"), await student(c, "Ben")];
  solve(ana, c.later, true, "Ana");
  solve(ben, c.later, false, "Ben");
  ok(
    throws(
      () => W.answer(ana, { item: c.later, question: "x", answer: { choice: null, typed: "1" } }, ctx()),
      "finished",
    ),
    "finished work can't be changed",
  );
  const files = [
    await travel<HandinFile>(R.buildHandin(ana, { course: c.course }, ctx())),
    await travel<HandinFile>(R.buildHandin(ben, { course: c.course }, ctx())),
  ];
  const first = files.map((f) => W.applyHandin(c.teacher, { course: c.course, file: f.file }, ctx()));
  ok(
    first.every((x) => x.status === "ok" && x.newWork === 1),
    "two hand-in files are taken in",
  );
  const count = () => COURSE_TABLES.map((t) => c.teacher.list(t).length).join();
  const before = count();
  const twice = files.map((f) => W.applyHandin(c.teacher, { course: c.course, file: f.file }, ctx()));
  ok(twice.every((x) => x.status === "nothing-new") && count() === before, "…and opening them again adds nothing");

  const row = (s: CourseStore) => `${c.later}~${me(s, c.course)}`;
  ok(R.marking(c.teacher, { item: c.later })?.rows.length === 2, "the marking page shows both");
  W.returnMarks(c.teacher, { submissions: [row(ana)] }, ctx());
  const code = questionsOf(c.teacher, c.later)[4].id;
  ok(throws(() => W.setMark(c.teacher, { submission: row(ana), question: code, marks: 99 }, ctx()), "at most"), "no more than full marks"); // prettier-ignore
  W.setMark(c.teacher, { submission: row(ana), question: code, marks: 1.5, feedback: "Nearly" }, ctx());
  ok(
    R.buildFeedback(c.teacher, { course: c.course }, ctx()).length === 0,
    "marks changed after they were returned have to be returned again",
  );
  W.setMark(c.teacher, { submission: row(ana), feedback: "Good work" }, ctx());
  W.returnMarks(c.teacher, { submissions: [row(ana), row(ben)] }, ctx());
  const back = R.buildFeedback(c.teacher, { course: c.course }, ctx());
  ok(back.length === 2 && back.every((f) => f.file.marks.length === 1), "one feedback file per student");
  const forAna = back.find((f) => f.file.student.id === me(ana, c.course))!;
  const got = Object.values(forAna.file.marks[0].marks).map((m) => m.marks);
  ok(got.join() === "2,2,2,2,1.5", `right answers are marked by themselves, the rest by hand (${got.join()})`);
  const bens = Object.values(back.find((f) => f !== forAna)!.file.marks[0].marks).map((m) => m.marks);
  ok(bens.slice(0, 4).join() === "-1,0,0,0", `wrong ones too, with negative marks (${bens.join()})`);
  ok(!JSON.stringify(R.buildCourse(c.teacher, { course: c.course }, ctx())).includes("Nearly"), "marks are never in the course file"); // prettier-ignore

  const fb = await travel<FeedbackFile>(forAna);
  ok(
    throws(() => W.applyFeedback(ben, fb, ctx()), "feedback is for"),
    "somebody else's feedback is refused",
  );
  ok(
    W.applyFeedback(ana, fb, ctx()).marks === 1 && W.applyFeedback(ana, fb, ctx()).marks === 0,
    "her own arrives, once",
  );
  ok(ana.get("course_marks", row(ana))?.keys?.[code]?.explanation === "SECRET-WHY", "…with the right answers");
  ok(
    throws(() => W.reopen(ana, { item: c.later }, ctx()), "marked"),
    "…and then it can't be handed in again",
  );
  const forged = structuredClone(files[0].file);
  forged.student.id = me(c.teacher, c.course);
  ok(throws(() => W.applyHandin(c.teacher, { course: c.course, file: forged }, ctx()), "instructor"), "a hand-in that claims to be the instructor is refused"); // prettier-ignore
  ok(sound(ana) && sound(ben) && sound(c.teacher), "all three databases are sound");
}

console.log("courses: discussion and merging");
{
  const c = await classroom();
  const [ana, ben] = [await student(c, "Ana"), await student(c, "Ben")];
  const say = (s: CourseStore, name: string, body: string, more: object = {}) =>
    W.post(s, { course: c.course, title: "T", body, name, ...more }, ctx()).id;
  const q = say(ana, "Ana", "First question", { item: c.video, anchor: { sec: 12 } });
  const hand = async (s: CourseStore) =>
    W.applyHandin(c.teacher, { course: c.course, file: (await travel<HandinFile>(R.buildHandin(s, { course: c.course }, ctx()))).file }, ctx()); // prettier-ignore
  const give = async (s: CourseStore) => {
    const f = await travel<CourseFile>(R.buildCourse(c.teacher, { course: c.course }, ctx()));
    W.shared(c.teacher, { course: c.course, revision: f.file.revision, at: f.file.saved_at }, ctx());
    return W.applyCourse(s, f, ctx());
  };
  await hand(ana);
  const reply = say(c.teacher, "Prof", "An answer", { parent: q });
  W.flagPost(c.teacher, { post: q, pinned: true, answer: reply }, ctx());
  await give(ben);
  await give(ana);
  const at = (s: CourseStore, id: string) => s.get("course_posts", id);
  ok(at(ben, q)?.pinned === true && at(ben, q)?.answer_id === reply && at(ben, reply)?.teacher === true, "a post, its answer and its pin reach the class"); // prettier-ignore
  ok(
    throws(() => W.editPost(ben, { post: q, body: "mine now" }, ctx()), "your own"),
    "nobody edits another's post",
  );
  ok(
    throws(() => W.flagPost(ben, { post: q, pinned: false }, ctx()), "instructor"),
    "a student can't pin",
  );
  W.editPost(ana, { post: q, body: "First question, better" }, ctx());
  await hand(ana);
  await hand(ana);
  ok(at(c.teacher, q)?.body === "First question, better" && c.teacher.list("course_posts").length === 2, "an edit arrives, without a double"); // prettier-ignore
  ok(at(c.teacher, q)?.pinned === true, "…and keeps the instructor's pin");
  const bens = say(ben, "Ben", "Me too", { parent: q });
  await hand(ben);
  W.removePost(c.teacher, { post: bens }, ctx());
  await hand(ben);
  ok(!!at(c.teacher, bens)?.deleted_at && at(c.teacher, bens)?.body === "", "a removed post isn't brought back by an old copy"); // prettier-ignore
  await give(ben);
  ok(!!at(ben, bens)?.deleted_at, "…and goes for its author too");
  const lie = structuredClone(R.buildHandin(ben, { course: c.course }, ctx()).file);
  lie.posts.push({ ...(lie.posts[0] as SharedPost), id: "po-lie", author_id: me(ana, c.course), deleted_at: null, body: "I am Ana" }); // prettier-ignore
  ok(!readCourseJson(lie).file, "a hand-in file with somebody else's post is refused");
  ok(!apart.length, `the memory store and the database agree on every call${apart.length ? `: ${apart[0]}` : ""}`);
}

console.log("courses: writing questions");
{
  const f = { ...newForm("mcq"), text: "Which?", options: ["", "one", "", "two"], picked: [3] };
  const r = fromForm(f);
  ok(r.question?.body.options?.join() === "one,two" && r.question.answer?.correct === 1, "empty options are dropped and the right one stays right"); // prettier-ignore
  ok(!fromForm({ ...f, picked: [] }).question, "a choice question needs its right answer ticked: none is assumed");
  ok(!fromForm({ ...f, picked: [0] }).question, "an empty option can't be the right one");
  ok(QUESTIONS.every((q) => text({ ...fromForm(toForm(q)).question }) === text(q)), "every type goes through the form unchanged"); // prettier-ignore
}

console.log("courses: files from strangers");
{
  const c = await classroom();
  const good = R.buildCourse(c.teacher, { course: c.course }, ctx());
  const bad = (what: string, change: (f: CourseFile) => void) => {
    const f = structuredClone(good.file);
    change(f);
    const r = readCourseJson(f);
    ok(!r.file && r.errors.length > 0, `${what} is refused`);
  };
  bad("a javascript: link", (f) => (f.items[1].url = "javascript:alert(1)"));
  bad("an item of an unknown kind", (f) => (f.items[0].kind = "script" as never));
  bad("a right answer outside the options", (f) => (f.questions.find((q) => q.answer)!.answer!.correct = 9));
  bad("a question of no assignment", (f) => (f.questions[0].item_id = f.items[0].id));
  bad("the same id twice", (f) => (f.items[1].id = f.items[0].id));
  bad("a bad date", (f) => (f.items[0].on_date = "2026-13-40"));
  bad("endless text", (f) => (f.items[0].note = "x".repeat(1_000_000)));
  bad("a file name that climbs out", (f) => (f.items[0].file_hash = "../../etc"));
  bad("a newer format", (f) => (f.version = 99));
  ok(webUrl("data:text/html,x") === null && webUrl("https://a.example/x") !== null, "only http and https links");
  const read = (b: Uint8Array) => readCourseFile(b, hashImage);
  ok(!(await read(strToU8("not json"))).ok && !(await read(new Uint8Array())).ok, "junk is refused");
  const zip = packCourseFile(good);
  ok(!(await read(zip.slice(0, zip.length / 2))).ok, "a cut-off zip is refused");
  const inside = unzipSync(zip);
  const name = Object.keys(inside).find((k) => k.startsWith("files/"))!;
  ok(!(await read(zipSync({ ...inside, [name]: strToU8("%PDF-1.4 other") }))).ok, "a swapped PDF is refused");
  ok(MAX_PDF_BYTES === 15 * 1024 * 1024, "a PDF may be 15 MB");

  // ids that are taken
  const s = await student(c, "Ana");
  const other = await classroom();
  const steal = structuredClone(R.buildCourse(other.teacher, { course: other.course }, ctx()));
  const own = steal.file.items[0].id;
  steal.file.items[0].id = c.pdf;
  steal.file.questions.forEach((q) => q.item_id === own && (q.item_id = c.pdf));
  ok(
    throws(() => W.applyCourse(s, steal, ctx()), "mixes up"),
    "a course can't write over another course's things",
  );
  s.sql.run("INSERT INTO items (id, app_id, kind, name, created_at, updated_at) VALUES ('theirs', 'exam', 'bank', 'Keep me', 1, 1)"); // prettier-ignore
  const f2 = structuredClone(R.buildCourse(other.teacher, { course: other.course }, ctx()));
  f2.file.items[0].id = "theirs";
  ok(
    throws(() => transaction(s.sql, () => W.applyCourse(sqlStore(s.sql, NOW), f2, ctx())), "taken") &&
      s.sql.get<{ name: string }>("SELECT name FROM items WHERE id = 'theirs'")!.name === "Keep me" &&
      !s.sql.get("SELECT 1 FROM courses WHERE id = ?", [other.course]),
    "…nor anything else in Orbit, and nothing half-saved stays",
  );
  ok(readShelf({ courses: [{ id: "a", code: "ABCDE", name: "n", teacher: "t", file: "../x.zip", revision: 1 }] }).length === 0, "the published list can't point outside its folder"); // prettier-ignore
}

console.log("courses: backup");
{
  const c = await classroom();
  const s = await student(c, "Ana");
  solve(s, c.later, true, "Ana");
  W.saveNote(s, { item: c.pdf, label: "result", anchor: { page: 1 }, body: "Mine" }, ctx());
  const all = (x: CourseStore) => text(COURSE_TABLES.map((t) => x.list(t).map((r) => ({ ...r, synced: 0 })).sort((a, b) => text(a).localeCompare(text(b))))); // prettier-ignore
  for (const [who, from] of [
    ["the instructor's", c.teacher],
    ["the student's", s],
  ] as const) {
    const made = buildCoursesBackup(from, NOW)!;
    const back = readCoursesBackup(JSON.stringify(made.backup));
    ok(!!back.backup && made.files.length === 1, `${who} courses, drafts and unfinished work included, can be read back${back.errors[0] ?? ""}`); // prettier-ignore
    const fresh = twin();
    const r = mergeCoursesBackup(
      fresh,
      back.backup!,
      made.files.map((h) => from.file(h)!),
    );
    ok(r.added === 1 && all(fresh) === all(from) && sound(fresh), "…exactly as they were, in a new browser");
    ok(!!fresh.file(c.file.hash) && fresh.sql.all("SELECT 1 FROM item_files").length === 1, "…with their PDFs");
    const again = mergeCoursesBackup(fresh, back.backup!, []);
    ok(!again.added && !again.updated, "…and once more changes nothing");
  }
  const made = buildCoursesBackup(s, NOW)!;
  W.keepPlace(s, { item: c.pdf, summary: "Newer" }, ctx());
  mergeCoursesBackup(s, made.backup, []);
  ok(s.get("course_item_states", c.pdf)?.summary === "Newer", "something newer here isn't undone by an older backup");
  ok(mergeCoursesBackup(c.teacher, made.backup, []).skipped.length === 1, "a student's backup can't turn your course into one you take"); // prettier-ignore
  ok(!readCoursesBackup(JSON.stringify({ ...made.backup, tables: { ...made.backup.tables, courses: [] } })).backup, "rows of no course are refused"); // prettier-ignore
  ok(buildCoursesBackup(twin(), NOW) === null, "without courses there is no courses.json");
}

console.log("courses: in the export zip");
{
  const c = await classroom();
  const { text: progress } = transaction(c.teacher.sql, () =>
    QUERIES["backup.export"].run(c.teacher.sql, { now: NOW }),
  );
  const made = buildCoursesBackup(c.teacher, NOW)!;
  const zip = zipBackup({
    progress,
    questions: null,
    plan: null,
    mistakes: null,
    stats: null,
    routines: null,
    routinesInProgress: true,
    context: null,
    courses: { backup: made.backup, files: made.files.map((h) => c.teacher.file(h)!) },
  });
  const r = await readBackupFile(zip, hashImage);
  ok(!r.errors.length && r.text === progress && r.courses?.tables.courses.length === 1 && r.files.length === 1, "Import takes the whole zip: progress.json, the courses and their PDFs"); // prettier-ignore
  const entries = unzipSync(zip);
  ok(strFromU8(entries["AGENTS.md"]).includes("courses.json"), "…and AGENTS.md says what courses.json is");
  const old = await readBackupFile(strToU8(progress), hashImage);
  ok(old.progress?.backup !== null && !old.courses && !old.errors.length, "progress.json on its own still works");
  const alone = await readBackupFile(entries["courses.json"], hashImage);
  ok(!!alone.courses && alone.missing === 1 && alone.text === null, "courses.json on its own works, and says a PDF is missing"); // prettier-ignore
  const bad = await readBackupFile(zipSync({ "photo.txt": strToU8("x") }), hashImage);
  ok(bad.errors.length === 1, "another zip is refused");
}

console.log("courses: the rest of Orbit");
{
  const c = await classroom();
  const sql = c.teacher.sql;
  const run = (n: keyof typeof QUERIES, p?: unknown) =>
    transaction(sql, () => (QUERIES[n].run as (s: Sql, p: unknown) => unknown)(sql, p)) as never;
  const rows = () => text(COURSE_TABLES.map((t) => sql.all(`SELECT * FROM ${t} ORDER BY ${KEY[t]}`)));
  const before = rows();
  const { text: progress } = run("backup.export", { now: NOW }) as { text: string };
  ok(!progress.includes(c.pdf) && !progress.includes("Test course"), "progress.json is the same as ever");
  const plain = (JSON.parse(progress) as { tables?: object }).tables ?? {};
  ok(!Object.keys(plain).some((k) => k.startsWith("course")), "…with no new tables in it");
  const r = run("backup.import", { text: progress }) as { ok: boolean };
  ok(
    r.ok && rows() === before && !!c.teacher.file(c.file.hash),
    "importing progress.json leaves courses and PDFs alone",
  );
  run("image.sweep");
  ok(!!c.teacher.file(c.file.hash), "tidying up pictures leaves course PDFs alone");
  for (const from of ["2026-11-20", "2026-11-25"]) run("plan.import", { text: JSON.stringify(examplePlan(from)) });
  const points = sql.all<{ id: number }>("SELECT id FROM restore_points ORDER BY id DESC");
  ok(points.length > 0 && !sql.all("SELECT 1 FROM restore_point_images").length, "a restore point doesn't hold course files"); // prettier-ignore
  W.shareItems(c.teacher, { ids: [c.draft], shared: true }, ctx());
  const later = rows();
  run("restore.rollback", { id: points[0].id });
  ok(rows() === later && later !== before, "rolling back a plan change doesn't undo anything in a course");
  ok(!COPY_ORDER.some((t) => t.startsWith("course")), "…because restore points leave these tables out");
  run("app.startFresh");
  ok(COURSE_TABLES.every((t) => !sql.all(`SELECT 1 FROM ${t}`).length) && !sql.all("SELECT 1 FROM files").length, "Start fresh deletes courses and their files"); // prettier-ignore
  ok(sound(c.teacher), "and the database is sound");
}

console.log("courses: the upgrade");
{
  const db = new Database(":memory:");
  const sql = bunSql(db);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(platformSchema);
  db.exec("PRAGMA user_version = 1");
  db.exec("INSERT INTO settings (key, value, updated_at) VALUES ('name', 'Asha', 1)");
  db.exec(
    "INSERT INTO items (id, app_id, kind, name, created_at, updated_at) VALUES ('q1', 'exam', 'bank', 'Old bank', 1, 1)",
  );
  const names = () => sql.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'course%' AND name NOT LIKE 'sqlite_%'").map((t) => t.name); // prettier-ignore
  const all = () => text(names().filter((t) => !["apps", "item_kinds"].includes(t) && !t.includes("fts")).map((t) => [t, sql.all(`SELECT * FROM ${t}`)])); // prettier-ignore
  const before = all();
  transaction(sql, () => applyChanges(sql));
  ok(all() === before, "a version 1 database with data in it gets room for courses and keeps every row");
  ok(!!sql.get("SELECT 1 FROM apps WHERE id = 'courses'") && !sql.all("SELECT 1 FROM courses").length, "…with no courses yet"); // prettier-ignore
}

console.log("courses: online, with the pretend server");
{
  const cloud = new MemoryCloud();
  const api = (s: CourseStore, id: string, name: string) =>
    storeApi(s, memoryService(cloud, { id, name, email: null }));
  const c = await classroom();
  const T = api(c.teacher, "u-prof", "Prof. Test");
  const [anaStore, benStore] = [twin(), twin()];
  const A = api(anaStore, "u-ana", "Ana");
  const B = api(benStore, "u-ben", "Ben");
  await publishOnline(T, c.course, () => undefined);
  const code = c.teacher.get("courses", c.course)!.code;
  const card = (await A.service.find(code))!;
  ok(card.id === c.course, "a course is found by its five letters");
  ok(await throwsSoon(A.service.load(c.course)), "nobody reads it before joining");
  await joinOnline(A, card, "Ana");
  await joinOnline(B, card, "Ben");
  ok(anaStore.list("course_items").length === 4 && !text(anaStore.list("course_questions")).includes("SECRET-WHY\",\"value"), "joining brings the course"); // prettier-ignore
  ok(
    questionsOf(anaStore, c.later).every((q) => q.answer === null),
    "…without the answers that come later",
  );
  ok(await throwsSoon(A.service.loadKeys(c.course)), "…which a student can't ask for either");
  ok((await openFile(A, c.course, c.file.hash)).bytes.length === c.file.bytes.length && anaStore.hasFile(c.file.hash), "a PDF is fetched once and kept"); // prettier-ignore

  solve(anaStore, c.later, true, "Ana");
  const q = W.post(anaStore, { course: c.course, item: c.pdf, body: "Online?", name: "Ana" }, ctx()).id;
  cloud.offline = true;
  ok(await throwsSoon(sendWaiting(A, c.course)), "offline: nothing goes out");
  ok(!anaStore.get("course_submissions", `${c.later}~u-ana`)?.sent_at, "…and it isn't called sent");
  cloud.offline = false;
  ok((await sendWaiting(A, c.course)) === 2, "back online, both go out");
  ok(!!anaStore.get("course_submissions", `${c.later}~u-ana`)?.sent_at, "…and now they are");
  const forgedPost = { id: "po-forged", item_id: null, parent_id: null, title: "", body: "I am Ana", author_id: "u-ana", author: "Ana", teacher: false, anchor: null, created_at: NOW, updated_at: NOW, deleted_at: null, pinned: false, answer_id: null, flags_at: 0 }; // prettier-ignore
  ok(await throwsSoon(B.service.sendPosts(c.course, [forgedPost])), "nobody posts as someone else"); // prettier-ignore

  const settle = () => new Promise((r) => setTimeout(r, 260));
  const stops = [startSync(T, c.course, () => undefined), startSync(B, c.course, () => undefined)];
  await settle();
  ok(!!c.teacher.get("course_submissions", `${c.later}~u-ana`), "the instructor gets the work, live");
  ok(!!benStore.get("course_posts", q) && !benStore.list("course_submissions").length, "a classmate gets the post, and not the work"); // prettier-ignore
  await T.call("returnMarks", { submissions: [`${c.later}~u-ana`] });
  await settle();
  const syncA = startSync(A, c.course, () => undefined);
  await settle();
  ok(!!anaStore.get("course_marks", `${c.later}~u-ana`)?.returned_at, "returned marks reach the student");
  ok(!benStore.list("course_marks").length, "…and only that student");
  // something new, and a post about it in the same moment
  await T.call("shareItems", { ids: [c.draft], shared: true });
  await publishOnline(T, c.course, () => undefined);
  const about = await T.call("post", { course: c.course, item: c.draft, body: "Look at this one", name: "Prof" });
  await settle();
  await settle();
  ok(!!anaStore.get("course_items", c.draft) && !!anaStore.get("course_posts", about.id), "a post about something new arrives with it"); // prettier-ignore
  for (const s of [...stops, syncA]) s.stop();

  // the instructor's other browser
  const otherStore = twin();
  const T2 = api(otherStore, "u-prof", "Prof. Test");
  await adoptOnline(T2, c.course);
  ok(
    questionsOf(otherStore, c.later).every((x) => !!x.answer),
    "your own course on another browser has its answers",
  );
  await T2.call("editCourse", { course: c.course, name: "Renamed", about: "", teacher: "Prof. Test" });
  await publishOnline(T2, c.course, () => undefined);
  await T.call("editCourse", { course: c.course, name: "Old copy", about: "", teacher: "Prof. Test" });
  ok(await throwsSoon(publishOnline(T, c.course, () => undefined), "another browser"), "an older browser can't undo what a newer one shared"); // prettier-ignore
  await pullCourse(A, c.course);
  ok(anaStore.get("courses", c.course)!.name === "Renamed", "…and students have the newer one");
  await T2.service.removeMember(c.course, "u-ben");
  ok(await throwsSoon(pullCourse(B, c.course)), "someone removed can't read it any more");
}

console.log("courses: the sample course");
{
  const m = await buildSample(NOW, TODAY, twin);
  ok(
    m.student.list("courses").length > 0 && m.teacher.list("course_submissions").length > 0,
    "builds in a real database",
  );
  ok(sound(m.student as never) && sound(m.teacher as never), "…and is sound there");
  ok(!!SAMPLE_STUDENT.id && !apart.length, `the two stores agree on every call${apart.length ? `: ${apart[0]}` : ""}`);
}

console.log("courses: what is published with the site");
{
  const folder = join(import.meta.dir, "..", "..", "public", "courses");
  const index = JSON.parse(readFileSync(join(folder, "index.json"), "utf8")) as { courses: unknown[] };
  const list = readShelf(index);
  ok(list.length === index.courses.length, "every line of public/courses/index.json is good");
  const files = readdirSync(folder).filter((f) => /\.(zip|json)$/.test(f) && f !== "index.json");
  ok(files.sort().join() === list.map((c) => c.file).sort().join(), "…and it lists exactly the files that are there"); // prettier-ignore
  for (const c of list) {
    const r = await readCourseFile(new Uint8Array(readFileSync(join(folder, c.file))), hashImage);
    ok(r.ok && r.file.format === "orbit-course" && r.file.revision === c.revision, `${c.file} opens`);
  }
}
