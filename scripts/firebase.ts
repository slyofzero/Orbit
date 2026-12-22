// Online courses against the real Firebase emulators (docs/FIREBASE_SETUP.md): the same class as in
// scripts/checks/courses.ts goes through lib/courses/firebase.ts, and then somebody who doesn't use the app tries
// everything firestore.rules must refuse. Needs Java and the internet the first time, so it isn't part of `bun run check`:
//
//   bun run firebase:test
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import * as fs from "firebase/firestore";
import { firebaseService } from "@/lib/courses/firebase";
import { hashImage } from "@/lib/images";
import { COURSE_READS as R, COURSE_WRITES as W, type ItemInput, type QuestionInput } from "@/lib/courses/logic";
import { storeApi } from "@/lib/courses/sampleApi";
import { memoryStore, type CourseStore } from "@/lib/courses/store";
import {
  adoptOnline,
  joinOnline,
  openFile,
  publishOnline,
  pullCourse,
  sendWaiting,
  startSync,
  type SyncState,
} from "@/lib/courses/sync";
import { ok, results } from "@/scripts/checks/helpers";

fs.setLogLevel("silent"); // it prints every refusal, and here they are wanted
const config = { apiKey: "demo", authDomain: "demo", projectId: "demo-orbit", appId: "demo", emulator: "127.0.0.1" };
const TODAY = "2026-12-10";
const ctx = () => ({ now: Date.now(), today: TODAY });
const run = Date.now().toString(36); // so it can run twice against one emulator
const email = (n: string) => `${n}-${run}@example.com`;
const until = async (what: () => unknown, ms = 8000) => {
  const end = Date.now() + ms;
  while (!what() && Date.now() < end) await new Promise((r) => setTimeout(r, 40));
  return !!what();
};
const kindOf = (p: Promise<unknown>) =>
  p.then(
    () => "allowed",
    (e: { kind?: string; code?: string }) => e.kind ?? e.code ?? "error",
  );

