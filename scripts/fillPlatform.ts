// Builds the platform database (db/platform/*.sql) as a real SQLite file and fills it from an Orbit export:
//   bun run db:fill                      the newest orbit-backup-* next to this repo → db/local/orbit.sqlite
//   bun run db:fill <folder | .zip | progress.json> [output file]
// The export is only read. The file is saved only if every row matches (lib/platform/compareData.ts). It holds your
// own data, so db/local/ is gitignored: never commit it.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { parseBackup } from "@/lib/backup";
import { fillOld, unknownOldColumns } from "@/lib/platform/oldRestore";
import { transaction } from "@/lib/db/sql";
import type { RoutinesFile } from "@/lib/export/routines";
import { compareData } from "@/lib/platform/compareData";
import { moveData } from "@/lib/platform/moveData";
import { bunSql, oldDb, freshDb } from "@/scripts/checks/helpers";

const ROOT = join(import.meta.dir, "..");

/** The newest export: by the date in its name, then by when it was saved. */
function newestExport(folder: string): string | undefined {
  return readdirSync(folder)
    .filter((n) => /^orbit-backup-\d{4}-\d{2}-\d{2}(\.zip)?$/.test(n))
    .map((n) => ({ path: join(folder, n), date: n.slice(13, 23), at: statSync(join(folder, n)).mtimeMs }))
    .sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1))[0]?.path;
}

function readExport(path: string): { progress: string; routines: RoutinesFile | null } {
  if (statSync(path).isDirectory()) {
    const routines = join(path, "routines.json");
    return {
      progress: readFileSync(join(path, "progress.json"), "utf8"),
      routines: existsSync(routines) ? JSON.parse(readFileSync(routines, "utf8")) : null,
    };
  }
  if (!path.endsWith(".zip")) return { progress: readFileSync(path, "utf8"), routines: null };
  const zip = unzipSync(readFileSync(path), { filter: (f) => ["progress.json", "routines.json"].includes(f.name) });
  if (!zip["progress.json"]) throw new Error(`${basename(path)} has no progress.json in it.`);
  return {
    progress: strFromU8(zip["progress.json"]),
    routines: zip["routines.json"] ? JSON.parse(strFromU8(zip["routines.json"])) : null,
  };
}

function main() {
  const source = process.argv[2] ? resolve(process.argv[2]) : newestExport(join(ROOT, ".."));
  if (!source) throw new Error("No orbit-backup-* folder or zip next to this repo. Give its path instead.");
  const out = resolve(process.argv[3] ?? join(ROOT, "db", "local", "orbit.sqlite"));
  console.log(`Reading ${source}`);
  const { progress, routines } = readExport(source);

  // 1. Put the export back the way the app does, in memory.
  const from = bunSql(oldDb());
  const version = from.get<{ user_version: number }>("PRAGMA user_version")!.user_version;
  const { backup, errors } = parseBackup(progress, version);
  if (!backup) throw new Error(errors.join("\n"));
  const unknown = unknownOldColumns(from, backup.tables);
  if (unknown.length) throw new Error(unknown.join("\n"));
  transaction(from, () => fillOld(from, backup));

  // 2. Move it into a new database, also in memory.
  const db = freshDb();
  const to = bunSql(db);
  transaction(to, () => moveData(from, to, routines));

  // 3. Compare every row, and check the database itself.
  const lines = compareData(from, to);
  for (const c of lines)
    console.log(`  ${c.same ? "same" : "DIFFERENT"}  ${c.what}: ${c.before}${c.same ? "" : ` → ${c.after}`}`);
  console.log(`  day_routines: ${to.get<{ n: number }>("SELECT count(*) AS n FROM day_routines")!.n}`);
  const broken = to.all("PRAGMA foreign_key_check").length;
  const integrity = to.get<{ integrity_check: string }>("PRAGMA integrity_check")!.integrity_check;
  if (!lines.every((c) => c.same) || broken || integrity !== "ok")
    throw new Error(
      `The new database does not match the export, so nothing was saved (broken links: ${broken}; check: ${integrity}).`,
    );

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, db.serialize());
  console.log(`Every row matches. Saved ${out} (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
