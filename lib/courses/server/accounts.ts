// Orbit's own accounts, for online courses only: a username and a password, no email. Server only.
//
//   names/{username}   whose it is, so that a username is taken once
//   users/{id}         username, the password and the recovery code (both only as salted scrypt hashes), `version`
//   limits/{hash}      how often something was tried lately
//
// Whoever is signed in holds a signed note (id, version, end date) in a cookie that scripts can't read, so a request
// needs no session in the database. A new password raises `version`, which ends every note given out before.

import { createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Db, Fields } from "@/lib/courses/server/db";
import { COURSE_LIMITS, newId } from "@/lib/courses/rules";
import { onlineError, type CourseUser } from "@/lib/courses/service";
import { MAX_PASSWORD, MIN_PASSWORD, USERNAME } from "@/lib/courses/wire";

const MINUTE = 60_000;
export const SESSION_DAYS = 90;
const WRONG = "That username and password don't go together. Check both, or press Forgot the password.";
const WRONG_CODE = "That username and recovery code don't go together.";

/** No letters or digits that look alike. */
const CODE_CHARS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
/** "K7QM-2XRD-…": five groups of four, about 98 bits. */
export function newRecovery(): string {
  let s = "";
  while (s.length < 20) for (const x of randomBytes(32)) if (x < 240 && s.length < 20) s += CODE_CHARS[x % 30];
  return s.match(/.{4}/g)!.join("-");
}
const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function accounts(db: Db, secret: string, now: () => number, cost = 2 ** 15) {
  const key = Buffer.from(hkdfSync("sha256", secret, "", "orbit courses accounts", 32));
  const mac = (what: string) => createHmac("sha256", key).update(what).digest("base64url");
  const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

  const derive = (word: string, salt: Buffer, n: number) =>
    new Promise<Buffer>((yes, no) =>
      scrypt(word.normalize("NFKC"), salt, 32, { N: n, r: 8, p: 1, maxmem: 256 * n * 8 }, (e, k) =>
        e ? no(e) : yes(k),
      ),
    );
  async function hash(word: string): Promise<string> {
    const salt = randomBytes(16);
    return `${cost}.${salt.toString("base64url")}.${(await derive(word, salt, cost)).toString("base64url")}`;
  }
  async function fits(word: string, kept: unknown): Promise<boolean> {
    const [n, salt, want] = typeof kept === "string" ? kept.split(".") : [];
    // nobody by that name: take just as long, so that the time doesn't tell
    if (!want) return (await derive(word, randomBytes(16), cost), false);
    return same((await derive(word, Buffer.from(salt, "base64url"), Number(n))).toString("base64url"), want);
  }

  /** Counts a try, and refuses once there were too many. */
  async function limit(what: string, most: number, minutes: number) {
    const path = `limits/${mac(`limit ${what}`)}`;
    const ok = await db.change(async (get) => {
      const [was] = await get([path]);
      const running = was && Number(was.until) > now();
      if (running && Number(was.n) >= most) return { writes: [], result: false };
      const next = running ? { n: Number(was.n) + 1, until: was.until } : { n: 1, until: now() + minutes * MINUTE };
      return { writes: [{ path, set: next }], result: true };
    });
    if (!ok) throw onlineError("other", "Too many tries. Wait a while, then try again.");
  }

  const nameOf = (v: unknown): string => {
    const s = typeof v === "string" ? v.trim().toLowerCase() : "";
    if (!USERNAME.test(s))
      throw onlineError(
        "other",
        "A username has 3 to 30 letters, digits, dots, dashes or underscores, and starts with a letter or digit.",
      );
    return s;
  };
  const passwordOf = (v: unknown): string => {
    if (typeof v !== "string" || v.length < MIN_PASSWORD)
      throw onlineError("other", `A password needs at least ${MIN_PASSWORD} characters.`);
    if (v.length > MAX_PASSWORD) throw onlineError("other", "That password is too long.");
    return v;
  };
  const word = (v: unknown) => (typeof v === "string" ? v.slice(0, MAX_PASSWORD) : "");
  const userOf = (id: string, u: Fields): CourseUser => ({
    id,
    name: String(u.username).slice(0, COURSE_LIMITS.person),
  });
  const note = (id: string, version: number) => {
    const body = `${id}.${version}.${now() + SESSION_DAYS * 24 * 60 * MINUTE}`;
    return `${body}.${mac(`session ${body}`)}`;
  };
  async function byName(username: string): Promise<{ id: string; user: Fields } | null> {
    const [name] = await db.get([`names/${username}`]);
    if (!name) return null;
    const id = String(name.user);
    const [user] = await db.get([`users/${id}`]);
    return user && { id, user };
  }

  return {
    async create(input: { username?: unknown; password?: unknown }, from: string) {
      const username = nameOf(input.username);
      const password = passwordOf(input.password);
      // a whole class may sign up from one address
      await limit(`create ${from}`, 300, 24 * 60);
      const recovery = newRecovery();
      const id = newId("u");
      const user: Fields = {
        username,
        password: await hash(password),
        recovery: await hash(plain(recovery)),
        version: 1,
      };
      const made = await db.change(async (get) => {
        const [taken] = await get([`names/${username}`]);
        if (taken) return { writes: [], result: false };
        return {
          writes: [
            { path: `names/${username}`, set: { user: id } },
            { path: `users/${id}`, set: user, stamp: true },
          ],
          result: true,
        };
      });
      if (!made) throw onlineError("other", "That username is taken. Choose another, or press I have an account.");
      return { user: userOf(id, user), session: note(id, 1), recovery };
    },

    async signIn(input: { username?: unknown; password?: unknown }, from: string) {
      const username = nameOf(input.username);
      await limit(`sign in ${username} ${from}`, 10, 15);
      await limit(`sign in ${username}`, 100, 60);
      const found = await byName(username);
      if (!(await fits(word(input.password), found?.user.password)) || !found) throw onlineError("other", WRONG);
      return { user: userOf(found.id, found.user), session: note(found.id, Number(found.user.version)) };
    },

    /** A new password with the recovery code, which is used up: there is a new one with it. */
    async recover(input: { username?: unknown; code?: unknown; password?: unknown }, from: string) {
      const username = nameOf(input.username);
      const password = passwordOf(input.password);
      await limit(`recover ${username} ${from}`, 10, 60);
      const found = await byName(username);
      if (!(await fits(plain(word(input.code)), found?.user.recovery)) || !found)
        throw onlineError("other", WRONG_CODE);
      const recovery = newRecovery();
      const version = Number(found.user.version) + 1;
      const next = { password: await hash(password), recovery: await hash(plain(recovery)), version };
      const done = await db.change(async (get) => {
        const [u] = await get([`users/${found.id}`]);
        if (u?.version !== found.user.version) return { writes: [], result: false };
        return { writes: [{ path: `users/${found.id}`, merge: next }], result: true };
      });
      if (!done) throw onlineError("other", WRONG_CODE); // used by somebody else a moment ago
      return { user: userOf(found.id, found.user), session: note(found.id, version), recovery };
    },

    /** For whoever runs this Orbit (`bun run courses:recover`): a new recovery code for somebody who lost theirs. */
    async renew(username: string): Promise<string | null> {
      const found = await byName(nameOf(username));
      if (!found) return null;
      const recovery = newRecovery();
      await db.write([{ path: `users/${found.id}`, merge: { recovery: await hash(plain(recovery)) } }]);
      return recovery;
    },

    /** Who a note belongs to, if it is ours and hasn't run out. Its version still has to be compared with the user's. */
    read(session: string | undefined): { id: string; version: number } | null {
      const parts = session?.split(".") ?? [];
      if (parts.length !== 4) return null;
      const [id, version, until, sign] = parts;
      if (!same(sign, mac(`session ${id}.${version}.${until}`)) || Number(until) < now()) return null;
      return { id, version: Number(version) };
    },
  };
}
