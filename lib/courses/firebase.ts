// Online courses on Firebase's free plan: Authentication and Firestore, nothing else (no Storage, no Functions: both
// need a billing account). What is kept where, and who may touch it: firestore.rules. Setting it up:
// docs/FIREBASE_SETUP.md. Tests against the emulators: `bun run firebase:test`.
//
// The free plan counts reads and writes per day, so:
//   * a course goes up packed (gzip, in pieces under Firestore's 1 MiB a document): opening a new version is 2 or 3
//     reads however much is in it, and it brings the class's posts so far along;
//   * listeners ask only for what is newer than the last thing seen, and run only while the course is open;
//   * a PDF is fetched once, then this browser keeps it.
// Firestore's own offline queue isn't used: the browser database is the queue (lib/courses/sync.ts), so a thing is
// called sent only when the server said yes. The SDK is loaded when the first page of Courses opens.

import type { User } from "firebase/auth";
import type { DocumentData, DocumentReference, FirestoreError, Query, QuerySnapshot } from "firebase/firestore";
import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import {
  Check,
  fileProblem,
  readCard,
  readCourseJson,
  readKeys,
  readMark,
  readPost,
  readSubmission,
  type CourseFile,
  type SharedMark,
  type SharedPost,
  type SharedSubmission,
} from "@/lib/courses/file";
import type { FirebaseConfig } from "@/lib/courses/firebaseConfig";
import { COURSE_LIMITS as L, isId } from "@/lib/courses/rules";
import {
  OnlineError,
  onlineError,
  type Batch,
  type CourseFileStore,
  type CourseService,
  type CourseUser,
  type Failed,
  type OnlineProblem,
  type Stop,
} from "@/lib/courses/service";

/** Under 1 MiB with room for the document's name and fields. */
const PIECE = 900_000;
/** One write takes 10 MiB at most. */
const MAX_PACKED = 9_000_000;
const MAX_UNPACKED = 60_000_000;
const PER_BATCH = 400;
/** Two writes of the same moment can show up in the other order: ask again for the last few seconds. */
const OVERLAP = 5_000;
const PATIENCE = 30_000;

async function load(config: FirebaseConfig, name: string) {
  const [app, auth, store] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
    import("firebase/firestore"),
  ]);
  const a = app.initializeApp(
    { apiKey: config.apiKey, authDomain: config.authDomain, projectId: config.projectId, appId: config.appId },
    name,
  );
  const db = store.initializeFirestore(a, {});
  const au = auth.getAuth(a);
  if (config.emulator) {
    store.connectFirestoreEmulator(db, config.emulator, 8080);
    auth.connectAuthEmulator(au, `http://${config.emulator}:9099`, { disableWarnings: true });
  }
  return { auth, au, store, db };
}
type Sdk = Awaited<ReturnType<typeof load>>;

const PROBLEMS: Record<string, OnlineProblem> = {
  "permission-denied": "denied",
  "resource-exhausted": "quota",
  unavailable: "offline",
  "deadline-exceeded": "offline",
  unauthenticated: "signed-out",
  "not-found": "gone",
  "auth/network-request-failed": "offline",
};
const SIGN_IN: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't go together. Check both, or press Forgot the password.",
  "auth/wrong-password": "That email and password don't go together. Check both, or press Forgot the password.",
  "auth/user-not-found": "There is no account with that email. Press I'm new here to make one.",
  "auth/email-already-in-use": "That email has an account already. Press I have an account.",
  "auth/invalid-email": "That isn't an email address.",
  "auth/weak-password": "Choose a longer password.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/popup-blocked": "The browser blocked the sign-in window. Allow pop-ups for this site and try again.",
  "auth/popup-closed-by-user": "The sign-in window was closed before it was done.",
  "auth/cancelled-popup-request": "The sign-in window was closed before it was done.",
  "auth/operation-not-allowed": "This way to sign in isn't turned on for this Orbit. Try the other one.",
  "auth/unauthorized-domain":
    "This address isn't allowed to sign in yet. Whoever runs this Orbit has to add it to the Firebase project.",
  "auth/user-disabled": "This account was turned off.",
};
function problem(e: unknown): OnlineError {
  if (e instanceof OnlineError) return e;
  const code = String((e as { code?: unknown } | null)?.code ?? "").replace(/^firestore\//, "");
  if (SIGN_IN[code]) return onlineError("other", SIGN_IN[code]);
  return onlineError(PROBLEMS[code] ?? "other");
}
/** Without internet a write waits for ever: say so instead. Arriving late does no harm, everything can be sent twice. */
async function soon<T>(work: () => Promise<T>, patience = PATIENCE): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw onlineError("offline");
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, no) => (t = setTimeout(() => no(onlineError("offline")), patience))),
    ]);
  } catch (e) {
    throw problem(e);
  } finally {
    clearTimeout(t);
  }
}

