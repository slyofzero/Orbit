// Group 6: Courses inside a full Orbit, through the same named queries its screens call. Every action once, in the
// order a class would do them; after each one the rest of Orbit must be exactly as it was (no answer, topic, plan or
// mistake may come from a course), and the database sound. What the actions do is tested in scripts/checks/courses.ts.
import { QUERIES } from "@/lib/db/queries";
import type { CourseFile, FeedbackFile, HandinFile } from "@/lib/courses/file";
import type { ItemInput, QuestionInput } from "@/lib/courses/logic";
import { ok } from "@/scripts/checks/helpers";
import { changed, problems, snapshot, TODAY, withClock, world, type Orbit } from "@/scripts/checks/flows/world";

const seen = new Set<string>();
const elsewhere = new Set<string>();
/** What a course may change outside its own tables: its rows and files in the shared ones, and the user's name. */
const OURS = /^(course\w*|items|files|item_files|settings)$/;

withClock(() => {
  console.log("flows 6: Courses in a full Orbit");
  const [prof, sam] = [world(), world()];
  const examItems = (o: Orbit) => JSON.stringify(o.rows("SELECT * FROM items WHERE app_id = 'exam' ORDER BY id"));
  const kept = new Map([prof, sam].map((o) => [o, examItems(o)]));
  const wrong: string[] = [];
  const act = ((o: Orbit, name: string, ...args: unknown[]) => {
    const full = `courses.${name}`;
    seen.add(full);
    const before = snapshot(o);
    const r = (o.do as (...a: unknown[]) => unknown).call(o, full, ...args);
    const did = changed(before, snapshot(o));
    for (const t of did) if (!OURS.test(t)) elsewhere.add(`${name}: ${t}`);
    if (QUERIES[full as "courses.make"].kind === ("read" as string) && did.length) wrong.push(`${name} is a read`);
    const bad = problems(o);
    if (bad.length) wrong.push(`${name}: ${bad.join("; ")}`);
    return r;
  }) as <T = { id: string }>(o: Orbit, name: string, ...args: unknown[]) => T;

  const { id: course } = act(prof, "make", { name: "Course", about: "", teacher: "Prof" });
  act(prof, "editCourse", { course, name: "The course", about: "About", teacher: "Prof" });
  act(prof, "newLetters", { course });
  const hash = `h${"a".repeat(32)}`;
  const file = { hash, mime: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70, 45]) };
  act(prof, "putFile", file);
  const blank: ItemInput = {
    name: "Notes",
    kind: "pdf",
    topic: "Week 1",
    on_date: TODAY,
    note: null,
    url: null,
    from_sec: null,
    to_sec: null,
    file_hash: hash,
    file_name: "notes.pdf",
    file_size: 5,
    attachments: [],
    results: "later",
  };
  const question: QuestionInput = {
    type: "mcq",
    stem: "Course question",
    marks: 1,
    negative_marks: 0,
    body: { options: ["a", "b"] },
    answer: { correct: 0, explanation: null },
  };
  const { id: pdf } = act(prof, "saveItem", { course, item: blank });
  const work = { ...blank, name: "Work", kind: "assignment", file_hash: null, file_name: null, file_size: null };
  const { id: task } = act(prof, "saveItem", { course, item: work, questions: [question] });
  act(prof, "moveItem", { item: task, dir: -1 });
  act(prof, "shareItems", { ids: [pdf, task], shared: true });
  act(prof, "restoreItem", act(prof, "removeItem", { item: pdf }));
  const pack = act<{ file: CourseFile; files: object[] }>(prof, "buildCourse", { course });
  act(prof, "shared", { course, revision: pack.file.revision, at: pack.file.saved_at, online: true });
  act(prof, "wentOffline", { course });
  act(prof, "buildKeys", { course });

  act(sam, "applyCourse", { file: pack.file, files: pack.files });
  act(sam, "rename", { name: "Sam" });
  act(sam, "tick", { item: pdf, done: true });
  act(sam, "keepPlace", { item: pdf, page: 1, summary: "Short" });
  const { id: note } = act(sam, "saveNote", { item: pdf, label: "key", anchor: { page: 1 }, body: "Mine" });
  act(sam, "restoreNote", act(sam, "removeNote", { id: note }));
  const qid = pack.file.questions[0].id;
  act(sam, "answer", { item: task, question: qid, answer: { choice: [1], typed: null } });
  act(sam, "submit", { item: task, name: "Sam" });
  act(sam, "reopen", { item: task });
  act(sam, "answer", { item: task, question: qid, answer: { choice: [0], typed: null } });
  act(sam, "submit", { item: task, name: "Sam" });
  const { id: post } = act(sam, "post", { course, item: pdf, title: "Hm", body: "Why?", name: "Sam" });
  act(sam, "editPost", { post, body: "Why so?" });
  const hand = act<{ file: HandinFile }>(sam, "buildHandin", { course }).file;
  act(prof, "applyHandin", { course, file: hand });
  const submission = hand.submissions[0].id;
  act(prof, "setMark", { submission, feedback: "Good" });
  act(prof, "returnMarks", { submissions: [submission] });
  act(prof, "flagPost", { post, pinned: true });
  const { id: spam } = act(prof, "post", { course, title: "x", body: "y", name: "Prof" });
  act(prof, "removePost", { post: spam });
  const back = act<{ file: FeedbackFile }[]>(prof, "buildFeedback", { course })[0].file;
  act(sam, "applyFeedback", { file: back });
  act(sam, "applyMarks", { course, marks: back.marks });
  act(sam, "applyPosts", { course, posts: act<{ file: CourseFile }>(prof, "buildCourse", { course }).file.posts });
  act(prof, "applyWork", { course, submissions: hand.submissions, members: [{ id: "m2", name: "Zed" }] });
  act(prof, "removeMember", { member: `${course}~m2` });
  act(sam, "markSent", { submissions: [[submission, hand.submissions[0].updated_at]] });
  act(sam, "setSynced", { course, synced: { posts: 5 } });

  for (const o of [prof, sam]) {
    const home = act<{ take: object[]; teach: object[] }>(o, "home");
    ok(home.take.length + home.teach.length === 1, `${o === prof ? "the instructor" : "the student"} sees the course`);
    act(o, "course", { course });
    act(o, "byCode", { code: pack.file.course.code });
    act(o, "item", { item: pdf });
    act(o, "file", { hash });
    act(o, "discussion", { course });
    act(o, "thread", { post });
    act(o, "outbox", { course });
  }
  act(sam, "student", { course });
  act(prof, "content", { course });
  act(prof, "work", { course });
  act(prof, "marking", { item: task });
  act(prof, "sharing", { course });

  const saved = act<{ backup: object }>(sam, "export");
  act(sam, "becomeMember", { course, id: "u-sam" });
  act(sam, "removeCourse", { course });
  ok(!sam.n("SELECT count(*) FROM items WHERE app_id = 'courses'"), "a course that is left leaves nothing behind");
  act(sam, "import", { backup: saved.backup, files: [file] });
  ok(sam.n("SELECT count(*) FROM course_submissions") === 1, "…and a backup brings it back with the work");
  const third = world();
  act(third, "adoptCourse", { file: pack.file, keys: {} });

  ok(
    !elsewhere.size,
    `no action touches the rest of Orbit${elsewhere.size ? `; but: ${[...elsewhere].join(", ")}` : ""}`,
  );
  ok(
    [...kept].every(([o, was]) => examItems(o) === was),
    "no question, plan or answer of Exam changed",
  );
  ok(!wrong.length, `and the database is sound after each${wrong.length ? `: ${wrong.slice(0, 3).join(" | ")}` : ""}`);
  const never = Object.keys(QUERIES).filter((n) => n.startsWith("courses.") && !seen.has(n));
  ok(!never.length, `every courses query is in this group${never.length ? `; not: ${never.join(", ")}` : ""}`);
});
