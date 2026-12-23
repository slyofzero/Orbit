// Online courses as the screens use them, over Orbit's own backend (app/api/courses): the browser never talks to the
// database. Who may do what is decided there (lib/courses/server/api.ts). Nothing here is a secret.
//
// Nothing is pushed to the browser, so an open course asks what is new: often while things happen, less and less while
// nothing does, and not at all while the tab is hidden. One question covers everything a page listens to.
// A thing counts as sent only when the backend said yes; until then lib/courses/sync.ts keeps it and tries again.

import { Check, fileProblem, readCard, readCourseJson, readKeys } from "@/lib/courses/file";
import { hashImage } from "@/lib/images";
import { COURSE_LIMITS as L } from "@/lib/courses/rules";
import {
  ONLINE_MESSAGES,
  OnlineError,
  onlineError,
  type Batch,
  type CourseFileStore,
  type CourseService,
  type CourseUser,
  type Failed,
  type OnlineProblem,
} from "@/lib/courses/service";
import {
  API_HEADER,
  COURSES_API,
  MAX_PACKED,
  PER_SEND,
  PIECE,
  SEND_SIZE,
  USER_COOKIE,
  pack,
  unpack,
  type Ask,
  type Page,
  type SyncAnswer,
  type SyncAsk,
} from "@/lib/courses/wire";

const PATIENCE = 30_000;
/** Between two questions: right after something happened, and at most. */
const SOON = 4_000;
const SELDOM = 7.5; // times as long: 30 seconds
const SLOWER = 1.4;
/** After the day's free use is gone. */
const FULL = 5 * 60_000;

export interface BackendOptions {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  cookies: () => string;
  /** makes the waits shorter (tests) */
  soon?: number;
}
const inBrowser: BackendOptions = {
  fetch: (url, init) => fetch(url, init),
  cookies: () => (typeof document === "undefined" ? "" : document.cookie),
};

/** Who the cookie says is signed in. It only names them; the backend looks at the other one. */
function userIn(cookies: string): CourseUser | null {
  const c = cookies.split(/;\s*/).find((x) => x.startsWith(`${USER_COOKIE}=`));
  try {
    const u = JSON.parse(decodeURIComponent(c?.slice(USER_COOKIE.length + 1) ?? "")) as CourseUser;
    return typeof u.id === "string" && typeof u.name === "string" ? { id: u.id, name: u.name } : null;
  } catch {
    return null;
  }
}

/** Groups small enough to send in one go. */
function groups<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length;
    if (!out.length || out[out.length - 1].length >= PER_SEND || size + n > SEND_SIZE) {
      out.push([]);
      size = 0;
    }
    out[out.length - 1].push(r);
    size += n;
  }
  return out;
}

type What = "posts" | "work" | "marks";
interface Listener {
  what: What | "revision";
  /** gets a page of rows, or the revision */
  tell: (got: Page<never> | number) => void;
  failed: Failed;
  ask: Ask;
  up: boolean; // the last answer was good
  last: number; // revision
}

