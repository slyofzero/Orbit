// The PDF reader's rules (lib/pdf.ts), and that the pdf.js served from public/pdfjs/ is the installed one.
import { existsSync, readFileSync } from "node:fs";
import {
  byPlace,
  canvasScale,
  findInPage,
  inRect,
  MAX_CANVAS_PIXELS,
  mergeRects,
  notesAsText,
  pdfProblem,
  stepZoom,
  tidyQuote,
  type PageRect,
} from "@/lib/pdf";
import { ok } from "@/scripts/checks/helpers";
import { PDFJS_FILES, PDFJS_FROM, PDFJS_TO } from "@/scripts/pdfjs";

console.log("pdf reader");
{
  const line: PageRect[] = [
    [1, 0.1, 0.2, 0.2, 0.02],
    [1, 0.3, 0.2, 0.2, 0.02],
    [1, 0.1, 0.2, 0.2, 0.02],
  ];
  const m = mergeRects(line);
  ok(m.length === 1 && m[0].join() === "1,0.1,0.2,0.4,0.02", "a selection's boxes become one per line");
  ok(mergeRects([line[0], [1, 0.1, 0.23, 0.2, 0.02]]).length === 2, "…two lines stay two");
  ok(mergeRects([line[0], [1, 0.6, 0.2, 0.2, 0.02]]).length === 2, "…and so do two columns");
  ok(mergeRects([line[0], [2, 0.1, 0.2, 0.2, 0.02]]).length === 2, "…and two pages");
  ok(!mergeRects([[1, 0.1, 0.2, 0, 0.02]]).length, "…an empty box is dropped");
  ok(inRect(line[0], 1, 0.2, 0.21) && !inRect(line[0], 2, 0.2, 0.21) && !inRect(line[0], 1, 0.5, 0.21), "a click finds its highlight"); // prettier-ignore

  const at = (page: number, y?: number) => ({ page, rects: y === undefined ? [] : [[page, 0, y, 1, 0.1] as PageRect] });
  const order = [at(2, 0.1), at(1, 0.8), at(1, 0.2), at(1)].sort(byPlace);
  ok(
    order.map((o) => `${o.page}:${o.rects[0]?.[2] ?? "-"}`).join() === "1:-,1:0.2,1:0.8,2:0.1",
    "notes in reading order",
  );

  const hits = findInPage(["Paper bo", "ats float. ", "PAPER  BOATS"], "paper boats");
  ok(hits.length === 2, "find ignores case, spaces and where the PDF cut its text");
  ok(hits[0].start.item === 0 && hits[0].end.item === 1 && hits[0].end.offset === 3, "…and knows where each one is");
  ok(!findInPage(["abc"], "  ").length && !findInPage([], "a").length, "nothing to find, nothing found");
  ok(findInPage(["İx boat"], "boat")[0].start.offset === 3, "letters that grow in lower case don't shift the place");

  ok(tidyQuote("a float-\ning  boat\nsails") === "a floating boat sails", "a quote reads as one line");
  const text = notesAsText("Boats", " They float ", [
    { page: 3, label: "Result", quote: "It floats", body: "Why?" },
    { page: null, time: "1:05", label: "Note", quote: null, body: "Look" },
  ]);
  ok(/# Boats\n\n\*\*The main point:\*\* They float\n\n\*\*Result\*\* \(page 3\)\n\n> It floats\n\nWhy\?\n\n\*\*Note\*\* \(1:05\)/.test(text), "Copy notes writes them out"); // prettier-ignore

  ok(stepZoom(1, 1) === 1.1 && stepZoom(1.03, -1) === 1 && stepZoom(4, 1) === 4 && stepZoom(0.5, -1) === 0.5, "zoom steps, and its ends"); // prettier-ignore
  const s = canvasScale(5000, 5000, 3);
  ok(
    s * s * 25e6 <= MAX_CANVAS_PIXELS + 1 && canvasScale(600, 800, 2) === 2,
    "a huge page is drawn softer, not too big",
  );
  const err = (name: string) => pdfProblem(Object.assign(new Error("x"), { name }));
  ok(/damaged/.test(err("InvalidPDFException")) && /password/.test(err("PasswordException")) && /again/.test(pdfProblem(1)), "a PDF that won't open says why"); // prettier-ignore

  const same = PDFJS_FILES.every((f) => {
    const copy = `${PDFJS_TO}/${f.split("/").pop()}`;
    return existsSync(copy) && readFileSync(copy).equals(readFileSync(`${PDFJS_FROM}/${f}`));
  });
  ok(same, "public/pdfjs is the installed pdf.js (else: bun run pdfjs)");
}
