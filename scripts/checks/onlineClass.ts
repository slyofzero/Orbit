// A whole class online, through what really runs: the browser's side (lib/courses/backendService.ts) talking to the
// backend (lib/courses/server/), and then everything the backend must refuse. `bun run check` runs it with a database in
// memory (scripts/checks/online.ts), `bun run firebase:test` with Firestore (scripts/firebase.ts).

import { backendService } from "@/lib/courses/backendService";
import type { SharedMark, SharedPost, SharedSubmission } from "@/lib/courses/file";
import { COURSE_WRITES as W, type ItemInput, type QuestionInput } from "@/lib/courses/logic";
import { storeApi } from "@/lib/courses/sampleApi";
import { accounts } from "@/lib/courses/server/accounts";
import { coursesBackend } from "@/lib/courses/server/api";
import type { Db } from "@/lib/courses/server/db";
import { memoryStore, type CourseStore } from "@/lib/courses/store";
import {
  adoptOnline,
  joinOnline,
  openFile,
  publishOnline,
  pullCourse,
  startSync,
  type SyncState,
} from "@/lib/courses/sync";
import { API_HEADER, COURSES_API } from "@/lib/courses/wire";
import { hashImage } from "@/lib/images";
import { ok } from "@/scripts/checks/helpers";

const TODAY = "2026-12-10";
const ctx = () => ({ now: Date.now(), today: TODAY });
const SECRET = "only for tests";
const COST = 1024; // passwords are quick here
const PASSWORD = "correct-horse";
const kindOf = (p: Promise<unknown>) =>
  p.then(
    () => "allowed",
    (e: { kind?: string }) => e.kind ?? "error",
  );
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