const pack = (value: unknown): Uint8Array[] => {
  const b = gzipSync(strToU8(JSON.stringify(value)));
  if (b.length > MAX_PACKED)
    throw onlineError("other", "This course holds too much text to go online. Split it into two courses.");
  const out: Uint8Array[] = [];
  for (let i = 0; i < b.length; i += PIECE) out.push(b.subarray(i, i + PIECE));
  return out;
};
function unpack(pieces: Uint8Array[]): unknown {
  const size = pieces.reduce((n, p) => n + p.length, 0);
  const b = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) {
    b.set(p, at);
    at += p.length;
  }
  // the last four bytes of a gzip say how much comes out
  if (size < 18 || new DataView(b.buffer).getUint32(size - 4, true) > MAX_UNPACKED) throw onlineError("gone");
  return JSON.parse(strFromU8(gunzipSync(b)));
}
const parse = (v: unknown): unknown => {
  try {
    return typeof v === "string" ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};
/** One row, checked like a row of a file. A bad one is left out: it must not hold up the good ones. */
function checked<T>(read: (c: Check, v: unknown, w: string) => T, v: unknown): T | null {
  const c = new Check();
  const row = read(c, v, "row");
  return c.errors.length ? null : row;
}
const userOf = (u: User | null): CourseUser | null =>
  u && { id: u.uid, name: (u.displayName || u.email?.split("@")[0] || "").slice(0, L.person), email: u.email };

export function firebaseService(config: FirebaseConfig, name = "orbit-courses"): CourseService {
  let sdk: Promise<Sdk> | null = null;
  const open = () => (sdk ??= load(config, name));
  let user: CourseUser | null = null;
  const watchers = new Set<(u: CourseUser | null) => void>();
  let following: Promise<void> | null = null;
  /** Resolves once it is known who is signed in from last time. */
  const follow = () =>
    (following ??= open().then(
      ({ auth, au }) =>
        new Promise<void>((known) => {
          auth.onAuthStateChanged(au, (u) => {
            const next = userOf(u);
            if (next?.id !== user?.id || next?.name !== user?.name) {
              user = next;
              for (const fn of watchers) fn(user);
            }
            known();
          });
        }),
    ));

  const who = async () => {
    await follow();
    if (!user) throw onlineError("signed-out");
    return user;
  };
  /** Runs `work` signed in, with the course's place online. */
  const at = <T>(course: string, work: (s: Sdk, ref: DocumentReference, me: CourseUser) => Promise<T>) =>
    soon(async () => {
      if (!isId(course)) throw onlineError("gone");
      const me = await who();
      const s = await open();
      return work(s, s.store.doc(s.db, "courses", course), me);
    });

  /** Firestore answers from what it remembers first, and goes on doing so without internet. This tells the two apart:
   *  `up` runs when the server itself has answered, `failed` when the line is gone (or never came). */
  function line(up: () => void, failed: Failed) {
    let on = false;
    const lost = () => failed(onlineError("offline"));
    const first = setTimeout(lost, 12_000);
    return {
      heard(fromCache: boolean) {
        if (fromCache) {
          if (on) lost();
          on = false;
        } else if (!on) {
          on = true;
          clearTimeout(first);
          up();
        }
      },
      end: () => clearTimeout(first),
    };
  }

  /** Listens to a query. The first answer comes even when there is nothing new. */
  function watch<T>(
    course: string,
    query: (s: Sdk, ref: DocumentReference, me: CourseUser) => Query,
    since: number,
    read: (d: DocumentData, id: string) => T | null,
    fn: Batch<T>,
    failed: Failed,
  ): Stop {
    let live = true;
    let stop: Stop = () => undefined;
    let last = since;
    const l = line(() => fn([], last), failed);
    void (async () => {
      const me = await who();
      const s = await open();
      if (!live) return;
      stop = s.store.onSnapshot(
        query(s, s.store.doc(s.db, "courses", course), me),
        { includeMetadataChanges: true },
        (snap: QuerySnapshot) => {
          const rows: T[] = [];
          for (const c of snap.docChanges()) {
            // our own write, not confirmed yet: it comes again when it is
            if (c.type === "removed" || c.doc.metadata.hasPendingWrites) continue;
            const d = c.doc.data();
            const when = (d.at as { toMillis?(): number } | null)?.toMillis?.() ?? 0;
            last = Math.max(last, when);
            const row = read(d, c.doc.id);
            if (row) rows.push(row);
          }
          if (rows.length) fn(rows, last);
          l.heard(snap.metadata.fromCache);
        },
        (e: FirestoreError) => void (live && failed(problem(e))),
      );
    })().catch((e) => live && failed(problem(e)));
    return () => {
      live = false;
      l.end();
      stop();
    };
  }
  const newer = (s: Sdk, since: number) =>
    s.store.where("at", ">", s.store.Timestamp.fromMillis(Math.max(0, since - OVERLAP)));

  const names = new Map<string, string>(); // course → the name this account has there
  /** A student writes under the name they are a member with (firestore.rules): change that first when it changed. */
  async function inMyName(s: Sdk, ref: DocumentReference, me: CourseUser, name: string) {
    const doc = s.store.doc(ref, "members", me.id);
    let known = names.get(`${ref.id} ${me.id}`);
    if (known === undefined) {
      const m = await s.store.getDoc(doc);
      if (!m.exists()) throw onlineError("denied");
      known = m.data().name as string;
    }
    if (known !== name) await s.store.updateDoc(doc, { name, at: s.store.serverTimestamp() });
    names.set(`${ref.id} ${me.id}`, name);
  }

  /** Deletes every document of a query, a batch at a time. */
  async function clear(s: Sdk, ref: ReturnType<Sdk["store"]["collection"]>) {
    for (;;) {
      const some = await s.store.getDocs(s.store.query(ref, s.store.limit(PER_BATCH)));
      if (some.empty) return;
      const b = s.store.writeBatch(s.db);
      some.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  }

  const files: CourseFileStore = {
    put: (course, f, progress) =>
      soon(async () => {
        await who();
        const s = await open();
        const ref = s.store.doc(s.db, "courses", course, "files", f.hash);
        const parts = Math.ceil(f.bytes.length / PIECE);
        for (let i = 0; i < parts; i++) {
          const data = s.store.Bytes.fromUint8Array(f.bytes.slice(i * PIECE, (i + 1) * PIECE));
          await soon(() => s.store.setDoc(s.store.doc(ref, "parts", String(i)), { data }), 60_000);
          progress?.((i + 1) / parts);
        }
        // last: a file that shows up in the list is there whole
        await s.store.setDoc(ref, { mime: f.mime, size: f.bytes.length, parts });
      }, 20 * 60_000),
    get: (course, hash, progress) =>
      soon(async () => {
        await who();
        const s = await open();
        const ref = s.store.doc(s.db, "courses", course, "files", hash);
        const head = await s.store.getDoc(ref);
        const gone = onlineError("gone", "This file isn't online. Ask your instructor to share the course again.");
        if (!head.exists()) throw gone;
        const { mime, parts } = head.data() as { mime: string; parts: number };
        const got: Uint8Array[] = [];
        for (let i = 0; i < parts; i += 4) {
          const some = await Promise.all(
            Array.from({ length: Math.min(4, parts - i) }, (_, k) =>
              s.store.getDoc(s.store.doc(ref, "parts", String(i + k))),
            ),
          );
          for (const d of some) {
            if (!d.exists()) throw gone;
            got.push((d.data().data as { toUint8Array(): Uint8Array }).toUint8Array());
          }
          progress?.(got.length / parts);
        }
        const bytes = new Uint8Array(got.reduce((n, p) => n + p.length, 0));
        got.reduce((n, p) => (bytes.set(p, n), n + p.length), 0);
        const { hashImage } = await import("@/lib/images");
        const bad = fileProblem(mime, bytes);
        if (bad || (await hashImage(bytes)) !== hash) throw onlineError("gone", bad ?? "This file arrived damaged.");
        return { hash, mime, bytes };
      }, 10 * 60_000),
    list: (course) =>
      at(course, async (s, ref) =>
        (await s.store.getDocs(s.store.collection(ref, "files"))).docs.map((d) => ({
          hash: d.id,
          size: d.data().size as number,
        })),
      ),
    remove: (course, hash) =>
      at(course, async (s, ref) => {
        const f = s.store.doc(ref, "files", hash);
        await s.store.deleteDoc(f);
        await clear(s, s.store.collection(f, "parts"));
      }),
  };

  return {
    kind: "firebase",
    user: () => user,
    onUser(fn) {
      watchers.add(fn);
      fn(user);
      void follow().catch(() => undefined); // offline before the SDK came: tried again by the next call
      return () => void watchers.delete(fn);
    },
    signIn: async (how) => {
      try {
        const { auth, au } = await open();
        await follow();
        const { user: u } =
          how.with === "google"
            ? await auth.signInWithPopup(au, new auth.GoogleAuthProvider())
            : how.create
              ? await auth.createUserWithEmailAndPassword(au, how.email, how.password)
              : await auth.signInWithEmailAndPassword(au, how.email, how.password);
        return userOf(u)!;
      } catch (e) {
        throw problem(e);
      }
    },
    resetPassword: (email) => soon(async () => (await open()).auth.sendPasswordResetEmail((await open()).au, email)),
    signOut: async () => (await open()).auth.signOut((await open()).au),

    find: (code) =>
      soon(async () => {
        await who();
        const s = await open();
        const d = await s.store.getDoc(s.store.doc(s.db, "codes", code));
        return d.exists() ? checked(readCard, d.data()) : null;
      }),
    join: (card, name) =>
      at(card.id, async (s, ref, me) => {
        await s.store.setDoc(s.store.doc(ref, "members", me.id), {
          name,
          code: card.code,
          at: s.store.serverTimestamp(),
        });
        names.set(`${ref.id} ${me.id}`, name);
      }),
    leave: (course) =>
      at(course, async (s, ref, me) => {
        await s.store.deleteDoc(s.store.doc(ref, "members", me.id));
        names.delete(`${ref.id} ${me.id}`);
      }),

    load: (course) =>
      at(course, async (s, ref) => {
        // a new version may take the place of this one while its pieces are read: then once more
        for (let i = 0; i < 3; i++) {
          const head = await s.store.getDoc(ref);
          if (!head.exists()) throw onlineError("gone");
          const { revision, chunks, posts_at } = head.data() as Record<string, number>;
          const got = await Promise.all(
            Array.from({ length: Math.min(chunks, 12) }, (_, n) =>
              s.store.getDoc(s.store.doc(ref, "content", `${revision}-${n}`)),
            ),
          );
          if (got.some((d) => !d.exists())) continue;
          const r = readCourseJson(
            unpack(got.map((d) => (d.data()!.data as { toUint8Array(): Uint8Array }).toUint8Array())),
          );
          if (r.file?.format !== "orbit-course" || r.file.course.id !== course)
            throw onlineError(
              "other",
              `The online course can't be read: ${r.errors[0] ?? "it belongs to another one"}`,
            );
          return { file: r.file, postsAt: posts_at };
        }
        throw onlineError("other", "The course is changing right now. Try again in a moment.");
      }),
    loadKeys: (course) =>
      at(course, async (s, ref) => {
        const head = await s.store.getDoc(ref);
        if (!head.exists()) throw onlineError("gone");
        const { revision, key_chunks } = head.data() as Record<string, number>;
        if (!key_chunks) return {};
        const got = await Promise.all(
          Array.from({ length: Math.min(key_chunks, 12) }, (_, n) =>
            s.store.getDoc(s.store.doc(ref, "private", `${revision}-${n}`)),
          ),
        );
        return (
          checked(
            (c, v, w) => readKeys(c, v, w, L.items * 20), // the whole course's
            unpack(got.map((d) => (d.data()!.data as { toUint8Array(): Uint8Array }).toUint8Array())),
          ) ?? {}
        );
      }),
    publish: (file: CourseFile, keys, postsAt) =>
      at(file.course.id, async (s, ref) => {
        const old = await s.store.getDoc(ref).catch((e: unknown) => {
          // a course that isn't there yet can't be read by anybody
          if (problem(e).kind === "denied") return null;
          throw e;
        });
        // the empty course that files go into is there already: an earlier try got this far
        if (file.revision === 0 && old?.exists()) return;
        const [content, hidden] = [pack(file), Object.keys(keys).length ? pack(keys) : []];
        const b = s.store.writeBatch(s.db);
        b.set(ref, {
          owner: file.course.owner_id,
          code: file.course.code,
          revision: file.revision,
          chunks: content.length,
          key_chunks: hidden.length,
          posts_at: postsAt,
          at: s.store.serverTimestamp(),
        });
        b.set(s.store.doc(s.db, "codes", file.course.code), { ...file.course });
        content.forEach((data, n) =>
          b.set(s.store.doc(ref, "content", `${file.revision}-${n}`), { data: s.store.Bytes.fromUint8Array(data) }),
        );
        hidden.forEach((data, n) =>
          b.set(s.store.doc(ref, "private", `${file.revision}-${n}`), { data: s.store.Bytes.fromUint8Array(data) }),
        );
        const was = old?.exists() ? (old.data() as Record<string, number>) : null;
        if (was && was.revision !== file.revision) {
          for (let n = 0; n < was.chunks; n++) b.delete(s.store.doc(ref, "content", `${was.revision}-${n}`));
          for (let n = 0; n < was.key_chunks; n++) b.delete(s.store.doc(ref, "private", `${was.revision}-${n}`));
        }
        await b.commit(); // all of it, or nothing
      }),
    unpublish: (course) =>
      soon(async () => {
        await who();
        const s = await open();
        const ref = s.store.doc(s.db, "courses", course);
        const head = await s.store.getDoc(ref);
        if (!head.exists()) return;
        // nobody new comes in; the course itself goes last, because it says whose all of this is
        await s.store.deleteDoc(s.store.doc(s.db, "codes", head.data().code as string));
        for (const f of (await s.store.getDocs(s.store.collection(ref, "files"))).docs)
          await clear(s, s.store.collection(f.ref, "parts"));
        for (const t of ["files", "members", "posts", "work", "marks", "content", "private"])
          await clear(s, s.store.collection(ref, t));
        await s.store.deleteDoc(ref);
      }, 10 * 60_000),
    removeMember: (course, member) => at(course, (s, ref) => s.store.deleteDoc(s.store.doc(ref, "members", member))),

    watchRevision(course, fn, failed) {
      let live = true;
      let stop: Stop = () => undefined;
      let last = -1;
      let up = false;
      const l = line(
        () => {
          up = true;
          if (last >= 0) fn(last);
        },
        (e) => {
          up = false;
          failed(e);
        },
      );
      void (async () => {
        await who();
        const s = await open();
        if (!live) return;
        stop = s.store.onSnapshot(
          s.store.doc(s.db, "courses", course),
          { includeMetadataChanges: true },
          (d) => {
            if (d.metadata.hasPendingWrites) return;
            const next = d.exists() ? (d.data().revision as number) : -1;
            if (next < 0 && !d.metadata.fromCache) return failed(onlineError("gone"));
            const changed = next !== last;
            last = next;
            const before = up;
            l.heard(d.metadata.fromCache);
            if (changed && before && up && next >= 0) fn(next);
          },
          (e) => live && failed(problem(e)),
        );
      })().catch((e) => live && failed(problem(e)));
      return () => {
        live = false;
        l.end();
        stop();
      };
    },
    watchPosts: (course, since, fn, failed) =>
      watch<SharedPost>(
        course,
        (s, ref) => s.store.query(s.store.collection(ref, "posts"), newer(s, since), s.store.orderBy("at")),
        since,
        (d) => checked(readPost, { ...d, anchor: parse(d.anchor) }),
        fn,
        failed,
      ),
    watchWork: (course, since, fn, failed) =>
      watch<SharedSubmission>(
        course,
        (s, ref) => s.store.query(s.store.collection(ref, "work"), newer(s, since), s.store.orderBy("at")),
        since,
        (d) => checked(readSubmission, { ...d, answers: parse(d.answers) }),
        fn,
        failed,
      ),
    watchMarks: (course, since, fn, failed) =>
      watch<SharedMark>(
        course,
        (s, ref, me) =>
          s.store.query(
            s.store.collection(ref, "marks"),
            s.store.where("student_id", "==", me.id),
            newer(s, since),
            s.store.orderBy("at"),
          ),
        since,
        (d) => checked(readMark, { ...(parse(d.data) as object), ...d }),
        fn,
        failed,
      ),
    members: (course) =>
      at(course, async (s, ref) =>
        (await s.store.getDocs(s.store.query(s.store.collection(ref, "members"), s.store.limit(L.students)))).docs.map(
          (d) => ({ id: d.id, name: String(d.data().name).slice(0, L.person) }),
        ),
      ),

    sendPosts: (course, posts) =>
      at(course, async (s, ref, me) => {
        const mine = posts.filter((p) => p.author_id === me.id && !p.teacher);
        if (mine.length) await inMyName(s, ref, me, mine[mine.length - 1].author);
        for (const p of posts)
          await s.store.runTransaction(s.db, async (t) => {
            const doc = s.store.doc(ref, "posts", p.id);
            const old = await t.get(doc);
            const when = { at: s.store.serverTimestamp() };
            const words = {
              title: p.title,
              body: p.body,
              anchor: p.anchor && JSON.stringify(p.anchor),
              updated_at: p.updated_at,
              deleted_at: p.deleted_at,
            };
            if (!old.exists()) {
              const author = p.teacher ? p.author : names.get(`${ref.id} ${me.id}`)!;
              t.set(doc, { ...p, ...words, ...when, author, pinned: p.teacher && p.pinned });
              return;
            }
            const was = old.data() as SharedPost;
            const change: Record<string, unknown> = {};
            // only what this account may change, and only when it is newer than what is there
            const own = p.author_id === me.id;
            const removed = p.deleted_at !== null && was.deleted_at === null;
            if (removed || (own && p.updated_at > was.updated_at && was.deleted_at === null))
              Object.assign(change, words);
            if (p.flags_at > was.flags_at && (own || !removed)) {
              change.answer_id = p.answer_id;
              change.flags_at = p.flags_at;
              if (p.pinned !== was.pinned && !(own && !p.teacher)) change.pinned = p.pinned;
            }
            if (Object.keys(change).length) t.update(doc, { ...change, ...when });
          });
      }),
    sendWork: (course, work) =>
      at(course, async (s, ref, me) => {
        for (const w of work) {
          await inMyName(s, ref, me, w.student);
          const { id, answers, ...rest } = w;
          await s.store.setDoc(s.store.doc(ref, "work", id), {
            ...rest,
            answers: JSON.stringify(answers),
            at: s.store.serverTimestamp(),
          });
        }
      }),
    sendMarks: (course, marks) =>
      at(course, async (s, ref) => {
        for (let i = 0; i < marks.length; i += PER_BATCH) {
          const b = s.store.writeBatch(s.db);
          for (const m of marks.slice(i, i + PER_BATCH))
            b.set(s.store.doc(ref, "marks", m.submission_id), {
              item_id: m.item_id,
              student_id: m.student_id,
              data: JSON.stringify({ marks: m.marks, feedback: m.feedback, keys: m.keys }),
              returned_at: m.returned_at,
              updated_at: m.updated_at,
              at: s.store.serverTimestamp(),
            });
          await b.commit();
        }
      }),
    files,
  };
}
