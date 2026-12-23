// A pretend server that lives in this tab's memory: what the sample course and the tests go online with. It keeps the
// same promises as the real one (lib/courses/server/api.ts): only members read, only the instructor changes the course,
// a student sees only their own work and marks, and nobody writes in someone else's name.

import type { CourseCard, CourseFile, SharedMark, SharedPost, SharedSubmission } from "@/lib/courses/file";
import {
  onlineError,
  type Batch,
  type CourseService,
  type CourseUser,
  type Failed,
  type OnlineMember,
} from "@/lib/courses/service";
import type { StoredFile } from "@/lib/courses/store";
import type { QuestionKey } from "@/types/platform/courses";

interface Room {
  card: CourseCard;
  file: CourseFile;
  postsAt: number;
  keys: Record<string, QuestionKey>;
  members: Map<string, OnlineMember>;
  posts: Map<string, { row: SharedPost; at: number }>;
  work: Map<string, { row: SharedSubmission; at: number }>;
  marks: Map<string, { row: SharedMark; at: number }>;
  files: Map<string, StoredFile>;
}

/** The server: shared by every service made from it. */
export class MemoryCloud {
  rooms = new Map<string, Room>();
  /** How long an answer takes, in ms. */
  delay = 0;
  /** Pretend there's no internet. */
  offline = false;
  /** Pretend today's free use is gone. */
  full = false;
  private clock = 0;
  private listeners = new Set<() => void>();

