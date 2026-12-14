// Picture references. A picture is stored once, named by a hash of its bytes, and text refers to it
// as `img:<hash>` (e.g. ![graph](img:h3f9a…)). Never put base64 picture data inside text.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB per picture
/** A stored picture no question uses is deleted (`image.sweep`) only once it is this old: a picture added in the
 *  editor is saved before its question is, so a fresh one is never swept away mid-edit. */
export const UNUSED_IMAGE_GRACE_MS = 24 * 60 * 60 * 1000;
/** The database worker sweeps unused pictures when it opens, then this often. */
export const IMAGE_SWEEP_EVERY_MS = 60 * 60 * 1000;

/** "h" + the first 32 hex characters of the SHA-256 of the bytes. Same picture → same name. */
export async function hashImage(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return "h" + hex.slice(0, 32);
}

export const imageRef = (hash: string) => `img:${hash}`;

/** "img:h3f9a…" → "h3f9a…"; anything else → null. */
export const refToHash = (src: string) => (src.startsWith("img:") ? src.slice(4) : null);

/** Why a file can't be used as a picture, or null if it is fine. */
export function imageProblem(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) return "That file is not a picture. Use a PNG, JPG, GIF, WebP or SVG.";
  if (file.size > MAX_IMAGE_BYTES) return "That picture is larger than 5 MB. Make it smaller and try again.";
  return null;
}

/** The picture names (`img:<hash>`) used in these texts, each once, in order of appearance. */
export function imageHashes(texts: readonly (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const t of texts)
    for (const m of (t ?? "").matchAll(/\]\(img:([A-Za-z0-9_-]+)(?:\s+\d{1,3}%)?\)/g)) out.add(m[1]);
  return [...out];
}

/** A markdown picture `![alt](img:<hash> or https://…)` with its optional size (`50%`), as the parser reads it. */
const PICTURE = /!\[((?:\\.|[^\]\\])*)\]\(\s*(img:[A-Za-z0-9_-]+|https?:\/\/[^\s)]+)(?:\s+(\d{1,3})%)?\s*\)/g;

/** Every picture in these texts (`img:<hash>` or a web address), each once, in order of appearance, with its alt text. */
export function pictureList(texts: readonly (string | null | undefined)[]): { alt: string; src: string }[] {
  const out = new Map<string, string>();
  for (const t of texts)
    for (const m of (t ?? "").matchAll(PICTURE)) if (!out.has(m[2])) out.set(m[2], m[1].replace(/\\(.)/g, "$1"));
  return [...out].map(([src, alt]) => ({ alt, src }));
}

/** The size (percent of the line) of each picture in the text, in order; null = full width. */
export function pictureSizes(text: string): (number | null)[] {
  return [...text.matchAll(PICTURE)].map((m) => (m[3] ? Number(m[3]) : null));
}

/** The text with the `index`-th picture set to `percent` (100 or more = full width, which needs no tag). */
export function setPictureSize(text: string, index: number, percent: number): string {
  let i = -1;
  return text.replace(PICTURE, (all, alt: string, src: string) =>
    ++i === index ? `![${alt}](${src}${percent < 100 ? ` ${Math.max(10, Math.round(percent))}%` : ""})` : all,
  );
}

/** The `index`-th picture in the text, or null if out of range. */
export function pictureAt(text: string, index: number): { alt: string; src: string; width: number | null } | null {
  if (index < 0) return null;
  let i = 0;
  for (const m of text.matchAll(PICTURE)) {
    if (i++ === index) return { alt: m[1].replace(/\\(.)/g, "$1"), src: m[2], width: m[3] ? Number(m[3]) : null };
  }
  return null;
}

/** The text with the `index`-th picture's source replaced, keeping its alt text and size. */
export function replacePictureSrc(text: string, index: number, newSrc: string): string {
  let i = -1;
  return text.replace(PICTURE, (all, alt: string, _src: string, size: string | undefined) =>
    ++i === index ? `![${alt}](${newSrc}${size ? ` ${size}%` : ""})` : all,
  );
}