async function person(name: string) {
  const store = memoryStore();
  store.setName(name);
  const service = firebaseService(config, `${name}-${run}`);
  const user = await service.signIn({ with: "password", email: email(name), password: "correct-horse", create: true });
  return { store, service, user, api: storeApi(store, service) };
}
/** Somebody with an account and no manners: talks to the database directly. */
async function intruder(name: string) {
  const app = initializeApp({ apiKey: "demo", projectId: config.projectId }, `raw-${name}-${run}`);
  const db = fs.getFirestore(app);
  fs.connectFirestoreEmulator(db, config.emulator, 8080);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${config.emulator}:9099`, { disableWarnings: true });
  await signInWithEmailAndPassword(auth, email(name), "correct-horse");
  return db;
}

console.log("online: a class on Firebase");
const [prof, ana, ben] = await Promise.all(["prof", "ana", "ben"].map(person));
const blank: ItemInput = {
  name: "Notes",
  kind: "page",
  topic: "Week 1",
  on_date: null,
  note: "Read this",
  url: null,
  from_sec: null,
  to_sec: null,
  file_hash: null,
  file_name: null,
  file_size: null,
  attachments: [],
  results: "later",
};
const question: QuestionInput = {
  type: "mcq",
  stem: "Which?",
  marks: 2,
  negative_marks: 0,
  body: { options: ["a", "b"] },
  answer: { correct: 1, explanation: "THE-SECRET" },
};
const course = W.make(prof.store, { name: "Online course", about: "", teacher: "Prof" }, ctx()).id;
// 2 MB, so it needs more than one piece
const bytes = new Uint8Array(2_000_000).map((_, i) => (i * 31 + (i >> 8)) % 251);
bytes.set(new TextEncoder().encode("%PDF-1.4\n"));
const pdf = { hash: await hashImage(bytes), mime: "application/pdf", bytes };
const doc = { kind: "pdf" as const, file_hash: pdf.hash, file_name: "a.pdf", file_size: bytes.length };
const reading = W.saveItem(prof.store, { course, item: { ...blank, ...doc }, files: [pdf] }, ctx()).id;
const task = W.saveItem(
  prof.store,
  { course, item: { ...blank, name: "Work", kind: "assignment" }, questions: [question] },
  ctx(),
).id;
W.saveItem(prof.store, { course, item: { ...blank, name: "DRAFT" } }, ctx());
W.shareItems(prof.store, { ids: [reading, task], shared: true }, ctx());
await publishOnline(prof.api, course, () => undefined);
ok(!!prof.store.get("courses", course)?.online_at, "the instructor puts a course online");
const code = prof.store.get("courses", course)!.code;
ok(
  (await prof.service.files.list(course)).map((f) => f.size).join() === String(bytes.length),
  "…with its PDF, and can see how much space it takes",
);
ok((await ana.service.find("ZZZZZ")) === null, "a wrong code finds nothing");
const card = (await ana.service.find(code))!;
ok(card.name === "Online course", "the right one shows the course's name before joining");
ok((await kindOf(ana.service.load(course))) === "denied", "…but not what is in it");
await joinOnline(ana.api, card, "Ana");
await joinOnline(ben.api, card, "Ben");
const text = JSON.stringify(ana.store.list("course_questions")) + JSON.stringify(ana.store.list("course_items"));
ok(
  ana.store.list("course_items").length === 2 && !/SECRET|DRAFT/.test(text),
  "joining brings it, no drafts or answers",
);
const got = await openFile(ana.api, course, pdf.hash);
ok(got.bytes.length === bytes.length && (await hashImage(got.bytes)) === pdf.hash, "the PDF arrives whole");

const states: Record<string, SyncState> = {};
const syncs = Object.entries({ prof, ana, ben }).map(([n, p]) => startSync(p.api, course, (s) => (states[n] = s)));
ok(await until(() => Object.values(states).filter((s) => s.phase === "live").length === 3), "all three are live");
ok(await until(() => prof.store.list("course_members").length === 2), "the instructor sees who joined");

const post = await ana.api.call("post", { course, item: reading, title: "Hm", body: "Why?", name: "Ana", anchor: { page: 1, rects: [[1, 2, 3, 4, 5]] } }); // prettier-ignore
const has = (s: CourseStore, id: string) => s.get("course_posts", id);
ok(await until(() => has(ben.store, post.id) && has(prof.store, post.id)), "a post reaches everybody, live");
ok(has(ben.store, post.id)?.anchor?.rects?.[0].join() === "1,2,3,4,5", "…with the place it is about");
ok(await until(() => ana.store.get("course_posts", post.id)?.sent_at), "…and only then counts as sent");
const reply = await prof.api.call("post", { course, parent: post.id, body: "Because.", name: "Prof" });
await prof.api.call("flagPost", { post: post.id, pinned: true, answer: reply.id });
ok(await until(() => has(ana.store, post.id)?.answer_id === reply.id && has(ana.store, post.id)?.pinned), "the instructor pins it and marks the answer"); // prettier-ignore
await ana.api.call("editPost", { post: post.id, title: "Hm", body: "Why, exactly?" });
ok(await until(() => has(ben.store, post.id)?.body === "Why, exactly?"), "an edit reaches the class");
ok(has(prof.store, post.id)?.pinned === true, "…and leaves the pin alone");
const rude = await ben.api.call("post", { course, body: "Rude", name: "Benny" });
ok(await until(() => has(prof.store, rude.id)?.author === "Benny"), "a changed name goes along with the next post");
await prof.api.call("removePost", { post: rude.id });
ok(await until(() => has(ben.store, rude.id)?.deleted_at && !has(ben.store, rude.id)?.body), "the instructor removes a post, for its author too"); // prettier-ignore

const q = ana.store.list("course_questions")[0].id;
await ana.api.call("answer", { item: task, question: q, answer: { choice: [1], typed: null } });
await ana.api.call("submit", { item: task, name: "Ana" });
const work = `${task}~${ana.user.id}`;
ok(await until(() => prof.store.get("course_submissions", work)), "handed-in work reaches the instructor");
ok(await until(() => ana.store.get("course_submissions", work)?.sent_at), "…and the student sees that it did");
await prof.api.call("setMark", { submission: work, feedback: "Well done" });
await prof.api.call("returnMarks", { submissions: [work] });
ok(await until(() => ana.store.get("course_marks", work)?.feedback === "Well done"), "marks come back to the student");
ok(ana.store.get("course_marks", work)?.keys?.[q]?.explanation === "THE-SECRET", "…now with the right answers");
ok(!ben.store.list("course_marks").length && !ben.store.list("course_submissions").length, "nobody else gets them");

const { id: extra } = await prof.api.call("saveItem", { course, item: { ...blank, name: "New one" } });
await prof.api.call("shareItems", { ids: [extra], shared: true });
await publishOnline(prof.api, course, () => undefined);
const about = await prof.api.call("post", { course, item: extra, body: "Read this next", name: "Prof" });
ok(await until(() => ana.store.get("course_items", extra) && has(ana.store, about.id)), "a new version arrives by itself, and a post about it too"); // prettier-ignore
const problems = Object.values(states).map((s) => s.problem?.message);
ok(
  problems.every((p) => !p),
  `nothing went wrong on the way${problems.filter(Boolean).join(" ")}`,
);
syncs.forEach((s) => s.stop());

{
  const late = await person("late");
  await joinOnline(late.api, card, "Late");
  ok(!!has(late.store, post.id) && !!late.store.get("courses", course)?.synced.posts, "someone who joins later gets the earlier posts with the course"); // prettier-ignore
  const again = memoryStore();
  const other = storeApi(again, prof.service);
  await adoptOnline(other, course);
  ok(again.list("course_questions")[0].answer?.correct === 1, "the instructor's other browser gets the right answers");
  await other.call("editCourse", { course, name: "Renamed", about: "", teacher: "Prof" });
  await publishOnline(other, course, () => undefined);
  ok(
    (await kindOf(publishOnline(prof.api, course, () => undefined))) === "other",
    "an older browser can't overwrite it",
  );
  // an answer that got lost on the way: the version is online, but this browser never heard
  const row = again.get("courses", course)!;
  again.put("courses", { ...row, revision: row.revision - 1 });
  ok((await kindOf(publishOnline(other, course, () => undefined))) === "allowed", "a try whose answer got lost doesn't block the next one"); // prettier-ignore
  await pullCourse(ana.api, course);
  ok(ana.store.get("courses", course)?.name === "Renamed", "students have the newest");
}

console.log("online: what the rules refuse");
{
  const no = async (what: string, p: Promise<unknown>) => {
    const r = await kindOf(p);
    ok(r === "permission-denied", `${what}${r === "permission-denied" ? "" : ` [${r}]`}`);
  };
  const yes = async (what: string, p: Promise<unknown>) => {
    const r = await kindOf(p);
    ok(r === "allowed", `${what}${r === "allowed" ? "" : ` [${r}]`}`);
  };
  await person("eve"); // an account, not in the course
  const [eve, bob, own] = await Promise.all(["eve", "ben", "prof"].map(intruder));
  const at = (db: fs.Firestore, ...path: string[]) => fs.doc(db, "courses", course, ...path);
  const list = (db: fs.Firestore, name: string) => fs.getDocs(fs.collection(db, "courses", course, name));
  const now = () => fs.serverTimestamp();
  const ben_ = ben.user.id;
  const newPost = (id: string, more: object = {}) => ({
    id,
    item_id: null,
    parent_id: null,
    title: "",
    body: "hi",
    author_id: ben_,
    author: "Benny",
    teacher: false,
    anchor: null,
    created_at: 1,
    updated_at: 1,
    deleted_at: null,
    pinned: false,
    answer_id: null,
    flags_at: 0,
    at: now(),
    ...more,
  });
  const revision = (await fs.getDoc(at(own))).data()!.revision as number;

  await no("a stranger reading the course", fs.getDoc(at(eve)));
  await no("a stranger reading its content", list(eve, "content"));
  await no("a stranger reading the discussion", list(eve, "posts"));
  await no("a stranger reading a PDF", fs.getDoc(at(eve, "files", pdf.hash)));
  await no("listing every code", fs.getDocs(fs.collection(eve, "codes")));
  await no("listing every course", fs.getDocs(fs.collection(eve, "courses")));
  await no("joining without the right code", fs.setDoc(at(eve, "members", (await eveId(eve))), { name: "Eve", code: "ZZZZZ", at: now() })); // prettier-ignore
  await no("joining somebody else", fs.setDoc(at(bob, "members", "someone"), { name: "X", code, at: now() }));
  await no("the instructor joining as a student", fs.setDoc(at(own, "members", prof.user.id), { name: "P", code, at: now() })); // prettier-ignore

  await yes("a member reads the content", list(bob, "content"));
  await no("a student reading the right answers", list(bob, "private"));
  await no("a student reading another's work", fs.getDoc(at(bob, "work", work)));
  await no("a student listing all work", list(bob, "work"));
  await no("a student reading another's marks", fs.getDoc(at(bob, "marks", work)));
  await no("a student listing all marks", list(bob, "marks"));
  await no("a student listing the members", list(bob, "members"));
  await no("a student changing the course", fs.setDoc(at(bob, "content", `${revision}-0`), { data: fs.Bytes.fromUint8Array(new Uint8Array(1)) })); // prettier-ignore
  await no("a student making themselves the owner", fs.updateDoc(at(bob), { owner: ben_, revision: revision + 1, at: now() })); // prettier-ignore
  await no("a student giving marks", fs.setDoc(at(bob, "marks", `${task}~${ben_}`), { item_id: task, student_id: ben_, data: "{}", returned_at: 1, updated_at: 1, at: now() })); // prettier-ignore
  await no("a student putting a file in", fs.setDoc(at(bob, "files", pdf.hash), { mime: "x", size: 1, parts: 1 }));
  await no("a student removing a member", fs.deleteDoc(at(bob, "members", ana.user.id)));

  await yes("a student posts", fs.setDoc(at(bob, "posts", "p1"), newPost("p1")));
  await no("posting as somebody else", fs.setDoc(at(bob, "posts", "p2"), newPost("p2", { author_id: ana.user.id })));
  await no("posting under another name", fs.setDoc(at(bob, "posts", "p2"), newPost("p2", { author: "Ana" })));
  await no("posting as the instructor", fs.setDoc(at(bob, "posts", "p2"), newPost("p2", { teacher: true })));
  await no("pinning one's own post", fs.updateDoc(at(bob, "posts", "p1"), { pinned: true, at: now() }));
  await no("turning a post into the instructor's", fs.updateDoc(at(bob, "posts", "p1"), { teacher: true, at: now() }));
  await no("a post that is far too long", fs.setDoc(at(bob, "posts", "p3"), newPost("p3", { body: "x".repeat(10_001) }))); // prettier-ignore
  await no("a made-up time", fs.setDoc(at(bob, "posts", "p3"), newPost("p3", { at: fs.Timestamp.fromMillis(1) })));
  await no("extra fields", fs.setDoc(at(bob, "posts", "p3"), newPost("p3", { html: "<script>" })));
  await no("changing another's post", fs.updateDoc(at(bob, "posts", post.id), { body: "changed", at: now() }));
  await no("removing another's post", fs.updateDoc(at(bob, "posts", post.id), { deleted_at: 1, body: "", title: "", at: now() })); // prettier-ignore
  await no("the instructor changing a student's words", fs.updateDoc(at(own, "posts", "p1"), { body: "I agree", at: now() })); // prettier-ignore
  await yes("a post is taken back", fs.updateDoc(at(bob, "posts", "p1"), { deleted_at: 5, body: "", at: now() }));
  await no("…and can't be brought back", fs.updateDoc(at(bob, "posts", "p1"), { deleted_at: null, at: now() }));

  const handIn = (student: string, more: object = {}) => ({ item_id: task, student_id: student, student: "Benny", answers: "{}", started_at: 1, submitted_at: 1, updated_at: 1, at: now(), ...more }); // prettier-ignore
  await yes("a student hands in", fs.setDoc(at(bob, "work", `${task}~${ben_}`), handIn(ben_)));
  await no("handing in for somebody else", fs.setDoc(at(bob, "work", `${task}~${ana.user.id}`), handIn(ana.user.id)));
  await no("handing in under another name", fs.setDoc(at(bob, "work", `${task}~${ben_}`), handIn(ben_, { student: "Ana" }))); // prettier-ignore
  const anaRaw = await intruder("ana");
  await no("changing work after it was marked", fs.setDoc(at(anaRaw, "work", work), handIn(ana.user.id, { student: "Ana" }))); // prettier-ignore

  await no("going back to an older version", fs.updateDoc(at(own), { revision: revision - 1, at: now() }));
  await no("taking over a code", fs.setDoc(fs.doc(eve, "codes", code), { id: "mine", code, name: "x", about: null, teacher: "x", owner_id: await eveId(eve) })); // prettier-ignore

  await prof.service.removeMember(course, ben_);
  await no("someone who was removed reading on", list(bob, "posts"));
  await no("…or posting", fs.setDoc(at(bob, "posts", "p9"), newPost("p9")));
  ok((await kindOf(pullCourse(ben.api, course))) === "denied", "…and the app says so");

  await prof.service.unpublish(course);
  ok((await ana.service.find(code)) === null, "a course taken offline can't be found");
  await no("…or read", list(anaRaw, "content"));
  const left = await fetch(`http://127.0.0.1:8080/v1/projects/demo-orbit/databases/(default)/documents/courses/${course}/posts`, { headers: { Authorization: "Bearer owner" } }); // prettier-ignore
  ok(!((await left.json()) as { documents?: unknown[] }).documents, "…and nothing of it is left behind");
  await prof.service.signOut();
  ok((await kindOf(prof.service.find(code))) === "signed-out", "signed out: nothing without signing in");
}
async function eveId(db: fs.Firestore) {
  return getAuth(db.app).currentUser!.uid;
}
void R;

console.log(results.failed ? `\n${results.failed} FAILED` : "\nALL OK");
process.exit(results.failed ? 1 : 0);
