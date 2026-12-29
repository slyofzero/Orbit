"use client";
// The rendered text of an editor, with a size slider on its pictures: hover a picture (or tap it) and drag the
// slider on its top-left corner. The size is written back into the text (lib/images.ts setPictureSize), so the text
// stays the one truth. A picture grows and shrinks from that corner, so the slider never has to move. The slider
// fades in and out: once shown it stays mounted (just faded out and inert), so leaving can play the fade.

import { useRef, useState, type MouseEvent } from "react";
import { IconCrop } from "@/components/icons";
import { IconButton } from "@/components/ui/Button";
import { ImageCropDialog } from "@/components/ui/ImageCropDialog";
import { Rich } from "@/components/ui/Rich";
import { Slider } from "@/components/ui/Slider";
import { Tooltip } from "@/components/ui/Tooltip";
import { cx, useImageAdder, useImageResolver } from "@/components/utils";
import { pictureAt, pictureSizes, refToHash, replacePictureSrc, setPictureSize } from "@/lib/images";

type Picked = { index: number; top: number; left: number };
type CropTarget = { index: number; url: string; alt: string };

const CLOSE_MS = 200; // Dialog's fade-out

export function PicturePreview({
  text,
  onChange,
  onAddImage,
  block = true,
  className,
}: {
  text: string;
  /** receives the text with the new size (or cropped picture ref); leave out and the pictures get no controls */
  onChange?: (text: string) => void;
  /** optional override for saving a cropped picture; defaults to the nearest ImageProvider's adder */
  onAddImage?: (file: File) => Promise<string>;
  /** false = one run of text, as an option is shown (Rich without `block`) */
  block?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null); // where the slider is (kept while it fades out)
  const [shown, setShown] = useState(false);
  const [cropping, setCropping] = useState<CropTarget | null>(null);
  const [cropOpen, setCropOpen] = useState(false);

  const resolve = useImageResolver();
  const contextAdder = useImageAdder();
  const adder = onAddImage ?? contextAdder;

  /** The picture under the pointer (Rich marks each with data-picture; their order is the text's order). */
  const pick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-picture]");
    const index = el && box.current ? [...box.current.querySelectorAll("[data-picture]")].indexOf(el) : -1;
    // offsetTop / offsetLeft are measured from this box, which is `relative`
    if (!el || index < 0) return false;
    setPicked((p) => (p?.index === index ? p : { index, top: el.offsetTop + 8, left: el.offsetLeft + 8 }));
    setShown(true);
    return true;
  };
  const inside = (node: EventTarget | null) =>
    node instanceof Element && (!!bar.current?.contains(node) || !!node.closest("[data-picture]"));

  if (!onChange) return <Rich text={text} block={block} className={className} />;

  const pickedPic = picked ? pictureAt(text, picked.index) : null;
  const pickedHash = pickedPic ? refToHash(pickedPic.src) : null;
  const pickedUrl = pickedHash ? resolve(pickedHash) : undefined;
  const canCrop = !!adder && !!pickedUrl;

  const openCrop = () => {
    if (!picked || !pickedUrl) return;
    setCropping({ index: picked.index, url: pickedUrl, alt: pickedPic?.alt ?? "" });
    setCropOpen(true);
    setShown(false);
  };
  const closeCrop = () => {
    setCropOpen(false);
    setTimeout(() => setCropping(null), CLOSE_MS);
  };

  return (
    <div
      ref={box}
      className={`relative ${className ?? ""}`}
      onMouseOver={pick}
      onMouseOut={(e) => !inside(e.relatedTarget) && setShown(false)}
      onClick={(e) => !pick(e) && !inside(e.target) && setShown(false)} // a touch screen has no hover
    >
      <Rich text={text} block={block} />
      {picked && (
        <div
          ref={bar}
          inert={!shown}
          className={cx(
            "absolute z-10 flex items-center gap-2 rounded-[11px] border-2 border-line bg-sheet px-3 py-2 shadow-card",
            canCrop ? "w-[260px] max-w-[92%]" : "w-[220px] max-w-[90%]",
            "transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none",
            !shown && "pointer-events-none opacity-0",
          )}
          style={{ top: picked.top, left: picked.left }}
        >
          <div className="min-w-0 flex-1">
            <Slider
              label="Picture size"
              value={pictureSizes(text)[picked.index] ?? 100}
              min={10}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => onChange(setPictureSize(text, picked.index, v))}
            />
          </div>
          {canCrop && (
            <Tooltip content="Crop picture">
              <IconButton size="sm" variant="outline" label="Crop picture" onClick={openCrop}>
                <IconCrop className="size-4" />
              </IconButton>
            </Tooltip>
          )}
        </div>
      )}
      {cropping && adder && (
        <ImageCropDialog
          open={cropOpen}
          url={cropping.url}
          alt={cropping.alt}
          onClose={closeCrop}
          onSave={async (file) => {
            const nextRef = await adder(file);
            onChange(replacePictureSrc(text, cropping.index, nextRef));
          }}
        />
      )}
    </div>
  );
}
