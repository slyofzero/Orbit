// Keeps this browser's copy of an online course in step with the online one while one of its pages is open
// (components/courses/CoursesProvider.tsx starts it, and stops it when the course is left). The browser's copy is what
// screens show; this only carries things in and out:
//   out  whatever `outbox` lists (finished work, posts, returned marks), marked as sent once it really arrived
//   in   a new version of the course, new posts, and work (instructor) or marks (student). Each listener asks only for
//        what is newer than the last thing read (`synced`), so opening a page costs a handful of reads.
// Nothing is polled. After a failure, the same things go out at the next change, when the internet is back, or on
// "Try again". Publishing and joining are the two bigger moves, called by their buttons.

import { COURSE_LIMITS } from "@/lib/courses/rules";
import type { CourseCall, CourseParams, CourseResult, Sent } from "@/lib/courses/logic";
import { postVersion } from "@/lib/courses/logic";
import { filesUsed, type CourseCard } from "@/lib/courses/file";
import { OnlineError, onlineError, type CourseService } from "@/lib/courses/service";
import type { StoredFile } from "@/lib/courses/store";

/** What the screens and the sync talk to: the browser's copy, and the online service. */
export interface CoursesApi {
  sample: boolean;
  call<N extends CourseCall>(name: N, params: CourseParams<N>): Promise<CourseResult<N>>;
  /** `fn` runs when what this read returns may have changed. */
  onChange(name: CourseCall, fn: () => void): () => void;
  service: CourseService;
}

export interface SyncState {
  phase: "off" | "signed-out" | "wrong-account" | "connecting" | "live" | "problem";
  problem: OnlineError | null;
  waiting: number; // things not sent yet
}
export const asOnline = (e: unknown): OnlineError =>
  e instanceof OnlineError ? e : onlineError("other", e instanceof Error ? e.message : undefined);

/** Sends whatever is waiting. Returns how many things went out. One kind being refused doesn't hold up the others;
 *  the first problem is thrown (an OnlineError) once all were tried. */
export async function sendWaiting(api: CoursesApi, course: string): Promise<number> {
  const out = await api.call("outbox", { course });
  const s = api.service;
  let n = 0;
  let problem: unknown = null;
  const go = async (count: number, send: () => Promise<unknown>) => {
    if (!count) return;
    try {
      await send();
      n += count;
    } catch (e) {
      problem ??= e;
    }
  };
  await go(out.submissions.length, async () => {
    await s.sendWork(course, out.submissions);
    await api.call("markSent", { submissions: out.submissions.map((x): Sent => [x.id, x.updated_at]) });
  });
  await go(out.marks.length, async () => {
    await s.sendMarks(course, out.marks);
    await api.call("markSent", { marks: out.marks.map((x): Sent => [x.submission_id, x.updated_at]) });
  });
  await go(out.posts.length, async () => {
    // posts before their replies: online, a reply needs its post
    const posts = [...out.posts].sort((a, b) => Number(!!a.parent_id) - Number(!!b.parent_id));
    await s.sendPosts(course, posts);
    await api.call("markSent", { posts: posts.map(postVersion) });
  });
  if (problem) throw problem;
  return n;
}

/** The posts up to here came with the course: no need to read them one by one. */
async function readUpTo(api: CoursesApi, course: string, posts: number) {
  const row = await api.call("course", { course });
  if (row && posts > (row.synced.posts ?? 0)) await api.call("setSynced", { course, synced: { posts } });
}

/** Fetches the course's newest version into this browser. */
export async function pullCourse(api: CoursesApi, course: string) {
  const { file, postsAt } = await api.service.load(course);
  const r = await api.call("applyCourse", { file, online: true });
  await readUpTo(api, course, postsAt);
  return r;
}

/** Joins an online course: member first (or nothing can be read), then the course itself. */
export async function joinOnline(api: CoursesApi, card: CourseCard, name: string) {
  const user = api.service.user();
  if (!user) throw onlineError("signed-out");
  const here = await api.call("course", { course: card.id });
  await api.service.join(card, name.slice(0, COURSE_LIMITS.person));
  if (here && here.me_id !== user.id) await api.call("becomeMember", { course: card.id, id: user.id, online: true });
  const { file, postsAt } = await api.service.load(card.id);
  const r = await api.call("applyCourse", { file, me: user.id, online: true });
  await readUpTo(api, card.id, postsAt);
  await api.call("rename", { name: name.slice(0, 40) });
  return r;
}

