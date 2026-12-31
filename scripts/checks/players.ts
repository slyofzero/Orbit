// check.ts section: the music players (lib/ambient.ts, lib/localLibrary.ts), whole, against a made-up browser: its clock,
// audio, database and storage (scripts/checks/players/browser.ts). Each runs in a process of its own, side by side, so
// the made-up browser can't reach the other checks. One alone: bun scripts/checks/players/<name>.ts
import { join } from "node:path";
import { results } from "@/scripts/checks/helpers";

const runs = await Promise.all(
  ["ambient", "library"].map(async (name) => {
    const p = Bun.spawn([process.execPath, join(import.meta.dir, "players", `${name}.ts`)], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([
      new Response(p.stdout).text(),
      new Response(p.stderr).text(),
      p.exited,
    ]);
    return { name, out, err, code };
  }),
);
for (const { name, out, err, code } of runs) {
  process.stdout.write(out);
  if (code === 0) continue;
  results.failed += Math.max(1, out.split("\n").filter((l) => l.startsWith("  FAIL")).length);
  console.log(`  FAIL players/${name}.ts ended with ${code}\n${err}`);
}
