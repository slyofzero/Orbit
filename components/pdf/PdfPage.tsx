"use client";
// One page of a PDF: the drawing (canvas), its words on top (pdf.js text layer) and the marks between them. It draws
// only while `near` the part being read, and gives its memory back when it is not, so a 500-page PDF stays light.

import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cx } from "@/components/utils";
import { canvasScale, findInPage, loadPdfJs, type PageRect } from "@/lib/pdf";
import { labelOf, type ReaderMark } from "@/components/pdf/types";

export interface PageSize {
  width: number;
  height: number;
}

export const PdfPage = memo(function PdfPage({
  doc,
  page,
  size,
  scale,
  near,
  marks,
  found,
  query,
  hit,
  onSize,
  onHitAt,
  onNoText,
}: {
  doc: PDFDocumentProxy;
  page: number;
  size: PageSize; // at 100%
  scale: number;
  near: boolean;
  marks: ReaderMark[];
  /** the mark just jumped to */
  found: { id: string; key: number } | null;
  query: string;
  /** which match on this page is the current one */
  hit: number | null;
  onSize: (page: number, size: PageSize) => void;
  /** where the current match is, to scroll to: its top as a part of the page */
  onHitAt: (page: number, top: number) => void;
  onNoText: (page: number, empty: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const layer = useRef<{ divs: HTMLElement[]; strings: string[] } | null>(null);
  const [drawn, setDrawn] = useState(0); // goes up when the words are there
  const [matches, setMatches] = useState<PageRect[][]>([]);
  const width = Math.floor(size.width * scale);
  const height = Math.floor(size.height * scale);

  useEffect(() => {
    if (!near) return;
    let live = true;
    let task: { cancel(): void } | null = null;
    let words: { cancel(): void } | null = null;
    const c = canvas.current!;
    const t = text.current!;
    void (async () => {
      const pdfjs = await loadPdfJs();
      const p = await doc.getPage(page);
      if (!live) return;
      const base = p.getViewport({ scale: 1 });
      if (Math.abs(base.width - size.width) > 0.5 || Math.abs(base.height - size.height) > 0.5)
        return onSize(page, { width: base.width, height: base.height }); // comes back with the right size
      const view = p.getViewport({ scale });
      const ratio = canvasScale(view.width, view.height, window.devicePixelRatio || 1);
      // drawn aside, then shown at once: no white flash while zooming
      const next = document.createElement("canvas");
      next.width = Math.max(1, Math.floor(view.width * ratio));
      next.height = Math.max(1, Math.floor(view.height * ratio));
      const render = p.render({ canvas: next, viewport: view, transform: [ratio, 0, 0, ratio, 0, 0] });
      task = render;
      await render.promise;
      if (!live) return;
      c.width = next.width;
      c.height = next.height;
      c.getContext("2d")!.drawImage(next, 0, 0);
      next.width = next.height = 0;
      t.replaceChildren();
      const content = await p.getTextContent();
      if (!live) return;
      onNoText(page, !content.items.some((i) => "str" in i && i.str.trim()));
      const tl = new pdfjs.TextLayer({ textContentSource: content, container: t, viewport: view });
      words = tl;
      await tl.render();
      if (!live) return;
      layer.current = { divs: tl.textDivs, strings: tl.textContentItemsStr };
      setDrawn((n) => n + 1);
    })().catch(() => undefined); // cancelled, or a page that can't be drawn: it stays white
    return () => {
      live = false;
      task?.cancel();
      words?.cancel();
    };
  }, [doc, page, near, scale, size.width, size.height, onSize, onNoText]);

  // far away again: give the memory back
  useEffect(() => {
    if (near) return;
    const c = canvas.current!;
    c.width = c.height = 0;
    text.current!.replaceChildren();
    layer.current = null;
    setMatches([]);
  }, [near]);

  /** Words of this page, as boxes over it: one list per match. */
  const boxesOf = useCallback(
    (words: string): PageRect[][] => {
      const l = layer.current;
      const frame = box.current?.getBoundingClientRect();
      if (!l || !frame || !words.trim()) return [];
      return findInPage(l.strings, words).map((m) => {
        const from = l.divs[m.start.item]?.firstChild;
        const to = l.divs[m.end.item]?.firstChild;
        if (!from || !to) return [];
        const range = document.createRange();
        range.setStart(from, Math.min(m.start.offset, from.textContent!.length));
        range.setEnd(to, Math.min(m.end.offset, to.textContent!.length));
        return [...range.getClientRects()].map(
          (r): PageRect => [
            page,
            (r.left - frame.left) / frame.width,
            (r.top - frame.top) / frame.height,
            r.width / frame.width,
            r.height / frame.height,
          ],
        );
      });
    },
    [page],
  );
  // the find box's matches on this page
  useEffect(() => setMatches(boxesOf(query)), [drawn, query, boxesOf]);

  // a mark that came with its words but not their place: look the words up
  const [placed, setPlaced] = useState<Record<string, PageRect[]>>({});
  useEffect(() => {
    if (!drawn) return;
    const lost = marks.filter((m) => m.page === page && m.quote && !m.rects.length);
    setPlaced(Object.fromEntries(lost.map((m) => [m.id, boxesOf(m.quote!)[0] ?? []])));
  }, [drawn, marks, page, boxesOf]);

  useEffect(() => {
    const r = hit === null ? undefined : matches[hit]?.[0];
    if (r) onHitAt(page, r[2]);
  }, [hit, matches, page, onHitAt]);

  const place = (r: PageRect) => ({
    left: `${r[1] * 100}%`,
    top: `${r[2] * 100}%`,
    width: `${r[3] * 100}%`,
    height: `${r[4] * 100}%`,
  });
  return (
    <div
      ref={box}
      data-page={page}
      role="group"
      aria-label={`Page ${page}`}
      className="relative mx-auto bg-white shadow-card"
      style={{ width, height, "--pdf-scale": scale } as React.CSSProperties}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div aria-hidden="true" className="absolute inset-0 mix-blend-multiply">
        {marks.map((m) =>
          (m.rects.length ? m.rects : (placed[m.id] ?? []))
            .filter((r) => r[0] === page)
            .map((r, i) => (
              <span
                key={`${m.id}-${i}-${found?.id === m.id ? found.key : 0}`}
                className={cx("absolute rounded-[2px]", found?.id === m.id && "pdf-found")}
                style={{
                  ...place(r),
                  ...(m.kind === "class"
                    ? {
                        background: "color-mix(in srgb, #7c3aed 14%, transparent)",
                        boxShadow: m.quote ? "inset 0 -2px 0 #7c3aed" : "inset 0 0 0 2px #7c3aed",
                      }
                    : m.quote
                      ? { background: `color-mix(in srgb, ${labelOf(m.label!).ink} 42%, transparent)` }
                      : { boxShadow: `inset 0 0 0 2px ${labelOf(m.label!).ink}` }),
                }}
              />
            )),
        )}
        {matches.flatMap((rects, i) =>
          rects.map((r, k) => (
            <span
              key={`f${i}-${k}`}
              className="absolute rounded-[2px]"
              style={{ ...place(r), background: i === hit ? "rgb(255 140 0 / 0.65)" : "rgb(255 207 63 / 0.55)" }}
            />
          )),
        )}
      </div>
      <div ref={text} className="pdf-text" />
    </div>
  );
});