/** Normalized [0, 1] crop rectangle relative to an image's natural dimensions. */
export type CropRect = { x: number; y: number; w: number; h: number };

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

/** Clamps a normalized crop rectangle inside [0, 1] with at least `minSpan` width and height. */
export function clampCropRect(rect: CropRect, minSpan = 0.02): CropRect {
  const span = Math.max(0.001, Math.min(1, minSpan));
  const x = Math.max(0, Math.min(1 - span, rect.x));
  const y = Math.max(0, Math.min(1 - span, rect.y));
  const w = Math.max(span, Math.min(1 - x, rect.w));
  const h = Math.max(span, Math.min(1 - y, rect.h));
  return { x, y, w, h };
}

/** True when the crop covers effectively the whole image (nothing trimmed). */
export function isFullCrop(rect: CropRect): boolean {
  return rect.x <= 0.001 && rect.y <= 0.001 && rect.w >= 0.999 && rect.h >= 0.999;
}

/** Converts a normalized crop rectangle to integer source-pixel bounds for `<canvas>` drawImage. */
export function cropPixelBox(
  rect: CropRect,
  naturalWidth: number,
  naturalHeight: number,
): { sx: number; sy: number; sw: number; sh: number } | null {
  if (naturalWidth <= 0 || naturalHeight <= 0) return null;
  const r = clampCropRect(rect, 1 / Math.max(naturalWidth, naturalHeight));
  const sx = Math.max(0, Math.min(naturalWidth - 1, Math.round(r.x * naturalWidth)));
  const sy = Math.max(0, Math.min(naturalHeight - 1, Math.round(r.y * naturalHeight)));
  const sw = Math.max(1, Math.min(naturalWidth - sx, Math.round(r.w * naturalWidth)));
  const sh = Math.max(1, Math.min(naturalHeight - sy, Math.round(r.h * naturalHeight)));
  return { sx, sy, sw, sh };
}

export type CropHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type CropDrag =
  | { kind: "move"; startX: number; startY: number; origin: CropRect }
  | { kind: "new"; startX: number; startY: number }
  | { kind: "resize"; handle: CropHandle; startX: number; startY: number; origin: CropRect };

/** Computes the next normalized crop rectangle during a pointer drag. */
export function stepCropDrag(drag: CropDrag, x: number, y: number, minSpan = 0.03): CropRect {
  const dx = x - drag.startX;
  const dy = y - drag.startY;
  if (drag.kind === "move") {
    return {
      x: Math.max(0, Math.min(1 - drag.origin.w, drag.origin.x + dx)),
      y: Math.max(0, Math.min(1 - drag.origin.h, drag.origin.y + dy)),
      w: drag.origin.w,
      h: drag.origin.h,
    };
  }
  if (drag.kind === "new") {
    return clampCropRect(
      {
        x: Math.min(drag.startX, x),
        y: Math.min(drag.startY, y),
        w: Math.max(minSpan, Math.abs(dx)),
        h: Math.max(minSpan, Math.abs(dy)),
      },
      minSpan,
    );
  }
  const o = drag.origin;
  let left = o.x;
  let top = o.y;
  let right = o.x + o.w;
  let bottom = o.y + o.h;
  if (drag.handle.includes("w")) left = Math.max(0, Math.min(right - minSpan, o.x + dx));
  if (drag.handle.includes("e")) right = Math.min(1, Math.max(left + minSpan, o.x + o.w + dx));
  if (drag.handle.includes("n")) top = Math.max(0, Math.min(bottom - minSpan, o.y + dy));
  if (drag.handle.includes("s")) bottom = Math.min(1, Math.max(top + minSpan, o.y + o.h + dy));
  return clampCropRect({ x: left, y: top, w: right - left, h: bottom - top }, minSpan);
}
