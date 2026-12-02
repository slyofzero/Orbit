// Writes app/icon.svg: the static favicon, shown until the page's JS loads (then LogoClock takes over and
// the tab icon follows the sidebar's O). Same SVG as the live favicon (components/brand/favicon.tsx).
// Run: bun scripts/make-icon.tsx [logo key]   (default: companion; keys in components/brand/index.ts)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { O_MARKS } from "@/components/brand";
import { faviconSvg } from "@/components/brand/favicon";

const key = process.argv[2] ?? "companion";
const logo = O_MARKS.find((l) => l.key === key);
if (!logo) {
  console.error(`No logo "${key}". Keys: ${O_MARKS.map((l) => l.key).join(", ")}`);
  process.exit(1);
}

// every logo's CSS, comments and extra spaces dropped
const dir = "components/brand";
const css = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => readFileSync(join(dir, d.name, `${d.name}.css`), "utf8"))
  .join("")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\s*([{};:])\s*/g, "$1")
  .trim();

writeFileSync("app/icon.svg", faviconSvg(logo, css) + "\n");
console.log(`app/icon.svg: ${logo.name}`);
