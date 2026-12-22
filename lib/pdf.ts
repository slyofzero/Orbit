// The PDF reader's parts that aren't React (components/pdf/PdfReader.tsx): loading pdf.js the first time a PDF opens
// (from public/pdfjs/, never from another site; scripts/pdfjs.ts copies it there), and the pure rules: finding words,
// tidying a selection's boxes, writing notes out as text. Tests: scripts/checks/pdf.ts.

import type { PDFDocumentLoadingTask } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");
const BASE = "/pdfjs";
let loading: Promise<PdfJs> | null = null;

/** pdf.js itself, fetched once. */
export function loadPdfJs(): Promise<PdfJs> {
  return (loading ??= import(/* webpackIgnore: true */ `${BASE}/pdf.min.mjs` as string)
    .then((m: PdfJs) => {
      m.GlobalWorkerOptions.workerSrc = `${BASE}/pdf.worker.min.mjs`;
      return m;
    })
    .catch((e) => {
      loading = null; // try again next time
      throw e;
    }));
}

export function openPdf(pdfjs: PdfJs, bytes: Uint8Array): PDFDocumentLoadingTask {
  return pdfjs.getDocument({
    data: bytes.slice(), // pdf.js takes the bytes for itself; the caller's stay usable
    cMapUrl: `${BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${BASE}/standard_fonts/`,
    wasmUrl: `${BASE}/wasm/`,
    enableXfa: false,
    isEvalSupported: false, // a PDF's fonts never become running code
  } as Parameters<PdfJs["getDocument"]>[0]);
}

/** Why a PDF didn't open, in words. */
export function pdfProblem(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "InvalidPDFException") return "This file is damaged, or it isn't really a PDF. Ask for a new copy.";
  if (name === "PasswordException") return "This PDF is locked with a password.";
  return "This PDF didn't open. Reload the page and try again.";
}

// ------------------------------------------------------------------------------------------------------------- places

/** A box on a page: page number (from 1), then left, top, width and height as parts of the page (0 to 1), so it holds
 *  at every zoom. */
export type PageRect = [page: number, x: number, y: number, w: number, h: number];

const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
const round = (n: number) => Math.round(n * 1e5) / 1e5;

/** A selection comes as many small boxes, one per piece of text, often on top of each other. One per line is enough. */
export function mergeRects(rects: readonly PageRect[]): PageRect[] {
  const out: PageRect[] = [];
  const sorted = rects
    .filter((r) => r[3] > 0.0005 && r[4] > 0.0005)
    .sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
  for (const r of sorted) {
    const line = out.find((o) => {
      if (o[0] !== r[0]) return false;
      const overlap = Math.min(o[2] + o[4], r[2] + r[4]) - Math.max(o[2], r[2]);
      // the same line, and touching: two columns stay two boxes
      return overlap > 0.5 * Math.min(o[4], r[4]) && r[1] <= o[1] + o[3] + 0.03 && r[1] + r[3] >= o[1] - 0.03;
    });
    if (!line) {
      out.push([...r]);
      continue;
    }
    const right = Math.max(line[1] + line[3], r[1] + r[3]);
    const bottom = Math.max(line[2] + line[4], r[2] + r[4]);
    line[1] = Math.min(line[1], r[1]);
    line[2] = Math.min(line[2], r[2]);
    line[3] = right - line[1];
    line[4] = bottom - line[2];
  }
  return out.map((r) => [r[0], round(r[1]), round(r[2]), round(r[3]), round(r[4])]);
}

export const inRect = (r: PageRect, page: number, x: number, y: number, slack = 0.004) =>
  r[0] === page && x >= r[1] - slack && x <= r[1] + r[3] + slack && y >= r[2] - slack && y <= r[2] + r[4] + slack;

/** Reading order: page, then from the top. */
export const byPlace = (
  a: { rects: readonly PageRect[]; page: number },
  b: { rects: readonly PageRect[]; page: number },
) => {
  const [p, q] = [a.rects[0], b.rects[0]];
  if (a.page !== b.page) return a.page - b.page;
  if (!p || !q) return p ? 1 : q ? -1 : 0;
  return near(p[2], q[2], 0.005) ? p[1] - q[1] : p[2] - q[2];
};

// ------------------------------------------------------------------------------------------------------------ finding

export interface TextSpot {
  item: number; // which piece of the page's text
  offset: number; // characters into it
}
export interface TextMatch {
  start: TextSpot;
  end: TextSpot; // just after the last character
}
/** Where a page's text has `query`. Spaces and line breaks don't matter: a PDF breaks its text anywhere. */
export function findInPage(items: readonly string[], query: string): TextMatch[] {
  const want = squash(query);
  if (!want) return [];
  let text = "";
  const spots: TextSpot[] = [];
  items.forEach((s, item) => {
    for (let offset = 0; offset < s.length; offset++) {
      if (/\s/.test(s[offset])) continue;
      text += lower(s[offset]);
      spots.push({ item, offset });
    }
  });
  const out: TextMatch[] = [];
  for (let at = text.indexOf(want); at >= 0; at = text.indexOf(want, at + want.length)) {
    const last = spots[at + want.length - 1];
    out.push({ start: spots[at], end: { item: last.item, offset: last.offset + 1 } });
  }
  return out;
}
const lower = (c: string) => {
  const l = c.toLowerCase();
  return l.length === 1 ? l : c; // a few letters become two, which would shift everything after them
};
const squash = (s: string) => s.replace(/\s+/g, "").split("").map(lower).join("");

/** A selection's words: line breaks become spaces, and a word cut at a line's end is one again. */
export const tidyQuote = (s: string) =>
  s
    .replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

// -------------------------------------------------------------------------------------------------------- notes as text

export interface NoteText {
  page: number | null;
  time?: string; // a video's moment
  label: string;
  quote: string | null;
  body: string;
}
/** Notes as markdown, for "Copy notes". */
export function notesAsText(title: string, summary: string, notes: readonly NoteText[]): string {
  const out = [`# ${title}`];
  if (summary.trim()) out.push(`**The main point:** ${summary.trim()}`);
  for (const n of notes) {
    const where = n.time ?? (n.page ? `page ${n.page}` : "");
    out.push(
      [`**${n.label}**${where ? ` (${where})` : ""}`, n.quote ? `> ${n.quote}` : "", n.body.trim()]
        .filter(Boolean)
        .join("\n\n"),
    );
  }
  return `${out.join("\n\n")}\n`;
}

/** Zoom steps, as parts of the PDF's own size. */
export const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
export const stepZoom = (now: number, dir: 1 | -1) =>
  dir > 0 ? (ZOOMS.find((z) => z > now + 0.01) ?? 4) : ([...ZOOMS].reverse().find((z) => z < now - 0.01) ?? 0.5);
/** A canvas bigger than this fails or eats the memory (phones): such a page is drawn a little softer instead. */
export const MAX_CANVAS_PIXELS = 12_000_000;
export const canvasScale = (width: number, height: number, ratio: number) =>
  Math.min(ratio, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
