// Orbit's backend for online courses: every request comes in here (app/api/courses/[action]/route.ts), and nothing else
// reaches the database. So this file decides who may see and change what:
//   * only somebody signed in gets anything, and only the instructor and the members of a course get into it
//   * only the instructor changes the course, its files and marks, or sees all work and who joined
//   * a student sees only their own work and marks, and hands in only for themselves, until marks are back
//   * nobody writes in somebody else's name; the instructor removes and pins posts but never changes their words
// Whatever arrives is checked like a file from a stranger (lib/courses/file.ts). Tests: scripts/checks/onlineClass.ts.
//
//   codes/{CODE}                      a course's card, for whoever has its five letters
//   courses/{c}                       owner, code, newest revision, and three counters that say when to look (sync)
//     content/{revision-n}            the shared course, packed; never the answers that come later
//     private/{revision-n}            those answers: the instructor only
//     members/{user}                  who joined, and under what name
//     posts/{id}                      the discussion
//     work/{item~user}                what a student handed in
//     marks/{item~user}               what the instructor returned
//     files/{hash}/parts/{n}          PDFs and pictures, in pieces
//
// The free plan counts reads: an open course asks every few seconds, and that costs almost none, because the course's
// own document is remembered for a moment and says whether anything is new.

import type { Db, Fields, Row, Write } from "@/lib/courses/server/db";
import { accounts, SESSION_DAYS } from "@/lib/courses/server/accounts";
import {
  Check,
  carries,
  readCard,
  readCourseJson,
  readKeys,
  readMark,
  readPost,
  readSubmission,
  type SharedPost,
} from "@/lib/courses/file";
import { COURSE_LIMITS as L, MAX_PDF_BYTES, isCode, isId } from "@/lib/courses/rules";
import { OnlineError, onlineError, type CourseUser, type OnlineProblem } from "@/lib/courses/service";
import {
  API_HEADER,
  MAX_PACKED,
  MAX_ROW,
  PER_SEND,
  PIECE,
  SEND_SIZE,
  SESSION_COOKIE,
  USER_COOKIE,
  pack,
  unpack,
  type Ask,
  type Page,
  type SyncAnswer,
} from "@/lib/courses/wire";

const MAX_BODY = 4_400_000;
/** How long an open course may be answered from memory: what is new, and who is in it. */
const HEAD_MS = 4_000;
const PERSON_MS = 120_000;
/** Two writes of the same moment can show up in the other order: look back a little. */
const OVERLAP = 5_000;
const PER_PAGE = 100;
const PER_CLEAR = 400;
/** One request of taking a course offline works this long, then the browser asks to go on. */
const CLEAR_MS = 6_000;
const A_MINUTE_MOST = 300;
const INSIDE = ["files", "members", "posts", "work", "marks", "content", "private"];

const STATUS: Record<OnlineProblem, number> = {
  offline: 503,
  off: 503,
  quota: 429,
  denied: 403,
  "signed-out": 401,
  gone: 404,
  other: 400,
};
type Obj = Record<string, unknown>;
const bad = (what = "Orbit sent something its online part doesn't understand. Reload the page and try again.") =>
  onlineError("other", what);

/** A few answers kept for a moment, in this server's memory. */
class Kept<T> {
  private map = new Map<string, { value: T; until: number }>();
  constructor(
    private ms: number,
    private now: () => number,
  ) {}
  async get(key: string, ask: () => Promise<T>): Promise<T> {
    const k = this.map.get(key);
    if (k && k.until > this.now()) return k.value;
    const value = await ask();
    if (this.map.size > 2_000) this.map.clear();
    this.map.set(key, { value, until: this.now() + this.ms });
    return value;
  }
  drop(key: string) {
    this.map.delete(key);
  }
}

