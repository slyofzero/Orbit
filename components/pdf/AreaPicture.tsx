"use client";
// A small picture of a boxed area, drawn from the PDF when its card is shown (nothing is stored).

import { useEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PageRect } from "@/lib/pdf";

const WIDTH = 300;

export function AreaPicture({ doc, rect }: { doc: PDFDocumentProxy; rect: PageRect }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = rect.join();
  useEffect(() => {
    let live = true;
    let task: { cancel(): void } | null = null;
    const [page, x, y, w, h] = key.split(",").map(Number);
    void (async () => {
      const p = await doc.getPage(page);
      const base = p.getViewport({ scale: 1 });
      const scale = Math.min(3, WIDTH / Math.max(1, w * base.width)) * Math.min(2, window.devicePixelRatio || 1);
      const view = p.getViewport({ scale, offsetX: -x * base.width * scale, offsetY: -y * base.height * scale });
      const c = ref.current;
      if (!live || !c) return;
      c.width = Math.max(1, Math.round(w * base.width * scale));
      c.height = Math.max(1, Math.round(h * base.height * scale));
      const render = p.render({ canvas: c, viewport: view });
      task = render;
      await render.promise;
    })().catch(() => undefined);
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, key]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Marked area on page ${rect[0]}`}
      className="max-h-48 max-w-full rounded-sm border border-line bg-white object-contain"
    />
  );
}