/** The version that is online now. */
const onlineRevision = (s: CourseService, course: string) =>
  new Promise<number>((resolve, reject) => {
    let stop: (() => void) | null = null;
    let over = false;
    const end = () => {
      over = true;
      stop?.();
    };
    stop = s.watchRevision(
      course,
      (r) => (end(), resolve(r)),
      (e) => (end(), reject(e)),
    );
    if (over) stop();
  });

/** Puts the shared part of a course online: files first, so nobody sees an item whose PDF isn't there. */
export async function publishOnline(api: CoursesApi, course: string, progress: (what: string, part: number) => void) {
  const user = api.service.user();
  if (!user) throw onlineError("signed-out");
  const row = await api.call("course", { course });
  if (row && row.owner_id !== user.id) {
    if (row.online_at)
      throw onlineError("denied", "You are signed in with another account than the one this course was shared from.");
    await api.call("becomeMember", { course, id: user.id });
  }
  if (!row?.online_at) {
    // files live inside the course, so it has to be there first
    progress("Putting the course online", 0);
    let taken = (await api.service.find(row?.code ?? ""))?.id;
    while (taken && taken !== course) taken = (await api.service.find(await api.call("newLetters", { course })))?.id; // 1 in 6 million
    const { file } = await api.call("buildCourse", { course, files: false });
    await api.service.publish({ ...file, items: [], questions: [], posts: [], revision: 0 }, {}, 0);
  }
  if ((await onlineRevision(api.service, course)) > (row?.revision ?? 0)) {
    // our own last try, whose answer got lost on the way? Then it did arrive
    const { file: there } = await api.service.load(course);
    if (there.saved_at !== row?.synced.out)
      throw onlineError(
        "other",
        "This course was shared from another browser since. Share from there, or remove the course here and add it again.",
      );
    await api.call("shared", { course, revision: there.revision, at: there.saved_at, online: true });
  }
  const postsAt = (await api.call("course", { course }))?.synced.posts ?? 0;
  const { file, files } = await api.call("buildCourse", { course });
  const keys = await api.call("buildKeys", { course });
  const there = new Set((await api.service.files.list(course)).map((f) => f.hash));
  const missing = files.filter((f) => !there.has(f.hash));
  let done = 0;
  for (const f of missing) {
    await api.service.files.put(course, f, (p) => progress("Uploading files", (done + p) / missing.length));
    done++;
  }
  progress("Sharing the course", 1);
  await api.call("setSynced", { course, synced: { out: file.saved_at } });
  await api.service.publish(file, keys, postsAt);
  await api.call("shared", { course, revision: file.revision, at: file.saved_at, online: true });
  // files nothing uses any more give their space back
  const used = new Set(filesUsed(file));
  for (const hash of there) if (!used.has(hash)) await api.service.files.remove(course, hash).catch(() => undefined);
  await sendWaiting(api, course);
}

/** A file of the course: this browser's copy, or fetched once and kept. */
export async function openFile(
  api: CoursesApi,
  course: string,
  hash: string,
  progress?: (part: number) => void,
): Promise<StoredFile> {
  const here = await api.call("file", { hash });
  if (here) return here;
  const row = await api.call("course", { course });
  if (!row?.online_at || !api.service.user())
    throw onlineError(
      "gone",
      row?.online_at
        ? "This PDF hasn't been downloaded to this browser yet. Sign in to get it."
        : "This PDF isn't in this browser. Open the course file again to get it back.",
    );
  const f = await api.service.files.get(course, hash, progress);
  await api.call("putFile", f);
  return f;
}

