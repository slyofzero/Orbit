// Copies the parts of pdf.js the PDF reader needs into public/pdfjs/ (lib/pdf.ts loads them from there, only when a
// PDF is opened). Run it after updating the `pdfjs-dist` package: `bun run pdfjs`. The copies are committed, so the
// build needs no extra step; scripts/checks/pdf.ts fails when they are out of date.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";

export const PDFJS_FROM = "node_modules/pdfjs-dist";
export const PDFJS_TO = "public/pdfjs";
export const PDFJS_FILES = ["legacy/build/pdf.min.mjs", "legacy/build/pdf.worker.min.mjs", "LICENSE"];

if (import.meta.main) {
  rmSync(PDFJS_TO, { recursive: true, force: true });
  mkdirSync(`${PDFJS_TO}/wasm`, { recursive: true });
  for (const f of PDFJS_FILES) cpSync(`${PDFJS_FROM}/${f}`, `${PDFJS_TO}/${f.split("/").pop()}`);
  // fonts a PDF may count on without carrying them, and the tables for Chinese, Japanese and Korean text
  for (const d of ["cmaps", "standard_fonts"]) cpSync(`${PDFJS_FROM}/${d}`, `${PDFJS_TO}/${d}`, { recursive: true });
  // decoders for picture formats browsers can't open (no form scripts: the reader never runs a PDF's own code)
  for (const f of readdirSync(`${PDFJS_FROM}/wasm`))
    if (!/quickjs/i.test(f)) cpSync(`${PDFJS_FROM}/wasm/${f}`, `${PDFJS_TO}/wasm/${f}`);
  console.log(`Copied pdf.js to ${PDFJS_TO}/`);
}