const parse = (v: unknown): unknown => {
  try {
    return typeof v === "string" ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};
function checked<T>(read: (c: Check, v: unknown, w: string) => T, v: unknown): T {
  const c = new Check();
  const row = read(c, v, "This");
  if (c.errors.length) throw bad(c.errors[0]);
  return row;
}
/** A row from the database. One that can't be read is left out: it must not hold up the others. */
function kept<T>(read: (c: Check, v: unknown, w: string) => T, v: unknown): T[] {
  const c = new Check();
  const row = read(c, v, "row");
  return c.errors.length ? [] : [row];
}
const short = (text: string, what: string) => {
  if (Buffer.byteLength(text) > MAX_ROW)
    throw bad(`${what} is too long to go online. Make it shorter, or send a file.`);
  return text;
};
const cookies = (req: Request) =>
  new Map(
    (req.headers.get("cookie") ?? "").split(/;\s*/).map((c) => {
      const i = c.indexOf("=");
      return [c.slice(0, i), c.slice(i + 1)] as const;
    }),
  );

export function coursesBackend({
  db,
  secret,
  now = Date.now,
  cost,
}: {
  db: Db;
  /** signs the sign-in notes: the private key does */
  secret: string;
  now?: () => number;
  /** how much work a password is (tests: little) */
  cost?: number;
}): (req: Request, action: string) => Promise<Response> {
  const people = accounts(db, secret, now, cost);
  const heads = new Kept<Fields | null>(HEAD_MS, now);
  const members = new Kept<Fields | null>(PERSON_MS, now);
  const versions = new Kept<Fields | null>(PERSON_MS, now);
  const busy = new Map<string, { n: number; until: number }>();

  // ------------------------------------------------------------------------------------------------------------ who

  async function whoIs(req: Request): Promise<CourseUser | null> {
    const note = people.read(cookies(req).get(SESSION_COOKIE));
    if (!note) return null;
    const user = await versions.get(note.id, async () => (await db.get([`users/${note.id}`]))[0]);
    if (!user || user.version !== note.version) return null;
    return { id: note.id, name: String(user.username) };
  }
  const course = (id: unknown): string => {
    if (!isId(id)) throw onlineError("gone");
    return id;
  };
  const headPath = (c: string) => `courses/${c}`;
  const memberPath = (c: string, u: string) => `courses/${c}/members/${u}`;
  const there = (head: Fields | null | undefined): Fields => {
    if (!head || head.closed) throw onlineError("gone");
    return head;
  };

  /** The course and this person's place in it, as they are this moment, for reading or for a change. */
  async function inside(get: Db["get"], c: string, me: CourseUser) {
    const [h, member] = await get([headPath(c), memberPath(c, me.id)]);
    const head = there(h);
    const teach = head.owner === me.id;
    if (!teach && !member) throw onlineError("denied");
    return { head, teach, member };
  }
  /** The same, but it may be a moment old: for what is asked over and over. */
  async function nearly(c: string, me: CourseUser) {
    const head = there(await heads.get(c, async () => (await db.get([headPath(c)]))[0]));
    const teach = head.owner === me.id;
    if (!teach && !(await members.get(`${c} ${me.id}`, async () => (await db.get([memberPath(c, me.id)]))[0]))) {
      members.drop(`${c} ${me.id}`); // they may join any moment
      throw onlineError("denied");
    }
    return { head, teach };
  }
  async function owned(get: Db["get"], c: string, me: CourseUser) {
    const [h] = await get([headPath(c)]);
    const head = there(h);
    if (head.owner !== me.id) throw onlineError("denied");
    return head;
  }
  const mine = async (c: string, me: CourseUser) => {
    const r = await nearly(c, me);
    if (!r.teach) throw onlineError("denied");
    return r.head;
  };
  const list = (v: unknown): unknown[] => {
    if (!Array.isArray(v) || !v.length || v.length > PER_SEND) throw bad();
    return v;
  };
  const nameIn = (v: unknown) => checked((k, x, w) => k.text(x, w, L.person), v);

  // ---------------------------------------------------------------------------------------------------------- pieces

  const pieces = (path: string, bytes: Uint8Array): Write[] =>
    Array.from({ length: Math.ceil(bytes.length / PIECE) }, (_, n) => ({
      path: `${path}-${n}`,
      set: { data: bytes.slice(n * PIECE, (n + 1) * PIECE) },
    }));
  async function whole(path: string, count: number): Promise<Uint8Array | null> {
    const got = await db.get(Array.from({ length: Math.min(count, 12) }, (_, n) => `${path}-${n}`));
    const parts = got.map((d) => d?.data);
    if (!parts.every((p): p is Uint8Array => p instanceof Uint8Array)) return null;
    return new Uint8Array(Buffer.concat(parts));
  }
  /** The course's newest version, or its answers. A new one may take its place while the pieces are read. */
  async function content(c: string, me: CourseUser, what: "content" | "private") {
    for (let i = 0; i < 3; i++) {
      const head = what === "content" ? (await inside(db.get, c, me)).head : await owned(db.get, c, me);
      const count = Number(what === "content" ? head.chunks : head.key_chunks);
      const bytes = count ? await whole(`courses/${c}/${what}/${head.revision}`, count) : pack({});
      if (bytes) return { bytes, head };
    }
    throw bad("The course is changing right now. Try again in a moment.");
  }

  /** Deletes everything in a collection. False = time is up, there is more. */
  async function clear(collection: string, until: number): Promise<boolean> {
    for (;;) {
      const some = await db.find(collection, { limit: PER_CLEAR, ids: true });
      if (!some.length) return true;
      if (now() > until) return false;
      await db.write(some.map((r) => ({ path: `${collection}/${r.id}`, remove: true })));
      if (some.length < PER_CLEAR) return true;
    }
  }

  // ------------------------------------------------------------------------------------------------------------- sync

  /** What is newer than `ask`, unless the counter says nothing is. */
  async function page<T>(
    ask: unknown,
    n: number,
    find: (a: Ask) => Promise<Row[]>,
    read: (r: Row) => T[],
  ): Promise<Page<T>> {
    const a = ask as Partial<Ask>;
    if (typeof a?.at !== "number" || !(a.at >= 0) || typeof a.n !== "number" || (a.id !== undefined && !isRow(a.id)))
      throw bad();
    if (a.n === n && a.id === undefined) return { rows: [], at: a.at, n };
    const got = await find(a as Ask);
    const rows: T[] = [];
    let [at, size, used] = [a.at, 0, 0];
    for (const r of got.slice(0, PER_PAGE)) {
      size += JSON.stringify(r.data).length;
      if (used && size > SEND_SIZE) break;
      used++;
      at = Math.max(at, Number(r.data.at));
      rows.push(...read(r));
    }
    const last = got[used - 1];
    return { rows, at, n, ...(used < got.length && { more: { at: Number(last.data.at), id: last.id } }) };
  }
  const isRow = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_~-]{1,170}$/.test(v);
  const newer = (collection: string) => (a: Ask) =>
    db.find(collection, {
      after: a.id === undefined ? { at: Math.max(0, a.at - OVERLAP) } : { at: a.at, id: a.id },
      limit: PER_PAGE + 1,
    });

  // ---------------------------------------------------------------------------------------------------------- actions

  type Act = (me: CourseUser, body: Obj) => Promise<unknown>;
  const actions: Record<string, Act> = {
    async find(_me, { code }) {
      if (typeof code !== "string" || !isCode(code)) return null;
      const [card] = await db.get([`codes/${code}`]);
      return card ? checked(readCard, card) : null;
    },
    async join(me, b) {
      const c = course(b.course);
      const name = nameIn(b.name);
      await db.change(async (get) => {
        const head = there((await get([headPath(c)]))[0]);
        if (head.code !== b.code || head.owner === me.id) throw onlineError("denied");
        return { writes: [{ path: memberPath(c, me.id), set: { name }, stamp: true }], result: null };
      });
      members.drop(`${c} ${me.id}`);
      return null;
    },
    async leave(me, b) {
      const c = course(b.course);
      await db.write([{ path: memberPath(c, me.id), remove: true }]);
      members.drop(`${c} ${me.id}`);
      return null;
    },
    async members(me, b) {
      const c = course(b.course);
      await owned(db.get, c, me);
      return (await db.find(`courses/${c}/members`, { limit: L.students })).map((r) => ({
        id: r.id,
        name: String(r.data.name),
      }));
    },
    async removeMember(me, b) {
      const c = course(b.course);
      const member = course(b.member);
      await owned(db.get, c, me);
      await db.write([{ path: memberPath(c, member), remove: true }]);
      members.drop(`${c} ${member}`);
      return null;
    },
    async unpublish(me, b) {
      const c = course(b.course);
      const [head] = await db.get([headPath(c)]);
      if (!head) return { more: false };
      if (head.owner !== me.id) throw onlineError("denied");
      const until = now() + CLEAR_MS;
      if (!head.closed) {
        // from now on it is gone for everybody; the course itself goes last, because it says whose all of this is
        await db.write([
          { path: headPath(c), merge: { closed: true } },
          { path: `codes/${head.code}`, remove: true },
        ]);
        heads.drop(c);
      }
      for (const f of await db.find(`courses/${c}/files`, { limit: L.items * (L.attachments + 1), ids: true }))
        if (!(await clear(`courses/${c}/files/${f.id}/parts`, until))) return { more: true };
      for (const t of INSIDE) if (!(await clear(`courses/${c}/${t}`, until))) return { more: true };
      await db.write([{ path: headPath(c), remove: true }]);
      return { more: false };
    },

    async sync(me, b): Promise<SyncAnswer> {
      const c = course(b.course);
      if (b.fresh === true) heads.drop(c);
      const { head, teach } = await nearly(c, me);
      if ((b.work && !teach) || (b.marks && teach)) throw onlineError("denied");
      const path = `courses/${c}`;
      const [posts, work, marks] = await Promise.all([
        b.posts
          ? page(b.posts, Number(head.n_posts), newer(`${path}/posts`), (r) =>
              kept(readPost, { ...r.data, anchor: parse(r.data.anchor) }),
            )
          : undefined,
        b.work
          ? page(b.work, Number(head.n_work), newer(`${path}/work`), (r) =>
              kept(readSubmission, { ...r.data, answers: parse(r.data.answers) }),
            )
          : undefined,
        b.marks
          ? page(
              b.marks,
              Number(head.n_marks),
              async (a) => {
                // one student has few: all of theirs, then what is newer (both at once would need a hand-made index)
                const all = await db.find(`${path}/marks`, { equal: ["student_id", me.id], limit: L.items });
                const at = (r: Row) => Number(r.data.at);
                return all
                  .filter((r) =>
                    a.id === undefined ? at(r) > a.at - OVERLAP : at(r) > a.at || (at(r) === a.at && r.id > a.id),
                  )
                  .sort((x, y) => at(x) - at(y) || (x.id < y.id ? -1 : 1));
              },
              (r) => kept(readMark, { ...(parse(r.data.data) as object), ...r.data }),
            )
          : undefined,
      ]);
      return { revision: Number(head.revision), posts, work, marks };
    },

    async sendPosts(me, b) {
      const c = course(b.course);
      const posts = list(b.posts).map((p) => checked(readPost, p));
      await db.change(async (get) => {
        const { teach, member } = await inside(get, c, me);
        const writes: Write[] = [];
        // a student writes under the name they are in the course with; a changed name goes along with a post
        const own = posts.filter((p) => p.author_id === me.id);
        let name = String(member?.name ?? "");
        if (!teach && own.length && own[own.length - 1].author !== name) {
          name = own[own.length - 1].author;
          writes.push({ path: memberPath(c, me.id), merge: { name } });
        }
        const ids = [...new Set(posts.map((p) => p.id))];
        const paths = ids.map((id) => `courses/${c}/posts/${id}`);
        const old = new Map((await get(paths)).map((d, i) => [ids[i], d]));
        for (const p of posts) {
          const path = `courses/${c}/posts/${p.id}`;
          const was = old.get(p.id);
          const next = was ? changedPost(was, p, me.id, teach) : newPost(p, me.id, teach, name);
          if (!next) continue;
          old.set(p.id, next);
          writes.push({ path, set: next, stamp: true });
        }
        if (writes.length) writes.push({ path: headPath(c), merge: {}, add: { n_posts: 1 } });
        return { writes, result: null };
      });
      heads.drop(c);
      return null;
    },
    async sendWork(me, b) {
      const c = course(b.course);
      const work = list(b.work).map((w) => checked(readSubmission, w));
      if (work.some((w) => w.student_id !== me.id)) throw onlineError("denied");
      const answers = work.map((w) => short(JSON.stringify(w.answers), "Your work"));
      await db.change(async (get) => {
        const { teach, member } = await inside(get, c, me);
        if (teach) throw onlineError("denied");
        const back = await get(work.map((w) => `courses/${c}/marks/${w.id}`));
        // once marks are back, the work is closed
        if (back.some(Boolean))
          throw onlineError("denied", "This work was marked already, so it can't change any more.");
        const old = await get(work.map((w) => `courses/${c}/work/${w.id}`));
        const writes: Write[] = work.flatMap(({ id, ...w }, i) =>
          Number(old[i]?.updated_at ?? 0) > w.updated_at
            ? []
            : [{ path: `courses/${c}/work/${id}`, set: { ...w, answers: answers[i] }, stamp: true as const }],
        );
        if (!writes.length) return { writes, result: null };
        const name = work[work.length - 1].student;
        if (name !== member?.name) writes.push({ path: memberPath(c, me.id), merge: { name } });
        writes.push({ path: headPath(c), merge: {}, add: { n_work: 1 } });
        return { writes, result: null };
      });
      heads.drop(c);
      return null;
    },
    async sendMarks(me, b) {
      const c = course(b.course);
      const marks = list(b.marks).map((m) => checked(readMark, m));
      const rows = marks.map((m): Write => {
        const data = short(JSON.stringify({ marks: m.marks, feedback: m.feedback, keys: m.keys }), "This feedback");
        const { item_id, student_id, returned_at, updated_at } = m;
        const set = { item_id, student_id, data, returned_at, updated_at };
        return { path: `courses/${c}/marks/${m.submission_id}`, set, stamp: true };
      });
      await db.change(async (get) => {
        await owned(get, c, me);
        return { writes: [...rows, { path: headPath(c), merge: {}, add: { n_marks: 1 } }], result: null };
      });
      heads.drop(c);
      return null;
    },

    async files(me, b) {
      const c = course(b.course);
      await inside(db.get, c, me);
      const rows = await db.find(`courses/${c}/files`, { limit: L.items * (L.attachments + 1) });
      return rows.flatMap((r) => (r.data.parts ? [{ hash: r.id, size: Number(r.data.size) }] : []));
    },
    async file(me, b) {
      const c = course(b.course);
      await nearly(c, me);
      const [f] = await db.get([`courses/${c}/files/${fileId(b.hash)}`]);
      return f?.parts ? { mime: f.mime, size: f.size, parts: f.parts } : null;
    },
    /** Last, when its pieces are up: a file that can be found is there whole. */
    async fileDone(me, b) {
      const c = course(b.course);
      await mine(c, me);
      const { mime, size } = b;
      if (typeof mime !== "string" || !carries(mime)) throw bad("That kind of file can't be used here.");
      if (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > MAX_PDF_BYTES)
        throw bad("That file is too large.");
      const parts = Math.ceil(size / PIECE);
      const hash = fileId(b.hash);
      const up = await db.find(`courses/${c}/files/${hash}/parts`, { limit: 20, ids: true });
      if (up.length < parts) throw bad("That file didn't arrive whole. Try again.");
      await db.write([{ path: `courses/${c}/files/${hash}`, set: { mime, size, parts } }]);
      return null;
    },
    async fileRemove(me, b) {
      const c = course(b.course);
      const path = `courses/${c}/files/${fileId(b.hash)}`;
      await owned(db.get, c, me);
      await db.write([{ path, remove: true }]);
      await clear(`${path}/parts`, now() + CLEAR_MS);
      return null;
    },
  };
  const fileId = (v: unknown) => {
    if (typeof v !== "string" || !/^h[0-9a-f]{32}$/.test(v)) throw bad();
    return v;
  };

  /** What a post becomes when it arrives for the first time. */
  function newPost(p: SharedPost, me: string, teach: boolean, name: string): Fields {
    if (p.author_id !== me || p.teacher !== teach) throw onlineError("denied");
    const { anchor, ...rest } = p;
    const words = p.deleted_at === null ? { anchor: anchor && JSON.stringify(anchor) } : GONE;
    return { ...rest, ...words, author: teach ? p.author : name, pinned: teach && p.pinned };
  }
  /** What it becomes when it was there: only what this person may change, and only when it is newer. Null = nothing. */
  function changedPost(was: Fields, p: SharedPost, me: string, teach: boolean): Fields | null {
    const own = was.author_id === me;
    if ((!own && !teach) || p.author_id !== was.author_id) throw onlineError("denied");
    const next = { ...was };
    const here = was.deleted_at === null; // a removed post never comes back
    if (here && p.deleted_at !== null)
      Object.assign(next, GONE, { deleted_at: p.deleted_at, updated_at: p.updated_at });
    else if (here && own && p.updated_at > Number(was.updated_at)) {
      const anchor = p.anchor && JSON.stringify(p.anchor);
      Object.assign(next, { title: p.title, body: p.body, anchor, updated_at: p.updated_at });
    }
    if (p.flags_at > Number(was.flags_at)) {
      Object.assign(next, { answer_id: p.answer_id, flags_at: p.flags_at });
      if (teach) next.pinned = p.pinned;
    }
    return Object.keys(next).some((k) => next[k] !== was[k]) ? next : null;
  }

  // ----------------------------------------------------------------------------------- the ones that carry whole files

  async function publish(me: CourseUser, packed: Uint8Array) {
    let sent: Obj;
    try {
      sent = unpack(packed) as Obj;
    } catch {
      throw bad();
    }
    const { file, errors } = readCourseJson(sent.file);
    if (file?.format !== "orbit-course") throw bad(`The course can't go online: ${errors[0] ?? "it isn't a course"}`);
    const keys = checked((c, v, w) => readKeys(c, v, w, L.items * 20), sent.keys ?? {});
    const postsAt = typeof sent.postsAt === "number" && sent.postsAt >= 0 ? sent.postsAt : 0;
    const { id, code, owner_id } = file.course;
    if (owner_id !== me.id) throw onlineError("denied");
    const path = `courses/${id}`;
    const body = pieces(`${path}/content/${file.revision}`, pack(file));
    const hidden = Object.keys(keys).length ? pieces(`${path}/private/${file.revision}`, pack(keys)) : [];
    await db.change(async (get) => {
      const [old, card] = await get([path, `codes/${code}`]);
      if (old && old.owner !== me.id) throw onlineError("denied");
      if (old?.closed) throw bad("This course is just being taken offline. Try again in a moment.");
      if (card && card.id !== id) throw onlineError("denied", "Another course has these letters. Try again.");
      // the empty course that files go into is there already: an earlier try got this far
      if (old && file.revision === 0) return { writes: [], result: null };
      // the letters never change, and an older copy can't replace a newer one
      if (old && (old.code !== code || file.revision <= Number(old.revision))) throw onlineError("denied");
      const head = {
        owner: me.id,
        code,
        revision: file.revision,
        chunks: body.length,
        key_chunks: hidden.length,
        posts_at: postsAt,
        ...(!old && { n_posts: 0, n_work: 0, n_marks: 0 }),
      };
      const gone = (what: string, n: number): Write[] =>
        Array.from({ length: n }, (_, i) => ({ path: `${path}/${what}/${old?.revision}-${i}`, remove: true }));
      return {
        writes: [
          { path, merge: head, stamp: true },
          { path: `codes/${code}`, set: { ...file.course } },
          ...body,
          ...hidden,
          ...(old ? [...gone("content", Number(old.chunks)), ...gone("private", Number(old.key_chunks))] : []),
        ],
        result: null,
      };
    });
    heads.drop(id);
  }

  async function raw(req: Request, action: string, me: CourseUser): Promise<Response | null> {
    const q = new URL(req.url).searchParams;
    const bytes = (b: Uint8Array, more: Record<string, string> = {}) =>
      new Response(b as Uint8Array<ArrayBuffer>, {
        headers: { ...HEADERS, "content-type": "application/octet-stream", ...more },
      });
    if (action === "publish") {
      await publish(me, await bodyOf(req, MAX_PACKED));
      return Response.json(null, { headers: HEADERS });
    }
    if (action === "load") {
      const { bytes: b, head } = await content(course(q.get("course")), me, "content");
      return bytes(b, { "x-posts-at": String(head.posts_at) });
    }
    if (action === "loadKeys") return bytes((await content(course(q.get("course")), me, "private")).bytes);
    if (action !== "putPart" && action !== "getPart") return null;

    const c = course(q.get("course"));
    const n = Number(q.get("n"));
    if (!Number.isInteger(n) || n < 0 || n >= Math.ceil(MAX_PDF_BYTES / PIECE)) throw bad();
    const path = `courses/${c}/files/${fileId(q.get("hash"))}/parts/${n}`;
    if (action === "putPart") {
      await mine(c, me);
      const data = await bodyOf(req, PIECE);
      if (!data.length) throw bad();
      const writes: Write[] = [{ path, set: { data } }];
      // named from the first piece on, so that taking the course offline finds the pieces of a try that was given up
      if (n === 0) writes.push({ path: path.replace(/\/parts\/0$/, ""), set: { mime: "", size: 0, parts: 0 } });
      await db.write(writes);
      return Response.json(null, { headers: HEADERS });
    }
    await nearly(c, me);
    const [part] = await db.get([path]);
    if (!(part?.data instanceof Uint8Array)) throw onlineError("gone", GONE_FILE);
    return bytes(part.data);
  }

  // ---------------------------------------------------------------------------------------------------------- requests

  async function bodyOf(req: Request, most: number): Promise<Uint8Array> {
    if (Number(req.headers.get("content-length")) > most) throw bad("That is too much to send in one go.");
    const b = new Uint8Array(await req.arrayBuffer());
    if (b.length > most) throw bad("That is too much to send in one go.");
    return b;
  }
  /** The two cookies: the proof, which scripts can't read, and the name for the screens. */
  function cookie(req: Request, user: CourseUser | null, session = ""): [string, string][] {
    const https = (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).startsWith("https");
    const rest = `; Path=/; SameSite=Lax; Max-Age=${user ? SESSION_DAYS * 86_400 : 0}${https ? "; Secure" : ""}`;
    const shown = user ? encodeURIComponent(JSON.stringify(user)) : "";
    return [
      ["set-cookie", `${SESSION_COOKIE}=${session}; HttpOnly${rest}`],
      ["set-cookie", `${USER_COOKIE}=${shown}${rest}`],
    ];
  }
  function answer(value: unknown, status = 200, more: [string, string][] = []): Response {
    const r = Response.json(value ?? null, { status, headers: HEADERS });
    for (const [k, v] of more) r.headers.append(k, v);
    return r;
  }
  /** Keeps one account (or one address) from asking without end. Per server, so it is a brake and not a wall. */
  function brake(who: string) {
    const t = now();
    const b = busy.get(who);
    if (busy.size > 5_000) busy.clear();
    if (!b || b.until < t) return void busy.set(who, { n: 1, until: t + 60_000 });
    if (++b.n > A_MINUTE_MOST) throw onlineError("other", "That was a lot at once. Wait a minute, then try again.");
  }

  return async (req, action) => {
    try {
      // only Orbit's own pages can add this header (another website would need a permission that is never given)
      if (req.method !== "POST" || !req.headers.get(API_HEADER)) throw bad();
      const from = (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
      if (["create", "signIn", "recover", "signOut"].includes(action)) {
        if (action === "signOut") return answer(null, 200, cookie(req, null));
        brake(`from ${from}`);
        const b = asObject(parse(new TextDecoder().decode(await bodyOf(req, 10_000))));
        const { user, session, ...rest } = await people[action as "create" | "signIn" | "recover"](b, from);
        versions.drop(user.id);
        return answer({ user, ...rest }, 200, cookie(req, user, session));
      }
      const me = await whoIs(req);
      if (!me) throw onlineError("signed-out");
      brake(me.id);
      const file = await raw(req, action, me);
      if (file) return file;
      if (!Object.hasOwn(actions, action)) throw bad();
      const b = asObject(parse(new TextDecoder().decode(await bodyOf(req, MAX_BODY))));
      return answer(await actions[action](me, b));
    } catch (e) {
      if (!(e instanceof OnlineError)) console.error(`courses/${action}:`, e instanceof Error ? e.message : e);
      const said = e instanceof OnlineError ? e : null;
      const kind = said?.kind ?? "other";
      const more = kind === "signed-out" ? cookie(req, null) : [];
      return answer({ kind, message: said?.message ?? null }, said ? STATUS[kind] : 500, more);
    }
  };
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const GONE: Fields = { title: "", body: "", anchor: null };
const GONE_FILE = "This file isn't online. Ask your instructor to share the course again.";
const asObject = (v: unknown): Obj => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw bad();
  return v as Obj;
};