  now() {
    return (this.clock = Math.max(Date.now(), this.clock + 1));
  }
  changed() {
    for (const fn of [...this.listeners]) fn();
  }
  listen(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  setOffline(on: boolean) {
    this.offline = on;
    this.changed();
  }
}

export function memoryService(cloud: MemoryCloud, me: CourseUser, signedIn = true): CourseService {
  let user: CourseUser | null = signedIn ? me : null;
  const watchers = new Set<(u: CourseUser | null) => void>();
  const setUser = (u: CourseUser | null) => {
    user = u;
    for (const fn of watchers) fn(u);
  };

  const step = async () => {
    if (cloud.delay) await new Promise((r) => setTimeout(r, cloud.delay));
    if (cloud.offline) throw onlineError("offline");
  };
  const who = (): CourseUser => {
    if (!user) throw onlineError("signed-out");
    return user;
  };
  const room = (id: string): Room => {
    const r = cloud.rooms.get(id);
    if (!r) throw onlineError("gone");
    return r;
  };
  const inside = (id: string): Room => {
    const r = room(id);
    if (r.card.owner_id !== who().id && !r.members.has(who().id)) throw onlineError("denied");
    return r;
  };
  const owned = (id: string): Room => {
    const r = room(id);
    if (r.card.owner_id !== who().id) throw onlineError("denied");
    return r;
  };
  const writable = () => {
    if (cloud.full) throw onlineError("quota");
  };

  function watch<T>(pick: (since: number) => { row: T; at: number }[], since: number, fn: Batch<T>, failed: Failed) {
    let from = since;
    let live = true;
    let down = false;
    const look = () => {
      if (!live) return;
      if (cloud.offline) {
        if (!down) failed(onlineError("offline"));
        down = true;
        return;
      }
      try {
        const rows = pick(from).sort((a, b) => a.at - b.at);
        if (!rows.length && !down) return;
        down = false;
        if (rows.length) from = rows[rows.length - 1].at;
        fn(structuredClone(rows.map((r) => r.row)), from);
      } catch (e) {
        live = false;
        failed(e as ReturnType<typeof onlineError>);
      }
    };
    const stop = cloud.listen(look);
    const t = setTimeout(look, cloud.delay);
    return () => {
      live = false;
      clearTimeout(t);
      stop();
    };
  }

  return {
    kind: "sample",
    user: () => user,
    onUser(fn) {
      watchers.add(fn);
      fn(user);
      return () => void watchers.delete(fn);
    },
    async signIn() {
      await step();
      setUser(me);
      return { user: me, recovery: null };
    },
    async recover() {
      await step();
      setUser(me);
      return { user: me, recovery: null };
    },
    async signOut() {
      setUser(null);
    },
    async find(code) {
      await step();
      who();
      return structuredClone([...cloud.rooms.values()].find((r) => r.card.code === code)?.card ?? null);
    },
    async join(course, name) {
      await step();
      writable();
      const r = room(course.id);
      if (r.card.code !== course.code) throw onlineError("denied");
      r.members.set(who().id, { id: who().id, name });
      cloud.changed();
    },
    async leave(course) {
      await step();
      cloud.rooms.get(course)?.members.delete(who().id);
      cloud.changed();
    },
    async load(course) {
      await step();
      const r = inside(course);
      return structuredClone({ file: r.file, postsAt: r.postsAt });
    },
    async loadKeys(course) {
      await step();
      return structuredClone(owned(course).keys);
    },
    async publish(file, keys, postsAt) {
      await step();
      writable();
      const id = file.course.id;
      const old = cloud.rooms.get(id);
      if (old) owned(id);
      if (old && file.revision === 0) return;
      if (old && file.revision <= old.file.revision) throw onlineError("denied");
      if (file.course.owner_id !== who().id) throw onlineError("denied");
      if ([...cloud.rooms.values()].some((r) => r.card.code === file.course.code && r.card.id !== id))
        throw onlineError("denied");
      cloud.rooms.set(
        id,
        structuredClone({
          members: new Map(),
          posts: new Map(),
          work: new Map(),
          marks: new Map(),
          files: new Map(),
          ...old,
          card: file.course,
          file,
          postsAt,
          keys,
        }),
      );
      cloud.changed();
    },
    async unpublish(course) {
      await step();
      owned(course);
      cloud.rooms.delete(course);
      cloud.changed();
    },
    async removeMember(course, member) {
      await step();
      owned(course).members.delete(member);
      cloud.changed();
    },
    watchRevision(course, fn, failed) {
      let last = -1;
      return watch(
        () => {
          const v = inside(course).file.revision;
          if (v === last) return [];
          last = v;
          return [{ row: v, at: v }];
        },
        0,
        (rows) => rows.length && fn(rows[rows.length - 1]),
        failed,
      );
    },
    watchPosts: (course, since, fn, failed) =>
      watch((from) => [...inside(course).posts.values()].filter((x) => x.at > from), since, fn, failed),
    watchWork: (course, since, fn, failed) =>
      watch((from) => [...owned(course).work.values()].filter((x) => x.at > from), since, fn, failed),
    watchMarks: (course, since, fn, failed) =>
      watch(
        (from) => [...inside(course).marks.values()].filter((x) => x.at > from && x.row.student_id === user?.id),
        since,
        fn,
        failed,
      ),
    async members(course) {
      await step();
      return structuredClone([...owned(course).members.values()]);
    },
    async sendPosts(course, posts) {
      await step();
      writable();
      const r = inside(course);
      const teach = r.card.owner_id === who().id;
      for (const p of posts) {
        const old = r.posts.get(p.id)?.row;
        const mine = p.author_id === who().id && (!old || old.author_id === who().id);
        if (!old && (!mine || p.teacher !== teach)) throw onlineError("denied");
        if (old && !mine && !teach) throw onlineError("denied");
        const row = structuredClone(
          old && !mine && !p.deleted_at
            ? { ...old, pinned: p.pinned, answer_id: p.answer_id, flags_at: p.flags_at }
            : p,
        );
        if (!teach) row.pinned = old?.pinned ?? false;
        r.posts.set(p.id, { row, at: cloud.now() });
      }
      cloud.changed();
    },
    async sendWork(course, work) {
      await step();
      writable();
      const r = inside(course);
      for (const w of work) {
        if (w.student_id !== who().id || r.card.owner_id === who().id || r.marks.has(w.id)) throw onlineError("denied");
        r.work.set(w.id, { row: structuredClone(w), at: cloud.now() });
      }
      cloud.changed();
    },
    async sendMarks(course, marks) {
      await step();
      writable();
      const r = owned(course);
      for (const m of marks) r.marks.set(m.submission_id, { row: structuredClone(m), at: cloud.now() });
      cloud.changed();
    },
    files: {
      async put(course, f, progress) {
        await step();
        writable();
        owned(course).files.set(f.hash, f);
        progress?.(1);
      },
      async get(course, hash, progress) {
        for (let i = 1; i <= 4; i++) {
          await step();
          progress?.(i / 4);
        }
        const f = inside(course).files.get(hash);
        if (!f) throw onlineError("gone", "This file isn't online. Ask your instructor to share the course again.");
        return f;
      },
      async list(course) {
        await step();
        return [...inside(course).files.values()].map((f) => ({ hash: f.hash, size: f.bytes.byteLength }));
      },
      async remove(course, hash) {
        owned(course).files.delete(hash);
      },
    },
  };
}