export function backendService(options: BackendOptions = inBrowser): CourseService {
  const soon = options.soon ?? SOON;
  const seldom = soon * SELDOM;
  let user = userIn(options.cookies());
  const watchers = new Set<(u: CourseUser | null) => void>();
  /** The cookie may have changed: signed in or out here, in another tab, or by the backend. */
  const look = () => {
    const next = userIn(options.cookies());
    if (next?.id === user?.id && next?.name === user?.name) return;
    user = next;
    for (const fn of watchers) fn(user);
  };

  async function ask(action: string, body?: BodyInit, query?: Record<string, string>): Promise<Response> {
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw onlineError("offline");
    let r: Response;
    try {
      r = await options.fetch(`${COURSES_API}${action}${query ? `?${new URLSearchParams(query)}` : ""}`, {
        method: "POST",
        headers: { [API_HEADER]: "1" },
        body,
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(PATIENCE),
      });
    } catch {
      throw onlineError("offline");
    }
    if (r.ok) return r;
    const said = (await r.json().catch(() => null)) as { kind?: OnlineProblem; message?: string | null } | null;
    const kind = said?.kind && Object.hasOwn(ONLINE_MESSAGES, said.kind) ? said.kind : "other";
    if (kind === "signed-out") look();
    throw onlineError(kind, said?.message || undefined);
  }
  const call = async <T>(action: string, body: unknown = {}): Promise<T> => {
    const r = await ask(action, JSON.stringify(body));
    return (await r.json()) as T;
  };
  /** Refused here already when nobody is signed in: no need to ask. */
  const mine = async <T>(action: string, body: unknown = {}): Promise<T> => {
    look();
    if (!user) throw onlineError("signed-out");
    return call<T>(action, body);
  };
  const bytesOf = async (r: Response) => new Uint8Array(await r.arrayBuffer());

  async function enter(action: "create" | "signIn" | "recover", body: unknown) {
    const r = await call<{ user: CourseUser; recovery?: string }>(action, body);
    look();
    if (user?.id !== r.user.id)
      throw onlineError("other", "This browser doesn't let Orbit keep you signed in. Allow cookies for this site.");
    return { user, recovery: r.recovery ?? null };
  }

  // ------------------------------------------------------------------------------------------------------- listening

  interface Line {
    listeners: Set<Listener>;
    soon: () => void;
  }
  const lines = new Map<string, Line>();

  function line(course: string): Line {
    const known = lines.get(course);
    if (known) return known;
    const listeners = new Set<Listener>();
    let wait = soon;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asking = false;
    let again = false;
    const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

    const next = (ms: number) => {
      clearTimeout(timer);
      if (listeners.size) timer = setTimeout(() => void run(), ms);
    };
    const run = async () => {
      if (!listeners.size) return;
      if (asking) return void (again = true);
      if (hidden() && [...listeners].every((l) => l.up)) return; // asked again when the tab is looked at
      asking = true;
      again = false;
      const asked = [...listeners];
      let after = wait;
      try {
        // the first answer has to be true this very moment: publishing counts on it
        const body: SyncAsk = { course, fresh: asked.some((l) => !l.up) };
        for (const l of asked) if (l.what !== "revision") body[l.what] = l.ask;
        const got = await mine<SyncAnswer>("sync", body);
        let news = false;
        let more = false;
        for (const l of asked) {
          if (!listeners.has(l)) continue;
          const first = !l.up;
          l.up = true;
          if (l.what === "revision") {
            if (first || l.last !== got.revision) l.tell((l.last = got.revision));
            continue;
          }
          const p = got[l.what] as Page<never> | undefined;
          if (!p) continue;
          l.ask = p.more ? { ...p.more, n: -1 } : { at: p.at, n: p.n };
          more ||= !!p.more;
          news ||= !!p.rows.length;
          if (first || p.rows.length) l.tell(p);
        }
        wait = news ? soon : Math.min(wait * SLOWER, seldom);
        after = more ? 0 : wait;
      } catch (e) {
        const p = e instanceof OnlineError ? e : onlineError("other");
        const over = ["denied", "gone", "signed-out", "off"].includes(p.kind);
        for (const l of asked) {
          if (!listeners.has(l)) continue;
          if (over) listeners.delete(l); // sync.ts starts again when that has changed
          if (l.up || over || l.last < 0) l.failed(p);
          l.up = false;
          l.last = 0;
        }
        wait = soon;
        after = p.kind === "quota" ? FULL : seldom / 2;
      } finally {
        asking = false;
      }
      next(again ? 0 : after);
    };
    const seen = () => {
      look();
      if (hidden()) return;
      wait = soon;
      next(0);
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", seen);
    const made: Line = {
      listeners,
      soon: () => {
        wait = soon;
        // a moment later, so that everything a page starts to listen to goes in one question
        next(0);
      },
    };
    lines.set(course, made);
    const drop = () => {
      if (listeners.size) return;
      clearTimeout(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", seen);
      lines.delete(course);
    };
    ends.set(made, drop);
    return made;
  }
  const ends = new Map<Line, () => void>();
  /** Something of ours went out: others may have answered meanwhile, so ask soon. */
  const poke = (course: string) => lines.get(course)?.soon();

  function listen(course: string, what: Listener["what"], since: number, tell: Listener["tell"], failed: Failed) {
    const l: Listener = { what, tell, failed, ask: { at: since, n: -1 }, up: false, last: -1 };
    const at = line(course);
    at.listeners.add(l);
    at.soon();
    return () => {
      at.listeners.delete(l);
      // one page's listeners stop together and the next page's start: keep the line until that has settled
      setTimeout(() => {
        if (at.listeners.size) return;
        ends.get(at)?.();
        ends.delete(at);
      }, 0);
    };
  }
  const watch =
    <T>(what: What) =>
    (course: string, since: number, fn: Batch<T>, failed: Failed) =>
      listen(
        course,
        what,
        since,
        (got) => {
          const p = got as unknown as Page<T>;
          fn(p.rows, p.at);
        },
        failed,
      );
  const send = async (action: string, course: string, name: string, rows: unknown[]) => {
    for (const some of groups(rows)) await mine(action, { course, [name]: some });
    poke(course);
  };

  // ----------------------------------------------------------------------------------------------------------- files

  const files: CourseFileStore = {
    async put(course, f, progress) {
      const { hash, mime, bytes } = f;
      const parts = Math.ceil(bytes.length / PIECE);
      if (await mine("file", { course, hash })) return progress?.(1);
      for (let n = 0; n < parts; n++) {
        const piece = bytes.slice(n * PIECE, (n + 1) * PIECE) as Uint8Array<ArrayBuffer>;
        await ask("putPart", piece, { course, hash, n: String(n) });
        progress?.((n + 1) / parts);
      }
      await mine("fileDone", { course, hash, mime, size: bytes.length });
    },
    async get(course, hash, progress) {
      const f = await mine<{ mime: string; size: number; parts: number } | null>("file", { course, hash });
      if (!f) throw onlineError("gone", "This file isn't online. Ask your instructor to share the course again.");
      const got: Uint8Array[] = [];
      for (let i = 0; i < f.parts; i += 4) {
        const some = Array.from({ length: Math.min(4, f.parts - i) }, async (_, k) =>
          bytesOf(await ask("getPart", undefined, { course, hash, n: String(i + k) })),
        );
        got.push(...(await Promise.all(some)));
        progress?.(got.length / f.parts);
      }
      const bytes = new Uint8Array(got.reduce((n, p) => n + p.length, 0));
      got.reduce((n, p) => (bytes.set(p, n), n + p.length), 0);
      const problem = fileProblem(f.mime, bytes);
      if (problem || (await hashImage(bytes)) !== hash)
        throw onlineError("gone", problem ?? "This file arrived damaged. Try again.");
      return { hash, mime: f.mime, bytes };
    },
    list: (course) => mine("files", { course }),
    remove: (course, hash) => mine("fileRemove", { course, hash }),
  };

  const unpacked = (b: Uint8Array): unknown => {
    try {
      return unpack(b);
    } catch {
      throw onlineError("other", "The online course arrived damaged. Try again.");
    }
  };

  return {
    kind: "online",
    user: () => user,
    onUser(fn) {
      watchers.add(fn);
      fn(user);
      return () => void watchers.delete(fn);
    },
    signIn: ({ create, ...who }) => enter(create ? "create" : "signIn", who),
    recover: (how) => enter("recover", how),
    async signOut() {
      await call("signOut");
      look();
    },

    async find(code) {
      const card = await mine("find", { code });
      if (!card) return null;
      const c = new Check();
      const row = readCard(c, card, "course");
      return c.errors.length ? null : row;
    },
    join: (card, name) => mine("join", { course: card.id, code: card.code, name }),
    leave: (course) => mine("leave", { course }),
    async load(course) {
      const r = await ask("load", undefined, { course });
      const read = readCourseJson(unpacked(await bytesOf(r)));
      if (read.file?.format !== "orbit-course" || read.file.course.id !== course)
        throw onlineError("other", `The online course can't be read: ${read.errors[0] ?? "it belongs to another one"}`);
      return { file: read.file, postsAt: Number(r.headers.get("x-posts-at")) || 0 };
    },
    async loadKeys(course) {
      const c = new Check();
      const sent = unpacked(await bytesOf(await ask("loadKeys", undefined, { course })));
      const keys = readKeys(c, sent, "answers", L.items * 20); // the whole course's
      if (c.errors.length) throw onlineError("other", `The right answers can't be read: ${c.errors[0]}`);
      return keys;
    },
    async publish(file, keys, postsAt) {
      const b = pack({ file, keys, postsAt });
      if (b.length > MAX_PACKED)
        throw onlineError("other", "This course holds too much text to go online. Split it into two courses.");
      await ask("publish", b as Uint8Array<ArrayBuffer>);
      poke(file.course.id);
    },
    async unpublish(course) {
      // a big one takes several goes
      while ((await mine<{ more: boolean }>("unpublish", { course })).more);
    },
    removeMember: (course, member) => mine("removeMember", { course, member }),
    members: (course) => mine("members", { course }),

    watchRevision: (course, fn, failed) => listen(course, "revision", 0, (got) => fn(got as number), failed),
    watchPosts: watch("posts"),
    watchWork: watch("work"),
    watchMarks: watch("marks"),

    sendPosts: (course, posts) => send("sendPosts", course, "posts", posts),
    sendWork: (course, work) => send("sendWork", course, "work", work),
    sendMarks: (course, marks) => send("sendMarks", course, "marks", marks),
    files,
  };
}
