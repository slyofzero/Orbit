"use client";
// A Hub poster card straight on the sky: drawn cover on top, name, who made it, size/count, and one button (or
// "Your plan now" / "In your Orbit" in leaf green). Clicking the cover or title opens its details (HubDetails).

import { HubCover, type HubTone } from "@/components/hub/HubCover";
import { Button, Spinner } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { hubCount, hubShelf, type HubEntry } from "@/lib/hub";

export function HubCard({
  entry,
  tone,
  have,
  loading,
  disabled,
  programming = false,
  onOpen,
  onAdd,
  className,
}: {
  entry: HubEntry;
  tone: HubTone;
  have: boolean;
  loading: boolean;
  disabled: boolean;
  programming?: boolean;
  onOpen: () => void;
  onAdd: () => void;
  className?: string;
}) {
  const isPlan = entry.kind === "plan";
  const statusLabel = isPlan ? "Your plan now" : "In your Orbit";
  const actionLabel = isPlan ? "Use this plan" : "Add";

  return (
    <article className={cx("flex min-w-0 flex-col gap-2.5", className)}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${entry.name}: see details`}
        className="group grid cursor-pointer gap-2 rounded-[14px] text-left focus-visible:outline-none"
      >
        <HubCover
          shelf={programming ? "programming" : hubShelf(entry)}
          tone={tone}
          className="aspect-[5/4] w-full rounded-[5px] transition-transform duration-200 group-hover:-rotate-[1.5deg] group-focus-visible:-rotate-[1.5deg]"
        />
        <div className="grid min-w-0 gap-0.5">
          <span className="line-clamp-2 font-display text-[20px] leading-[1.25] font-semibold text-on-sky">
            {txt(entry.name)}
          </span>
          {entry.group && <span className="truncate text-[14px] leading-[1.4] text-on-sky-2">{txt(entry.group)}</span>}
          <span className="text-[14px] leading-[1.4] text-on-sky-2">{txt(hubCount(entry))}</span>
        </div>
      </button>

      <div className="mt-auto">
        {have ? (
          <div className="grid min-h-[40px] place-items-center px-2 text-center text-[16px] font-semibold text-leaf-dark dark:text-leaf">
            <span>{txt(statusLabel)}</span>
          </div>
        ) : (
          <Button
            variant="secondary"
            size="md"
            block
            disabled={disabled}
            loading={loading}
            onClick={onAdd}
            className="min-h-[40px]! w-full! rounded-[9px]! border-0! bg-transparent! text-[16px]! font-semibold! text-on-sky! shadow-[inset_0_0_0_2px_var(--gray)]! hover:bg-sheet-2/40! focus-visible:bg-sheet-2/40!"
          >
            {loading ? <Spinner /> : actionLabel}
          </Button>
        )}
      </div>
    </article>
  );
}
