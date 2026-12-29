import type { ReactNode } from "react";
import { Rich } from "@/components/ui/Rich";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

export type TextVariant = "body" | "muted" | "small" | "hint" | "caption" | "error";

const VARIANT: Record<TextVariant, string> = {
  body: "text-ink",
  muted: "text-gray",
  small: "text-sm text-ink-2",
  hint: "text-sm text-gray",
  caption: "block text-sm font-semibold text-gray",
  error: "text-sm font-bold text-red",
};

/** Running text. Renders markdown + maths.
 *  body = normal reading text · muted = quieter · small = smaller · hint = help under a field ·
 *  caption = small label above a group · error = what went wrong.
 *  `block` = full markdown (paragraphs, lists…); needs a string. */
export function Text({
  variant = "body",
  as = "p",
  block = false,
  className,
  children,
}: {
  variant?: TextVariant;
  as?: "p" | "span" | "div";
  block?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const cls = cx(VARIANT[variant], className);
  if (block && typeof children === "string") return <Rich text={children} block className={cls} />;
  const Tag = as;
  return <Tag className={cls}>{txt(children)}</Tag>;
}

/** Inline code: shown exactly as written (no markdown or maths inside). `nowrap` keeps it on one line (an id in a
 *  table column, which would otherwise break wherever the column gets narrow). */
export function Code({ children, nowrap = false }: { children: string; nowrap?: boolean }) {
  return (
    <code
      className={cx(
        "rounded-[6px] bg-sheet-2 px-[7px] py-0.5 font-mono text-[0.88em] text-ink-2",
        nowrap ? "whitespace-nowrap" : "whitespace-pre-wrap wrap-anywhere",
      )}
    >
      {children}
    </code>
  );
}