/** `patience`: how long something may take to arrive, in ms. A server remembers for 4 s that nothing is new. */
export async function onlineClass(real: Db, patience = 15_000) {
  const until = async (what: () => unknown) => {
    const end = Date.now() + patience;
    while (!what() && Date.now() < end) await new Promise((r) => setTimeout(r, 15));
    return !!what();
  };
  // remembers what was ever written, to see that nothing stays behind
  const touched = new Set<string>();
  const db: Db = {
    ...real,
    write: (writes) => (writes.forEach((w) => touched.add(w.path)), real.write(writes)),
    change: (work) =>
      real.change(async (get) => {
        const r = await work(get);
        r.writes.forEach((w) => touched.add(w.path));
        return r;
      }),
  };
  const run = Date.now().toString(36);
  const nameOf = (n: string) => `${n}-${run}`;
  // two servers, as on Vercel: neither may count on what the other remembers
  const servers = [0, 1].map(() => coursesBackend({ db, secret: SECRET, cost: COST }));
  let turn = 0;

  /** A browser: its cookies, and nothing else. */
  function browser() {
    const jar = new Map<string, string>();
    const fetch = async (url: string, init: RequestInit) => {
      const u = new URL(url, "https://orbit.test");
      const req = new Request(u, { method: init.method, body: init.body, headers: init.headers });
      const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      req.headers.set("cookie", cookie);
      const r = await servers[turn++ % 2](req, u.pathname.slice(COURSES_API.length));
      for (const c of r.headers.getSetCookie()) {
        const [, k, v] = /^([^=]+)=([^;]*)/.exec(c)!;
        if (/Max-Age=0/.test(c)) jar.delete(k);
        else jar.set(k, v);
      }
      return r;
    };
    // what a page's scripts can see: never the session
    const cookies = () =>
      [...jar]
        .filter(([k]) => k === "orbit_user")
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    const raw = async (action: string, body: unknown = {}, query = "") => {
      const r = await fetch(`${COURSES_API}${action}${query}`, {
        method: "POST",
        headers: { [API_HEADER]: "1" },
        body: body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
      });
      const bytes = r.headers.get("content-type")?.includes("json") ? await r.json() : await r.arrayBuffer();
      return { status: r.status, body: bytes as { kind?: string; message?: string } & Record<string, unknown> };
    };
    return { jar, fetch, raw, service: backendService({ fetch, cookies, soon: 40 }) };
  }
  async function person(name: string) {
    const store = memoryStore();
    store.setName(name);
    const b = browser();
    const { user, recovery } = await b.service.signIn({ username: nameOf(name), password: PASSWORD, create: true });
    return { ...b, store, user, recovery: recovery!, api: storeApi(store, b.service) };
  }

  const [prof, ana, ben] = await Promise.all(["prof", "ana", "ben"].map(person));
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
  ok(
    await until(() => ana.store.get("course_marks", work)?.feedback === "Well done"),
    "marks come back to the student",
  );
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
    ok(
      again.list("course_questions")[0].answer?.correct === 1,
      "the instructor's other browser gets the right answers",
    );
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

  // ------------------------------------------------------------------------------------------ what it must refuse
  {
    const no = async (what: string, p: Promise<{ status: number; body: { kind?: string } }>, kind = "denied") => {
      const r = await p;
      const good = r.status >= 400 && r.status < 500 && r.body?.kind === kind;
      ok(good, `refused: ${what}${good ? "" : ` [${r.status} ${r.body?.kind ?? ""}]`}`);
    };
    const yes = async (what: string, p: Promise<{ status: number; body: { message?: string } }>) => {
      const r = await p;
      ok(r.status === 200, `allowed: ${what}${r.status === 200 ? "" : ` [${r.status} ${r.body?.message}]`}`);
    };
    const [eve, out] = [await person("eve"), browser()];
    const at = `?course=${course}`;
    const part = `${at}&hash=${pdf.hash}&n=0`;
    const look = { at: 0, n: -1 };
    const newPost = (id: string, more: Partial<SharedPost> = {}): SharedPost => ({
      id,
      item_id: null,
      parent_id: null,
      title: "",
      body: "hi",
      author_id: ben.user.id,
      author: "Benny",
      teacher: false,
      anchor: null,
      created_at: 1,
      updated_at: 1,
      deleted_at: null,
      pinned: false,
      answer_id: null,
      flags_at: 0,
      ...more,
    });
    const post_ = (who: typeof ben, p: object) => who.raw("sendPosts", { course, posts: [p] });
    const kept = async (id: string) => (await db.get([`courses/${course}/posts/${id}`]))[0]!;

    await no("anything without signing in", out.raw("find", { code }), "signed-out");
    await no("reading without signing in", out.raw("load", {}, at), "signed-out");
    const forged = ana.jar.get("orbit_session")!.split(".");
    out.jar.set("orbit_session", [prof.user.id, ...forged.slice(1)].join("."));
    await no("a sign-in note with another name on it", out.raw("find", { code }), "signed-out");
    ok(!/session/.test(document_(ana)), "the page's scripts can't see the sign-in note");
    const bare = new Request(`https://orbit.test${COURSES_API}find`, { method: "POST", body: "{}" });
    bare.headers.set("cookie", `orbit_session=${ana.jar.get("orbit_session")}`);
    ok((await servers[0](bare, "find")).status === 400, "refused: a request another website could make");

    for (const [what, action, body] of [
      ["reading the course", "load", {}],
      ["listening to it", "sync", { course, posts: look }],
      ["listing its files", "files", { course }],
      ["posting", "sendPosts", { course, posts: [newPost("e1", { author_id: eve.user.id })] }],
    ] as const)
      await no(`a stranger ${what}`, eve.raw(action, body, at));
    await no("a stranger reading a PDF", eve.raw("getPart", {}, part));
    await no("joining without the right letters", eve.raw("join", { course, code: "ZZZZZ", name: "Eve" }));
    await no("the instructor joining as a student", prof.raw("join", { course, code, name: "P" }));

    await yes("a member reads the course", ben.raw("load", {}, at));
    await no("a student reading the right answers", ben.raw("loadKeys", {}, at));
    await no("a student reading everybody's work", ben.raw("sync", { course, work: look }));
    const own = await ben.raw("sync", { course, marks: look });
    ok(!(own.body.marks as { rows: SharedMark[] }).rows.length, "a student asking for marks gets only their own");
    await no("a student listing the members", ben.raw("members", { course }));
    await no("a student removing a member", ben.raw("removeMember", { course, member: ana.user.id }));
    await no("a student putting a file in", ben.raw("putPart", new Uint8Array(9), part));
    await no("a student removing a file", ben.raw("fileRemove", { course, hash: pdf.hash }));
    await no("a student taking the course offline", ben.raw("unpublish", { course }));
    const mark = { item_id: task, student_id: ben.user.id, marks: {}, feedback: "A+", keys: null, returned_at: 1, updated_at: 1 }; // prettier-ignore
    await no("a student giving marks", ben.raw("sendMarks", { course, marks: [mark] }));
    ok((await kindOf(ben.service.publish({ ...(await prof.service.load(course)).file, revision: 99 }, {}, 0))) === "denied", "refused: a student changing the course"); // prettier-ignore
    const { file: theirs } = await ben.service.load(course);
    const taken = { ...theirs, revision: 99, course: { ...theirs.course, owner_id: ben.user.id } };
    ok((await kindOf(ben.service.publish(taken, {}, 0))) === "denied", "refused: …or making it theirs");
    const other = { ...taken, course: { ...taken.course, id: "c_mine" } };
    ok((await kindOf(ben.service.publish(other, {}, 0))) === "denied", "refused: taking over a course's letters");

    await yes("a student posts", post_(ben, newPost("p1")));
    await no("posting as somebody else", post_(ben, newPost("p2", { author_id: ana.user.id, author: "Ana" })));
    await no("posting as the instructor", post_(ben, newPost("p2", { teacher: true })));
    await yes("a student asks to be pinned", post_(ben, newPost("p1", { pinned: true, flags_at: 5 })));
    ok((await kept("p1")).pinned === false, "…and isn't");
    await no("a post that is far too long", post_(ben, newPost("p3", { body: "x".repeat(10_001) })), "other");
    await yes("a post with something extra in it", post_(ben, { ...newPost("p3"), html: "<script>" }));
    ok(!("html" in (await kept("p3"))), "…which is left out");
    await no("changing another's post", post_(ben, { ...newPost(post.id), author_id: ana.user.id, updated_at: 9e12 }));
    await no("taking another's post over", post_(ben, newPost(post.id, { updated_at: 9e12 })));
    await yes(
      "the instructor sends a student's post",
      post_(prof, newPost("p1", { body: "I agree", updated_at: 9e12 })),
    );
    ok((await kept("p1")).body === "hi", "…but can't change its words");
    await yes("a post is taken back", post_(ben, newPost("p1", { deleted_at: 5, body: "still here", updated_at: 5 })));
    ok((await kept("p1")).body === "", "…and its words are gone");
    await yes("it is sent again", post_(ben, newPost("p1", { updated_at: 9e12 })));
    ok((await kept("p1")).deleted_at === 5, "…and doesn't come back");

    const handIn = (student: string, more: Partial<SharedSubmission> = {}) => ({ item_id: task, student_id: student, student: "Benny", answers: {}, started_at: 1, submitted_at: 1, updated_at: 2, ...more }); // prettier-ignore
    await yes("a student hands in", ben.raw("sendWork", { course, work: [handIn(ben.user.id)] }));
    await no("handing in for somebody else", ben.raw("sendWork", { course, work: [handIn(ana.user.id)] }));
    await yes("an older copy of the work", ben.raw("sendWork", { course, work: [handIn(ben.user.id, { updated_at: 1 })] })); // prettier-ignore
    const now_ = (await db.get([`courses/${course}/work/${task}~${ben.user.id}`]))[0]!;
    ok(now_.updated_at === 2, "…doesn't take the newer one's place");
    await no("changing work after it was marked", ana.raw("sendWork", { course, work: [handIn(ana.user.id, { updated_at: 9e12 })] })); // prettier-ignore

    const old = (await prof.service.load(course)).file;
    ok(
      (await kindOf(prof.service.publish(old, {}, 0))) === "denied",
      "refused: the same or an older version of a course",
    );
    await no("something that isn't a course", prof.raw("publish", new Uint8Array(50)), "other");
    await no("too many things at once", ben.raw("sendPosts", { course, posts: Array.from({ length: 51 }, (_, i) => newPost(`m${i}`)) }), "other"); // prettier-ignore
    await no("something nobody knows", ben.raw("constructor", {}), "other");
    await no("a path in place of a course", ben.raw("sync", { course: "../users", posts: look }), "gone");

    // a long discussion comes in several pages, without a gap
    const many = Array.from({ length: 130 }, (_, i) => newPost(`many-${i}`, { body: `${i}` }));
    await ben.service.sendPosts(course, many);
    const got = new Set<string>();
    let next: object = look;
    let pages = 0;
    for (; pages < 9; pages++) {
      const p = (await ana.raw("sync", { course, posts: next })).body.posts as {
        rows: SharedPost[];
        more?: { at: number; id: string };
      };
      p.rows.forEach((r) => got.add(r.id));
      if (!p.more) break;
      next = { ...p.more, n: -1 };
    }
    ok(pages > 0 && many.every((p) => got.has(p.id)), "a long discussion arrives in pages, all of it");
    const n = (await db.get([`courses/${course}`]))[0]!.n_posts as number;
    await new Promise((r) => setTimeout(r, 0));
    let reads = 0;
    const counted: Db = {
      ...db,
      get: (p) => ((reads += p.length), db.get(p)),
      find: (c, h) => (reads++, db.find(c, h)),
    };
    const quiet = coursesBackend({ db: counted, secret: SECRET, cost: COST });
    const ask = () => {
      const req = new Request(`https://orbit.test${COURSES_API}sync`, { method: "POST", headers: { [API_HEADER]: "1" }, body: JSON.stringify({ course, posts: { at: Date.now(), n } }) }); // prettier-ignore
      req.headers.set("cookie", `orbit_session=${ana.jar.get("orbit_session")}`);
      return quiet(req, "sync");
    };
    for (let i = 0; i < 20; i++) await ask();
    ok(reads === 3, `asking 20 times when nothing is new costs 3 reads, not 60 [${reads}]`);

    // accounts
    const dup = browser();
    ok((await kindOf(dup.service.signIn({ username: nameOf("ana"), password: PASSWORD, create: true }))) === "other", "refused: a username that is taken"); // prettier-ignore
    ok((await kindOf(dup.service.signIn({ username: "a b", password: PASSWORD, create: true }))) === "other", "refused: a username with a space"); // prettier-ignore
    ok((await kindOf(dup.service.signIn({ username: nameOf("zed"), password: "short", create: true }))) === "other", "refused: a short password"); // prettier-ignore
    ok((await kindOf(dup.service.signIn({ username: nameOf("ana"), password: "wrong-horse", create: false }))) === "other", "refused: a wrong password"); // prettier-ignore
    ok(!dup.service.user(), "…and nobody is signed in");
    await dup.service.signIn({ username: nameOf("Ana").toUpperCase(), password: PASSWORD, create: false });
    ok(dup.service.user()?.id === ana.user.id, "signing in on another browser, in capitals too");
    const user = (await db.get([`users/${ana.user.id}`]))[0]!;
    ok(!JSON.stringify(user).includes(PASSWORD) && !JSON.stringify(user).includes(ana.recovery), "neither the password nor the recovery code is kept readable"); // prettier-ignore
    ok((await kindOf(dup.service.recover({ username: nameOf("ana"), code: "AAAA-AAAA-AAAA-AAAA-AAAA", password: "new-password" }))) === "other", "refused: a wrong recovery code"); // prettier-ignore
    const again_ = await dup.service.recover({ username: nameOf("ana"), code: ana.recovery.toLowerCase(), password: "new-password" }); // prettier-ignore
    ok(again_.user.id === ana.user.id && again_.recovery !== ana.recovery, "the recovery code gives a new password, and a new code"); // prettier-ignore
    ok((await kindOf(dup.service.recover({ username: nameOf("ana"), code: ana.recovery, password: "new-password" }))) === "other", "refused: the same recovery code twice"); // prettier-ignore
    const later = coursesBackend({ db, secret: SECRET, cost: COST });
    const stale = new Request(`https://orbit.test${COURSES_API}find`, { method: "POST", headers: { [API_HEADER]: "1" }, body: "{}" }); // prettier-ignore
    stale.headers.set("cookie", `orbit_session=${ana.jar.get("orbit_session")}`);
    ok((await later(stale, "find")).status === 401, "a new password signs the other browsers out");
    ok((await kindOf(browser().service.signIn({ username: nameOf("ana"), password: PASSWORD, create: false }))) === "other", "refused: the old password"); // prettier-ignore
    const renewed = await accounts(db, SECRET, Date.now, COST).renew(nameOf("ana"));
    ok((await kindOf(dup.service.recover({ username: nameOf("ana"), code: renewed!, password: PASSWORD }))) === "allowed", "whoever runs this Orbit can give out a new code"); // prettier-ignore
    const guess = browser();
    const said: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await guess.raw("signIn", { username: nameOf("eve"), password: `guess-${i}` });
      said.push(r.body.message ?? "");
    }
    ok(/go together/.test(said[0]) && /Too many/.test(said[11]), "guessing a password is stopped after a few tries");

    // the end
    await prof.service.removeMember(course, ben.user.id);
    ok((await kindOf(pullCourse(ben.api, course))) === "denied", "someone who was removed can't read on");
    await no("…or post", post_(ben, newPost("p9")));
    await prof.service.unpublish(course);
    ok((await dup.service.find(code)) === null, "a course taken offline can't be found");
    ok((await kindOf(dup.service.load(course))) === "gone", "…or read");
    const inCourse = [...touched].filter((p) => p.startsWith("courses/") || p.startsWith("codes/"));
    const left = (await db.get(inCourse)).filter(Boolean).length;
    ok(inCourse.length > 150 && !left, `…and nothing of it is left behind${left ? ` [${left}]` : ""}`);
    await prof.service.signOut();
    ok((await kindOf(prof.service.find(code))) === "signed-out", "signed out: nothing without signing in");
    ok(!prof.jar.size, "…and the browser has forgotten it");
  }

  // the test's own accounts
  const rest = [...touched];
  for (let i = 0; i < rest.length; i += 300)
    await real.write(rest.slice(i, i + 300).map((path) => ({ path, remove: true as const })));
}
const document_ = (b: { jar: Map<string, string>; service: { user(): unknown } }) => JSON.stringify(b.service.user());
