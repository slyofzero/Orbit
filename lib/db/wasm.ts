// The Sql interface (lib/db/sql.ts) over a SQLite WASM database. Workers only: the database worker (lib/db/worker.ts)
// and the one that reads a restore point (lib/db/versionWorker.ts).

import type sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { Bind, Row, Sql } from "@/lib/db/sql";

export type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>;
type Db = InstanceType<Sqlite3["oo1"]["DB"]>;
type Stmt = ReturnType<Db["prepare"]>;

/** Wraps an oo1 database in the Sql interface, keeping each statement prepared after first use. */
export function wrap(db: Db): Sql {
  const cache = new Map<string, Stmt>();
  const prepared = (q: string) => {
    let s = cache.get(q);
    if (!s) cache.set(q, (s = db.prepare(q)));
    return s;
  };
  const rows = <T>(q: string, params: Bind | undefined, limit: number): T[] => {
    const s = prepared(q);
    try {
      if (params && params.length) s.bind(params as never);
      const out: T[] = [];
      while (out.length < limit && s.step()) out.push(s.get({}) as T);
      return out;
    } finally {
      s.reset(true);
    }
  };
  return {
    all: <T = Row>(q: string, p?: Bind) => rows<T>(q, p, Infinity),
    get: <T = Row>(q: string, p?: Bind) => rows<T>(q, p, 1)[0],
    run(q, p) {
      rows(q, p, Infinity);
      return db.changes() as number;
    },
    exec(script) {
      db.exec(script);
    },
  };
}
