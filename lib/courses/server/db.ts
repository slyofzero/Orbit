// The little of a database that Orbit's backend needs, so it can run on Firestore (firestore.ts) or in memory (below:
// tests). Documents live at paths like `courses/c_1/posts/p_1`. Server only: nothing here may be imported by a screen.

export type Value = string | number | boolean | null | Uint8Array;
export type Fields = Record<string, Value>;
export interface Row {
  id: string;
  data: Fields;
}
/** One change. `set` replaces the document, `merge` changes only these fields, `remove` deletes it. */
export interface Write {
  path: string;
  set?: Fields;
  merge?: Fields;
  remove?: true;
  /** writes the server's time into `at` */
  stamp?: true;
  /** adds to number fields, safely when many do so at once */
  add?: Record<string, number>;
}
export interface Find {
  /** only what is newer (by `at`), oldest first; with `id`, goes on after exactly that document */
  after?: { at: number; id?: string };
  /** only where this field has this value; can't go together with `after` (Firestore would need an index for it) */
  equal?: [field: string, value: string];
  limit: number;
  /** just the ids */
  ids?: true;
}
export type Get = (paths: string[]) => Promise<(Fields | null)[]>;
export interface Db {
  get: Get;
  find(collection: string, how: Find): Promise<Row[]>;
  write(writes: Write[]): Promise<void>;
  /** Reads, then writes, as one step: `work` runs again when somebody else changed what it read. */
  change<T>(work: (get: Get) => Promise<{ writes: Write[]; result: T }>): Promise<T>;
}

export function memoryDb(): Db {
  const docs = new Map<string, Fields>();
  let clock = 0;
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work);
    turn = next.catch(() => undefined);
    return next;
  };
  const get: Get = async (paths) => paths.map((p) => structuredClone(docs.get(p) ?? null));
  const apply = (writes: Write[]) => {
    const at = (clock = Math.max(Date.now(), clock + 1));
    for (const w of writes) {
      if (w.remove) {
        docs.delete(w.path);
        continue;
      }
      const next: Fields = { ...(w.merge ? docs.get(w.path) : null), ...structuredClone(w.set ?? w.merge ?? {}) };
      for (const [k, n] of Object.entries(w.add ?? {})) next[k] = (Number(next[k]) || 0) + n;
      if (w.stamp) next.at = at;
      docs.set(w.path, next);
    }
  };
  return {
    get,
    async find(collection, { after, equal, limit }) {
      const rows: Row[] = [];
      for (const [path, data] of docs) {
        const id = path.slice(collection.length + 1);
        if (!path.startsWith(`${collection}/`) || id.includes("/")) continue;
        if (equal && data[equal[0]] !== equal[1]) continue;
        const at = Number(data.at);
        if (after && !(at > after.at || (after.id !== undefined && at === after.at && id > after.id))) continue;
        rows.push({ id, data: structuredClone(data) });
      }
      const order = (a: Row, b: Row) => (a.id < b.id ? -1 : 1);
      rows.sort((a, b) => (after ? Number(a.data.at) - Number(b.data.at) || order(a, b) : order(a, b)));
      return rows.slice(0, limit);
    },
    write: (writes) => inTurn(async () => apply(writes)),
    change: (work) =>
      inTurn(async () => {
        const { writes, result } = await work(get);
        apply(writes);
        return result;
      }),
  };
}
