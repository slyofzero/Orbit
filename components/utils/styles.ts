// Class lists shared by several components, so the same look is written once.
// (Plain strings: Tailwind finds the class names here like anywhere else.)
import { cx } from "@/components/utils/cx";

/** The frame of any field: ink box on paper with border, fill, hover, keyboard focus, disabled, and red border when aria-invalid. */
export const FIELD_FRAME =
  "min-h-[44px] rounded-[9px] border-2 border-line bg-sheet-2 transition-[border-color] duration-150 hover:border-gray focus-visible:border-gray focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-red";

/** A text input or text area. */
export const FIELD_BOX = cx(FIELD_FRAME, "w-full px-3 py-2 font-body text-base text-ink");

/** shape="box" for a field or a dropdown: same corners, fill and border, 36px min height, small medium-weight type. */
export const FIELD_FRAME_BOX =
  "min-h-[36px] rounded-[9px] border-2 border-line bg-sheet-2 font-body text-sm leading-none font-medium transition-[border-color] duration-150 hover:border-gray focus-visible:border-gray focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-red";
export const FIELD_BOX_SMALL = cx(
  FIELD_FRAME_BOX,
  "w-full px-3 py-1 text-ink placeholder:font-normal placeholder:text-gray",
);
/** A text area in the same look: the corners, fill and border of FIELD_FRAME_BOX, with reading-size type. */
export const AREA_BOX_SMALL =
  "w-full rounded-[9px] border-2 border-line bg-sheet-2 px-3 py-2 font-body text-sm leading-relaxed font-medium text-ink transition-[border-color] duration-150 placeholder:font-normal placeholder:text-gray hover:border-gray focus-visible:border-gray focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-red";

/** The button that opens a pop-up (date picker, dropdown). `open` gives it the hover look. */
export function triggerClass({
  open,
  empty,
  size = "md",
  shape = "field",
}: {
  open: boolean;
  empty: boolean;
  size?: "sm" | "md";
  shape?: "field" | "box";
}): string {
  return cx(
    shape === "box" ? FIELD_FRAME_BOX : FIELD_FRAME,
    "flex w-full cursor-pointer items-center justify-between gap-2.5 text-left font-body",
    shape === "box" ? "px-3 py-1" : size === "sm" ? "px-3 py-1.5 text-sm" : "px-3 py-2 text-base",
    empty ? "text-gray" : "text-ink",
    open && "border-gray",
  );
}
/** The chevron / calendar icon at the trigger's right end. */
export const triggerIconClass = (flipped = false, small = false) =>
  cx(
    small ? "size-[15px]" : "size-[18px]",
    "shrink-0 text-gray transition-transform duration-150",
    flipped && "rotate-180",
  );

/** A pop-up panel under its trigger (date picker, dropdown, filter menu). */
export const POPUP =
  "absolute top-[calc(100%+6px)] left-0 z-30 animate-pop-in rounded-[13px] border-2 border-line bg-sheet shadow-card";

/** Label, hint and error text around a field. */
export const LABEL = "text-base font-medium";
export const HINT = "text-sm text-gray";
export const ERROR = "text-sm font-medium text-red";
