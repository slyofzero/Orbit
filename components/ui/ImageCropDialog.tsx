"use client";
// In-place crop dialog for stored pictures (opened from PicturePreview's hover bar).
// Crops client-side on an offscreen <canvas> and hands the resulting File back to the caller (ImageStore),
// which saves it under its new content hash while PicturePreview keeps the existing alt text and % size.

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { Dialog } from "@/components/ui/Dialog";
import { Text } from "@/components/ui/Text";
import { FULL_CROP, clampCropRect, cropPixelBox, isFullCrop, type CropRect } from "@/lib/images";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
type Drag =
  | { kind: "move"; startX: number; startY: number; origin: CropRect }
  | { kind: "new"; startX: number; startY: number }
  | { kind: "resize"; handle: Handle; startX: number; startY: number; origin: CropRect };

const HANDLES: { id: Handle; cls: string }[] = [
  { id: "nw", cls: "-top-1.5 -left-1.5 cursor-nwse-resize" },
  { id: "n", cls: "-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize" },
  { id: "ne", cls: "-top-1.5 -right-1.5 cursor-nesw-resize" },
  { id: "e", cls: "top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize" },
  { id: "se", cls: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
  { id: "s", cls: "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize" },
  { id: "sw", cls: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  { id: "w", cls: "top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize" },
];

async function outputFormat(url: string): Promise<{ mime: string; ext: string; quality?: number }> {
  try {
    const type = (await fetch(url).then((r) => r.blob())).type;
    if (type === "image/jpeg") return { mime: "image/jpeg", ext: "jpg", quality: 0.92 };
    if (type === "image/webp") return { mime: "image/webp", ext: "webp", quality: 0.92 };
  } catch {
    // Fall back to PNG if the blob type cannot be read.
  }
  return { mime: "image/png", ext: "png" };
}

export function ImageCropDialog({
  open,
  url,
  alt,
  onSave,
  onClose,
}: {
  open: boolean;
  url: string;
  alt?: string;
  onSave: (file: File) => Promise<void>;
  onClose: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);

  const [crop, setCrop] = useState<CropRect>(FULL_CROP);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCrop(FULL_CROP);
    setError(null);
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    else setNatural(null);
  }, [open, url]);

  const toNorm = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!natural || saving) return;
    e.preventDefault();
    const pt = toNorm(e.clientX, e.clientY);
    const target = e.target as HTMLElement;
    const handle = target.closest<HTMLElement>("[data-handle]")?.dataset.handle as Handle | undefined;
    if (handle) {
      dragRef.current = { kind: "resize", handle, startX: pt.x, startY: pt.y, origin: crop };
    } else if (target.closest("[data-crop-box]")) {
      dragRef.current = { kind: "move", startX: pt.x, startY: pt.y, origin: crop };
    } else {
      dragRef.current = { kind: "new", startX: pt.x, startY: pt.y };
    }
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = toNorm(e.clientX, e.clientY);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    const min = 0.03;

    if (drag.kind === "move") {
      setCrop({
        x: Math.max(0, Math.min(1 - drag.origin.w, drag.origin.x + dx)),
        y: Math.max(0, Math.min(1 - drag.origin.h, drag.origin.y + dy)),
        w: drag.origin.w,
        h: drag.origin.h,
      });
      return;
    }

    if (drag.kind === "new") {
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const w = Math.max(min, Math.abs(pt.x - drag.startX));
      const h = Math.max(min, Math.abs(pt.y - drag.startY));
      setCrop(clampCropRect({ x, y, w, h }, min));
      return;
    }

    const o = drag.origin;
    let left = o.x;
    let top = o.y;
    let right = o.x + o.w;
    let bottom = o.y + o.h;
    if (drag.handle.includes("w")) left = Math.max(0, Math.min(right - min, o.x + dx));
    if (drag.handle.includes("e")) right = Math.min(1, Math.max(left + min, o.x + o.w + dx));
    if (drag.handle.includes("n")) top = Math.max(0, Math.min(bottom - min, o.y + dy));
    if (drag.handle.includes("s")) bottom = Math.min(1, Math.max(top + min, o.y + o.h + dy));
    setCrop(clampCropRect({ x: left, y: top, w: right - left, h: bottom - top }, min));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (stageRef.current?.hasPointerCapture(e.pointerId)) stageRef.current.releasePointerCapture(e.pointerId);
  };

  const save = async () => {
    const img = imgRef.current;
    if (!img || !natural || isFullCrop(crop) || saving) return;
    const box = cropPixelBox(crop, natural.w, natural.h);
    if (!box) return;

    setSaving(true);
    setError(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = box.sw;
      canvas.height = box.sh;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not prepare the image canvas.");
      ctx.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, box.sw, box.sh);

      const fmt = await outputFormat(url);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, fmt.mime, fmt.quality));
      if (!blob) throw new Error("Could not export the cropped picture.");
      const file = new File([blob], `crop.${fmt.ext}`, { type: fmt.mime });
      await onSave(file);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not crop that picture.");
    } finally {
      setSaving(false);
    }
  };

  const px = natural ? cropPixelBox(crop, natural.w, natural.h) : null;
  const unchanged = isFullCrop(crop);

  return (
    <Dialog
      open={open}
      onClose={saving ? () => {} : onClose}
      size="wide"
      title="Crop picture"
      footer={
        <>
          <Button variant="ghost" onClick={() => setCrop(FULL_CROP)} disabled={unchanged || saving} className="mr-auto">
            Reset
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={saving || !natural || unchanged}>
            Save crop
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Text variant="hint">
          Drag the corners or edges to trim extra space, or drag across the picture for a new box.
        </Text>
        <div className="grid place-items-center rounded-md border border-line bg-sheet-2 p-3">
          <div
            ref={stageRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative inline-block cursor-crosshair overflow-hidden select-none touch-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={url}
              alt={alt || "Picture to crop"}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0) setNatural({ w: img.naturalWidth, h: img.naturalHeight });
              }}
              draggable={false}
              className="pointer-events-none block max-h-[60vh] max-w-full select-none"
            />
            {natural && (
              <div
                data-crop-box
                className="absolute cursor-move border-2 border-accent"
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.w * 100}%`,
                  height: `${crop.h * 100}%`,
                  boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
                }}
              >
                <span className="pointer-events-none absolute inset-y-0 left-1/3 border-l border-sheet/35" />
                <span className="pointer-events-none absolute inset-y-0 left-2/3 border-l border-sheet/35" />
                <span className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-sheet/35" />
                <span className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-sheet/35" />
                {HANDLES.map((h) => (
                  <span
                    key={h.id}
                    data-handle={h.id}
                    className={`absolute size-3 rounded-xs border border-accent bg-sheet shadow-xs ${h.cls}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        {natural && px && (
          <Text variant="small">{`Original: ${natural.w} × ${natural.h} px · Cropped: ${px.sw} × ${px.sh} px`}</Text>
        )}
        {error && <Callout tone="caution">{error}</Callout>}
      </div>
    </Dialog>
  );
}
