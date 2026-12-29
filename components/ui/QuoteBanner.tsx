"use client";
import { useState } from "react";
import { IconRefresh } from "@/components/icons";
import { cx, txt } from "@/components/utils";

/**
 * A plain cream paper strip with a quote in handwriting and a button for the next one.
 * `size="sm"` is the slimmer version that sits next to the dashboard greeting.
 * Which quote to show is up to the caller (`quote`, `onNext`).
 */
export function QuoteBanner({
  quote,
  onNext,
  size = "md",
}: {
  quote: string;
  onNext?: () => void;
  size?: "md" | "sm";
}) {
  const [spin, setSpin] = useState(0);
  const sm = size === "sm";
  return (
    <aside
      aria-label="A thought for today"
      className={cx(
        "relative flex items-center rounded-[14px] border-2 border-line bg-sheet text-ink",
        sm ? "gap-3 px-4 py-2.5" : "min-h-[84px] gap-4 px-5 py-4 max-[760px]:gap-3 max-[760px]:px-4 max-[760px]:py-3.5",
      )}
    >
      <svg
        viewBox="0 0 48 36"
        aria-hidden="true"
        className={cx(
          "relative flex-none self-start fill-accent/35",
          sm ? "mt-0.5 w-[20px]" : "mt-1 w-[28px] max-[760px]:w-[22px]",
        )}
      >
        <path d="M0 36V20C0 8 6 1 18 0v7c-6 1-9 5-9 11h9v18H0zm28 0V20C28 8 34 1 46 0v7c-6 1-9 5-9 11h9v18H28z" />
      </svg>
      <span
        key={quote}
        className={cx(
          "relative min-w-0 flex-1 animate-card-in font-hand text-lg leading-[1.35] font-normal break-words text-balance text-ink",
        )}
      >
        {txt(quote)}
      </span>
      {onNext && (
        <button
          type="button"
          aria-label="Show another quote"
          title="Another quote"
          onClick={() => {
            setSpin((n) => n + 1);
            onNext();
          }}
          className={cx(
            "relative grid flex-none cursor-pointer place-items-center rounded-[9px] bg-sheet-2 text-ink transition-colors duration-150 hover:bg-line focus-visible:bg-line focus-visible:outline-none",
            sm ? "size-9 [&_svg]:size-[17px]" : "size-10 [&_svg]:size-5",
          )}
        >
          <span
            className="grid transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
            style={{ transform: `rotate(${spin * 180}deg)` }}
          >
            <IconRefresh />
          </span>
        </button>
      )}
    </aside>
  );
}
