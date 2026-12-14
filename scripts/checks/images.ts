// check.ts section: images. Run: bun run check
import {
  FULL_CROP,
  clampCropRect,
  cropPixelBox,
  hashImage,
  imageHashes,
  imageProblem,
  imageRef,
  isFullCrop,
  pictureAt,
  pictureList,
  pictureSizes,
  refToHash,
  replacePictureSrc,
  setPictureSize,
  stepCropDrag,
} from "@/lib/images";
import { ok } from "@/scripts/checks/helpers";

console.log("images");
{
  const a = await hashImage(new TextEncoder().encode("picture"));
  const b = await hashImage(new TextEncoder().encode("picture"));
  const c = await hashImage(new TextEncoder().encode("other"));
  ok(a === b && a !== c && /^h[0-9a-f]{32}$/.test(a), "same bytes → same name, different bytes → different name");
  ok(refToHash(imageRef(a)) === a && refToHash("https://x") === null, "img:<hash> round trip");
  ok(
    imageProblem({ type: "text/plain", size: 10 }) !== null &&
      imageProblem({ type: "image/png", size: 6e6 }) !== null &&
      imageProblem({ type: "image/png", size: 1000 }) === null,
    "file checks: type and 5 MB limit",
  );
  ok(
    imageHashes(["a ![x](img:h1 50%) b ![y](img:h2)", null, "![x](img:h1) ![z](https://e.com/a.png)"]).join() ===
      "h1,h2",
    "imageHashes: each picture once, web pictures ignored",
  );
  const t = "a ![x](img:h1) b ![y](https://e.com/p.png 75%) c ![w](img:h3)";
  ok(pictureSizes(t).join() === ",75,", "pictureSizes: in order, null = full width");
  ok(
    pictureList(["a ![x \\] y](img:h1 50%) b", null, "![z](https://e.com/a.png) ![again](img:h1)"])
      .map((p) => `${p.alt}=${p.src}`)
      .join("|") === "x ] y=img:h1|z=https://e.com/a.png",
    "pictureList: every picture once, in order, web ones too, alt unescaped",
  );
  ok(
    setPictureSize(t, 0, 50) === "a ![x](img:h1 50%) b ![y](https://e.com/p.png 75%) c ![w](img:h3)" &&
      setPictureSize(t, 1, 100).includes("![y](https://e.com/p.png) c") &&
      setPictureSize(t, 2, 75).endsWith("![w](img:h3 75%)") &&
      setPictureSize(t, 9, 50) === t,
    "setPictureSize: changes only the chosen picture; 100% drops the tag",
  );
  const p1 = pictureAt(t, 1);
  ok(
    p1?.src === "https://e.com/p.png" && p1.width === 75 && pictureAt(t, -1) === null && pictureAt(t, 5) === null,
    "pictureAt: returns the indexed picture or null",
  );
  ok(
    replacePictureSrc(t, 1, "img:h9") === "a ![x](img:h1) b ![y](img:h9 75%) c ![w](img:h3)" &&
      replacePictureSrc(t, 0, "img:h8") === "a ![x](img:h8) b ![y](https://e.com/p.png 75%) c ![w](img:h3)" &&
      replacePictureSrc(t, 9, "img:h8") === t,
    "replacePictureSrc: swaps only the chosen picture src while keeping alt and size",
  );
  const clamped = clampCropRect({ x: -0.2, y: 0.99, w: 0.5, h: 0.5 }, 0.05);
  ok(
    clamped.x === 0 &&
      Math.abs(clamped.y - 0.95) < 1e-9 &&
      Math.abs(clamped.h - 0.05) < 1e-9 &&
      isFullCrop(FULL_CROP) &&
      !isFullCrop(clamped),
    "clampCropRect & isFullCrop: keeps crop inside [0, 1] with min span",
  );
  const px = cropPixelBox({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, 800, 400);
  ok(
    px !== null &&
      px.sx === 200 &&
      px.sy === 200 &&
      px.sw === 400 &&
      px.sh === 100 &&
      cropPixelBox(FULL_CROP, 0, 100) === null,
    "cropPixelBox: maps normalized rect to integer canvas pixels",
  );
  const moved = stepCropDrag(
    { kind: "move", startX: 0.2, startY: 0.2, origin: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } },
    0.9,
    0.9,
  );
  const resized = stepCropDrag(
    { kind: "resize", handle: "nw", startX: 0.2, startY: 0.2, origin: { x: 0.2, y: 0.2, w: 0.4, h: 0.4 } },
    0.1,
    0.1,
  );
  ok(
    Math.abs(moved.x - 0.5) < 1e-9 &&
      Math.abs(moved.y - 0.5) < 1e-9 &&
      Math.abs(resized.x - 0.1) < 1e-9 &&
      Math.abs(resized.w - 0.5) < 1e-9,
    "stepCropDrag: moves within bounds and resizes from handles",
  );
}
