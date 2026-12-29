// One question in a list on the sky (Programming, Bookmarks): a dot for where you are with it, its first line, where it
// is from, and a click opens it.

import NextLink from "next/link";
import type { ReactNode } from "react";
import { Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

export type LineState = "right" | "wrong" | "new";
const DOT: Record<LineState, string> = {
  right: "border-leaf bg-leaf",
  wrong: "border-red bg-red",
  new: "border-gray",
};

export function QuestionLine({
  href,
  state,
  say,
  title,
  sub,
  note,
  pill,
  word,
  dim = false,
}: {
  href: string;
  state: LineState;
  /** What the dot means, read out and shown on hover. */
  say: string;
  title: string;
  sub: string;
  /** Your own words about it, on a slip of yellow paper. */
  note?: string;
  pill?: ReactNode;
  /** A short word at the end: Solved, Tried, New. */
  word?: string;
  /** A suspended question. */
  dim?: boolean;
}) {
  return (
    <NextLink
      href={href}
      className={cx(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-[12px] bg-sheet-2 px-4 pt-[13px] text-ink no-underline transition-colors duration-150 hover:bg-line focus-visible:bg-line focus-visible:outline-none",
        note ? "pb-5" : "pb-[13px]",
        dim && "opacity-55",
      )}
    >
      <span
        role="img"
        aria-label={say}
        title={say}
        className={cx("mt-[7px] size-3 shrink-0 rounded-full border-2", DOT[state])}
      />
      <span className="min-w-0 flex-1 max-[899px]:flex-[1_1_calc(100%-40px)]">
        <Text as="span" className="block truncate font-medium max-[899px]:whitespace-normal">
          {title}
        </Text>
        <Text as="span" variant="small" className="block text-gray!">
          {sub}
        </Text>
        {note && (
          <span className="mt-3 inline-block max-w-full rounded-[3px] bg-[#ffe3a1] px-3.5 py-[7px] shadow-[3px_4px_0_#0002]">
            <Text as="span" className="block truncate font-hand text-base! leading-[1.4]! text-[#46301a]!">
              {note}
            </Text>
          </span>
        )}
      </span>
      {pill && <span className="max-[899px]:ml-[22px]">{pill}</span>}
      {word && (
        <Text as="span" className="min-w-[52px] text-gray!">
          {word}
        </Text>
      )}
    </NextLink>
  );
}
