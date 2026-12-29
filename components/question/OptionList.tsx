"use client";
import { useId, type CSSProperties } from "react";
import { IconCheck, IconX } from "@/components/icons";
import { Rich } from "@/components/ui";
import { cx } from "@/components/utils";
import { letter } from "@/components/question/format";
import { needsBlock } from "@/lib/markdown";

type Tone = "picked" | "right" | "wrong";

/** Flower mask used for single-answer option letters (from the mockup CSS `--fl`). */
const FLOWER_MASK: CSSProperties = {
  WebkitMask:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-20 -20 40 40'%3E%3Ccircle r='13.5'/%3E%3Ccircle cx='13.5' cy='0' r='6'/%3E%3Ccircle cx='-13.5' cy='0' r='6'/%3E%3Ccircle cx='0' cy='13.5' r='6'/%3E%3Ccircle cx='0' cy='-13.5' r='6'/%3E%3Ccircle cx='9.5' cy='9.5' r='6'/%3E%3Ccircle cx='-9.5' cy='9.5' r='6'/%3E%3Ccircle cx='9.5' cy='-9.5' r='6'/%3E%3Ccircle cx='-9.5' cy='-9.5' r='6'/%3E%3C/svg%3E\") center/contain no-repeat",
  mask: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-20 -20 40 40'%3E%3Ccircle r='13.5'/%3E%3Ccircle cx='13.5' cy='0' r='6'/%3E%3Ccircle cx='-13.5' cy='0' r='6'/%3E%3Ccircle cx='0' cy='13.5' r='6'/%3E%3Ccircle cx='0' cy='-13.5' r='6'/%3E%3Ccircle cx='9.5' cy='9.5' r='6'/%3E%3Ccircle cx='-9.5' cy='9.5' r='6'/%3E%3Ccircle cx='9.5' cy='-9.5' r='6'/%3E%3Ccircle cx='-9.5' cy='-9.5' r='6'/%3E%3C/svg%3E\") center/contain no-repeat",
};

const ROW_TONE: Record<Tone, string> = {
  picked: "bg-[color-mix(in_srgb,var(--accent)_15%,var(--sheet-2))] shadow-[inset_0_0_0_2px_var(--accent)]",
  right: "bg-[color-mix(in_srgb,var(--green)_17%,var(--sheet-2))] shadow-[inset_0_0_0_2px_var(--green)]",
  wrong: "bg-[color-mix(in_srgb,var(--red)_15%,var(--sheet-2))] shadow-[inset_0_0_0_2px_var(--red)]",
};

const TILE_TONE: Record<Tone, string> = {
  picked: "bg-accent text-on-accent",
  right: "bg-green text-sheet",
  wrong: "bg-red text-sheet",
};

/** The A/B/C/D choices of an mcq (single) or msq (multi) question. Every option is a separate flat row:
 *  a 40px flower for one right answer, a 32px rounded square for several. Picked = accent, right = green, wrong = red. */
export function OptionList({
  mode,
  options,
  picked,
  correct,
  onToggle,
}: {
  mode: "single" | "multi";
  options: string[];
  picked: number[];
  correct: number[] | null; // null = not revealed yet
  onToggle: (index: number) => void;
}) {
  const name = useId();
  const locked = correct !== null;
  const single = mode === "single";
  const duo = options.length > 0 && options.every((o) => o.length < 34);

  return (
    <fieldset className={cx("m-0 grid min-w-0 gap-3 border-0 p-0", duo && "min-[1201px]:grid-cols-2")}>
      <legend className="sr-only">{single ? "Pick one option" : "Pick every correct option"}</legend>
      {options.map((text, i) => {
        const isPicked = picked.includes(i);
        const isRight = locked && correct.includes(i);
        const isWrong = locked && isPicked && !correct.includes(i);
        const tone: Tone | null = isRight ? "right" : isWrong ? "wrong" : !locked && isPicked ? "picked" : null;
        const tag = isRight
          ? isPicked
            ? "Your answer, right"
            : single
              ? "Right answer"
              : "You missed this one"
          : isWrong
            ? "Your answer"
            : null;
        return (
          <label
            key={i}
            className={cx(
              "relative flex min-h-[56px] items-center gap-3 rounded-[9px] py-[7px] pr-[18px] pl-[9px] text-base text-ink transition-[transform,background-color,box-shadow] duration-200 max-[899px]:text-sm",
              locked ? "cursor-default" : "cursor-pointer",
              tone
                ? ROW_TONE[tone]
                : cx(
                    "bg-sheet-2 shadow-[inset_0_0_0_1px_var(--line)]",
                    !locked &&
                      "hover:translate-x-1 hover:bg-[color-mix(in_srgb,var(--ink)_9%,var(--sheet-2))] has-focus-visible:translate-x-1 has-focus-visible:bg-[color-mix(in_srgb,var(--ink)_9%,var(--sheet-2))]",
                  ),
            )}
          >
            <input
              type={single ? "radio" : "checkbox"}
              name={name}
              checked={isPicked}
              disabled={locked}
              onChange={() => onToggle(i)}
              className="pointer-events-none absolute opacity-0"
            />
            <span
              aria-hidden="true"
              style={single ? FLOWER_MASK : undefined}
              className={cx(
                "grid shrink-0 place-items-center font-display text-base leading-none font-semibold transition-colors duration-200",
                single ? "size-[40px]" : "m-1 size-[32px] rounded-[8px]",
                tone ? TILE_TONE[tone] : "bg-[color-mix(in_srgb,var(--ink)_14%,var(--sheet-2))] text-ink",
              )}
            >
              <span className="translate-y-[1px] leading-none">{letter(i)}</span>
            </span>
            <span className="min-w-0 flex-1 break-words">
              <span className="sr-only">Option {letter(i)}: </span>
              <Rich text={text} block={needsBlock(text)} />
            </span>
            {!single && (
              <span
                aria-hidden="true"
                className={cx(
                  "grid size-7 shrink-0 place-items-center rounded-[7px] border-2 [&_svg]:size-4",
                  isPicked && tone
                    ? tone === "picked"
                      ? "border-accent bg-accent text-on-accent"
                      : tone === "right"
                        ? "border-green bg-green text-sheet"
                        : "border-red bg-red text-sheet"
                    : "border-gray",
                )}
              >
                {isPicked && (isWrong ? <IconX /> : <IconCheck />)}
              </span>
            )}
            {tag && (
              <span className="ml-3 shrink-0 text-sm font-semibold whitespace-nowrap text-ink max-[899px]:ml-auto">
                {tag}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
