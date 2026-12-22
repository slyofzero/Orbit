// Writes public/hub/index.json, the list the Hub page shows (lib/hub.ts). Run after adding, changing or removing a
// file in public/hub/plans/ or public/hub/questions/: bun run hub
// A file that can't be imported whole stops the run and nothing is written.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { todayIST } from "@/lib/dates";
import {
  HUB_FOLDER,
  HUB_FORMAT,
  HUB_KINDS,
  HUB_VERSION,
  hubEntry,
  hubText,
  parseHubIndex,
  type HubContents,
  type HubEntry,
} from "@/lib/hub";

const HUB = join(import.meta.dir, "..", "public", "hub");
const INDEX = join(HUB, "index.json");

/** Builds the index from the files; `errors` is empty when everything can be published. */
export function buildHubIndex(): { text: string; errors: string[]; warnings: string[]; entries: HubEntry[] } {
  const old = existsSync(INDEX) ? (parseHubIndex(JSON.parse(readFileSync(INDEX, "utf8"))) ?? []) : [];
  const entries: HubEntry[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const has: HubContents = { questions: new Map(), mocks: new Map() };
  // question files first: a plan may link their questions
  for (const kind of [...HUB_KINDS].reverse()) {
    const dir = join(HUB, HUB_FOLDER[kind]);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()) {
      const file = `${HUB_FOLDER[kind]}/${name}`;
      const text = hubText(readFileSync(join(dir, name), "utf8"));
      const hash = createHash("sha256").update(text).digest("hex");
      const before = old.find((e) => e.file === file);
      const r = hubEntry(kind, file, text, hash, todayIST(), before, has);
      errors.push(...r.errors.map((m) => `${file}: ${m}`));
      warnings.push(...r.warnings.map((m) => `${file}: ${m}`));
      if (!r.entry) continue;
      entries.push(r.entry);
      if (r.entry.kind !== "questions") continue;
      const data = JSON.parse(text) as { questions?: { id?: string }[]; mocks?: { name: string }[] };
      // a question in a mock and in a bank counts for the bank
      for (const q of data.questions ?? [])
        if (q.id && (r.entry.shelf === "bank" || !has.questions.has(q.id))) has.questions.set(q.id, file);
      for (const m of data.mocks ?? []) has.mocks.set(m.name, file);
    }
  }
  // new entries: plans, then mocks, then banks. After that,
  // the order in index.json is the order on the page: entries keep their place, new ones go last
  const place = (e: HubEntry) => {
    const i = old.findIndex((o) => o.file === e.file);
    return i < 0 ? old.length : i;
  };
  const shelf = (e: HubEntry) => (e.kind === "plan" ? 0 : e.shelf === "mock" ? 1 : 2);
  entries.sort((a, b) => place(a) - place(b) || shelf(a) - shelf(b));
  const text = JSON.stringify({ format: HUB_FORMAT, version: HUB_VERSION, entries }, null, 2) + "\n";
  return { text, errors, warnings, entries };
}

if (import.meta.main) {
  const r = buildHubIndex();
  for (const w of r.warnings) console.log("note   " + w);
  if (r.errors.length) {
    for (const e of r.errors) console.log("ERROR  " + e);
    console.log("\nNothing was written. Fix the files above and run it again.");
    process.exit(1);
  }
  writeFileSync(INDEX, r.text);
  for (const e of r.entries)
    console.log(
      `${e.kind.padEnd(9)} ${e.file}  ${e.name}${e.description ? "" : "  (no description yet: add one in index.json)"}`,
    );
  console.log(`\npublic/hub/index.json: ${r.entries.length} entries.`);
}