/** Runs while a page of an online course is open. */
export function startSync(
  api: CoursesApi,
  course: string,
  tell: (s: SyncState) => void,
): { stop(): void; retry(): void } {
  const s = api.service;
  let live = true;
  let stops: (() => void)[] = [];
  let state: SyncState = { phase: "connecting", problem: null, waiting: 0 };
  const set = (next: Partial<SyncState>) => {
    if (live) tell((state = { ...state, ...next }));
  };
  const failed = (e: unknown) => set({ phase: "problem", problem: asOnline(e) });

  // What comes in is taken one after another, a new version of the course first: a post about something new needs that
  // thing to be here. Posts of this visit are kept, to be looked at again when new things arrive after them.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = (work: () => Promise<unknown>) => void (queue = queue.then(work).catch(failed));
  const seen: Parameters<CourseService["watchPosts"]>[2] extends (rows: infer R, at: number) => void ? R : never = [];

  let sending = false;
  let again = false;
  const send = async () => {
    if (sending) return void (again = true);
    sending = true;
    try {
      do {
        again = false;
        const out = await api.call("outbox", { course });
        const waiting = out.posts.length + out.submissions.length + out.marks.length;
        if (waiting !== state.waiting) set({ waiting });
        if (!waiting) break;
        await sendWaiting(api, course);
        set({ phase: "live", problem: null });
      } while (again && live);
    } catch (e) {
      again = false;
      failed(e);
    } finally {
      sending = false;
    }
  };

  const close = () => {
    for (const fn of stops) fn();
    stops = [];
  };
  const open = async () => {
    close();
    const row = await api.call("course", { course });
    if (!live) return;
    const user = s.user();
    if (!row?.online_at || s.kind === "off") return set({ phase: "off" });
    if (!user) return set({ phase: "signed-out" });
    if (user.id !== row.me_id) return set({ phase: "wrong-account" });
    set({ phase: "connecting", problem: null });
    // a student's posts wait for the first word about the course's version
    let ready: () => void = () => undefined;
    const first = row.role === "take" ? new Promise<void>((r) => (ready = r)) : Promise.resolve();
    stops.push(() => ready());
    const ok = () => state.phase !== "live" && set({ phase: "live", problem: null });
    stops.push(
      s.watchPosts(
        course,
        row.synced.posts ?? 0,
        (posts, at) => {
          ok();
          if (!posts.length) return;
          seen.push(...posts);
          void first.then(() =>
            inTurn(async () => {
              if (!live) return;
              await api.call("applyPosts", { course, posts });
              await api.call("setSynced", { course, synced: { posts: at } });
            }),
          );
        },
        failed,
      ),
    );
    if (row.role === "take") {
      stops.push(
        s.watchRevision(
          course,
          (revision) => {
            ok();
            inTurn(async () => {
              const c = await api.call("course", { course });
              if (!c || revision <= c.revision) return;
              const r = await pullCourse(api, course);
              if (r.newItems && seen.length) await api.call("applyPosts", { course, posts: seen });
            });
            ready();
          },
          failed,
        ),
        s.watchMarks(
          course,
          row.synced.marks ?? 0,
          (marks, at) => {
            if (marks.length)
              void api
                .call("applyMarks", { course, marks })
                .then(() => api.call("setSynced", { course, synced: { marks: at } }))
                .catch(failed);
          },
          failed,
        ),
      );
    } else {
      void s
        .members(course)
        .then((members) => api.call("applyWork", { course, submissions: [], members }))
        .then(ok)
        .catch(failed);
      stops.push(
        s.watchWork(
          course,
          row.synced.work ?? 0,
          (submissions, at) => {
            if (submissions.length)
              void api
                .call("applyWork", { course, submissions })
                .then(() => api.call("setSynced", { course, synced: { work: at } }))
                .catch(failed);
          },
          failed,
        ),
      );
    }
    void send();
  };

  let t: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(t);
    if (state.phase !== "off" && state.phase !== "signed-out" && state.phase !== "wrong-account")
      t = setTimeout(() => void send(), 150);
  };
  const offChange = api.onChange("outbox", soon);
  const offUser = s.onUser(() => void open().catch(failed));
  const online = () => void open().catch(failed);
  if (typeof window !== "undefined") window.addEventListener("online", online);
  return {
    stop() {
      live = false;
      clearTimeout(t);
      offChange();
      offUser();
      close();
      if (typeof window !== "undefined") window.removeEventListener("online", online);
    },
    retry: online,
  };
}

/** Your own online course onto another browser of yours. */
export async function adoptOnline(api: CoursesApi, course: string) {
  const { file, postsAt } = await api.service.load(course);
  const keys = await api.service.loadKeys(course);
  const r = await api.call("adoptCourse", { file, keys });
  await readUpTo(api, course, postsAt);
  return r;
}
