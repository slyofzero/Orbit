import type { ReactNode } from "react";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

/** A 2px solid horizontal line between sections, optionally with a label in it ("or", "Week 2", …). */
export function Divider({ label, align = "center" }: { label?: ReactNode; align?: "center" | "start" }) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      className={cx(
        "my-[18px] flex w-full items-center gap-3 font-body text-sm font-medium text-gray",
        "before:min-w-3 before:flex-1 before:border-t-2 before:border-line before:content-[''] after:min-w-3 after:flex-1 after:border-t-2 after:border-line after:content-['']",
        !label && "after:hidden",
        !!label && align === "start" && "before:flex-[0_0_20px]",
      )}
    >
      {label && <span className="max-w-[70%] flex-none text-center break-words">{txt(label)}</span>}
    </div>
  );
}
