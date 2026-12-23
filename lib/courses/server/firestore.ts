// Firestore for Orbit's backend, over its plain web API: no SDK, so a request starts fast. It signs in with the private
// key in FIREBASE_SERVICE_ACCOUNT, which passes by firestore.rules (those keep everybody else out). Server only.
// https://firebase.google.com/docs/firestore/reference/rest

import { createSign } from "node:crypto";
import type { Db, Fields, Find, Get, Row, Value, Write } from "@/lib/courses/server/db";
import { onlineError } from "@/lib/courses/service";

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}
/** The key as it is in the environment: the JSON file's text. Null = this Orbit has no online part. */
export function readServiceAccount(text: string | undefined): ServiceAccount | null {
  if (!text?.trim()) return null;
  let k: Partial<ServiceAccount> | null = null;
  try {
    k = JSON.parse(text) as Partial<ServiceAccount>;
  } catch {
    // said below, without the text: it is a secret
  }
  if (!k?.project_id || !k.client_email || !k.private_key)
    throw new Error("FIREBASE_SERVICE_ACCOUNT isn't the text of a Firebase private key file (docs/FIREBASE_SETUP.md).");
  return { project_id: k.project_id, client_email: k.client_email, private_key: k.private_key };
}

type Json = Record<string, unknown>;
const toValue = (v: Value): Json => {
  if (v === null) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { bytesValue: Buffer.from(v).toString("base64") };
};
const fromValue = (v: Json): Value => {
  if ("stringValue" in v) return v.stringValue as string;
  if ("booleanValue" in v) return v.booleanValue as boolean;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) return Date.parse(v.timestampValue as string);
  if ("bytesValue" in v) return new Uint8Array(Buffer.from(v.bytesValue as string, "base64"));
  return null;
};
const map = <A, B>(o: Record<string, A>, fn: (a: A) => B) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(v)]));
interface Doc {
  name: string;
  fields?: Record<string, Json>;
}
const fieldsOf = (d: Doc): Fields => map(d.fields ?? {}, fromValue);

const TRIES = 6;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Somebody else changed the same thing at the same moment: do it again. */
class Busy extends Error {}

/** `emulator`: "127.0.0.1:8080", for tests. */
export function firestoreDb(key: ServiceAccount, emulator?: string): Db {
  const root = `projects/${key.project_id}/databases/(default)/documents`;
  const base = `${emulator ? `http://${emulator}` : "https://firestore.googleapis.com"}/v1/${root}`;

  let pass: { token: string; until: number } | null = null;
  let asking: Promise<string> | null = null;
  const token = async (): Promise<string> => {
    if (emulator) return "owner";
    if (pass && pass.until > Date.now()) return pass.token;
    return (asking ??= sign().finally(() => (asking = null)));
  };
  async function sign(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const aud = "https://oauth2.googleapis.com/token";
    const scope = "https://www.googleapis.com/auth/datastore";
    const claim = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: key.client_email, scope, aud, iat: now, exp: now + 3600 })}`;
    const assertion = `${claim}.${createSign("RSA-SHA256").update(claim).sign(key.private_key, "base64url")}`;
    const r = await fetch(aud, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      signal: AbortSignal.timeout(10_000),
    });
    const got = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (!got.access_token) throw new Error(`Google refused the private key: ${got.error ?? r.status}`);
    pass = { token: got.access_token, until: Date.now() + ((got.expires_in ?? 3600) - 300) * 1000 };
    return pass.token;
  }

  async function call<T>(where: string, body: unknown): Promise<T> {
    const r = await fetch(`${base}${where}`, {
      method: "POST",
      headers: { authorization: `Bearer ${await token()}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (r.ok) return (await r.json()) as T;
    const text = await r.text();
    if (r.status === 409 && /ABORTED/.test(text)) throw new Busy();
    if (r.status === 429) throw onlineError("quota");
    throw new Error(`Firestore ${where.replace(/.*:/, "")} ${r.status}: ${text.slice(0, 300)}`);
  }

  type Got = { found?: Doc; missing?: string; transaction?: string }[];
  const pick = (paths: string[], got: Got) => {
    const by = new Map(got.flatMap((g) => (g.found ? [[g.found.name, fieldsOf(g.found)] as const] : [])));
    return paths.map((p) => by.get(`${root}/${p}`) ?? null);
  };
  const names = (paths: string[]) => [...new Set(paths)].map((p) => `${root}/${p}`);

  const toWrite = (w: Write): Json => {
    const name = `${root}/${w.path}`;
    if (w.remove) return { delete: name };
    const transforms = [
      ...(w.stamp ? [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }] : []),
      ...Object.entries(w.add ?? {}).map(([fieldPath, n]) => ({ fieldPath, increment: toValue(n) })),
    ];
    return {
      update: { name, fields: map(w.set ?? w.merge ?? {}, toValue) },
      ...(w.merge && { updateMask: { fieldPaths: Object.keys(w.merge) } }),
      ...(transforms.length && { updateTransforms: transforms }),
    };
  };
  const commit = (writes: Write[], transaction?: string) =>
    call(":commit", { writes: writes.map(toWrite), ...(transaction && { transaction }) });
  async function again<T>(work: () => Promise<T>): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await work();
      } catch (e) {
        if (!(e instanceof Busy)) throw e;
        if (i >= TRIES) throw onlineError("other", "Many people are doing this right now. Try again in a moment.");
        await wait(60 * 2 ** i * (0.5 + Math.random()));
      }
    }
  }

  return {
    get: async (paths) => (paths.length ? pick(paths, await call<Got>(":batchGet", { documents: names(paths) })) : []),
    async find(collection, { after, equal, limit, ids }: Find): Promise<Row[]> {
      const cut = collection.lastIndexOf("/");
      const parent = cut < 0 ? "" : `/${collection.slice(0, cut)}`;
      const got = await call<{ document?: Doc }[]>(`${parent}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: collection.slice(cut + 1) }],
          limit,
          ...(ids && { select: { fields: [{ fieldPath: "__name__" }] } }),
          ...(equal && {
            where: { fieldFilter: { field: { fieldPath: equal[0] }, op: "EQUAL", value: toValue(equal[1]) } },
          }),
          ...(after && {
            orderBy: [{ field: { fieldPath: "at" } }, { field: { fieldPath: "__name__" } }],
            startAt: {
              before: false,
              values: [
                { timestampValue: new Date(Math.max(0, after.at)).toISOString() },
                ...(after.id === undefined ? [] : [{ referenceValue: `${root}/${collection}/${after.id}` }]),
              ],
            },
          }),
        },
      });
      return got.flatMap(({ document: d }) =>
        d ? [{ id: d.name.slice(d.name.lastIndexOf("/") + 1), data: fieldsOf(d) }] : [],
      );
    },
    write: async (writes) => {
      if (writes.length) await again(() => commit(writes));
    },
    change: (work) =>
      again(async () => {
        let transaction: string | undefined;
        const get: Get = async (paths) => {
          if (!paths.length) return [];
          const how = transaction ? { transaction } : { newTransaction: { readWrite: {} } };
          const got = await call<Got>(":batchGet", { documents: names(paths), ...how });
          transaction ??= got.find((g) => g.transaction)?.transaction;
          return pick(paths, got);
        };
        let done = false;
        try {
          const { writes, result } = await work(get);
          if (writes.length) {
            await commit(writes, transaction);
            done = true;
          }
          return result;
        } finally {
          // let go of what was read, or others wait for it
          if (transaction && !done) await call(":rollback", { transaction }).catch(() => undefined);
        }
      }),
  };
}
