"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { City, Moon, Sky, Wall } from "@/components/rooftop";
import { Heading } from "@/components/ui/Heading";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** Whole-screen rooftop moment frame: still sky, city and wall behind a centred readable sheet.
 *  Scrolls inside itself on short phones and respects safe areas. Set `contained` to fill a
 *  positioned parent instead of the whole window (used in demos).
 *  `role="dialog"` over the whole window is a real locked pop-up: the page behind can't be clicked or reached with the
 *  keyboard, and Esc doesn't close it. */
export function Moment({
  title,
  subtitle,
  art,
  children,
  actions,
  contained = false,
  role,
  className,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  art?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  contained?: boolean;
  role?: "dialog" | "status" | "alert";
  className?: string;
}) {
  const titleId = useId();
  const popup = useRef<HTMLDialogElement>(null);
  const locked = role === "dialog" && !contained;
  useEffect(() => {
    if (locked && !popup.current?.open) popup.current?.showModal();
  }, [locked]);

  const frame = (
    <div
      data-paused=""
      role={locked ? undefined : role}
      aria-labelledby={role === "dialog" && !locked && title ? titleId : undefined}
      className={cx(
        contained ? "absolute inset-0" : "fixed inset-0 z-50",
        "overflow-y-auto overscroll-contain bg-sky-1 text-ink",
        className,
      )}
    >
      {/* Still rooftop backdrop */}
      <div aria-hidden="true" className="pointer-events-none sticky top-0 h-0 w-full overflow-visible">
        <div
          className={cx(
            contained ? "absolute inset-x-0 top-0 h-full min-h-[640px]" : "fixed inset-0",
            "overflow-hidden bg-[linear-gradient(var(--sky-1)_18%,var(--sky-2)_55%,var(--sky-3)_76%,var(--sky-4)_91%)]",
          )}
        >
          <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" className="block size-full">
            <Sky width={1200} height={800} kites={false} drift={false} />
            <g transform="translate(970 190) scale(0.72)">
              <Moon />
            </g>
            <City width={1200} height={800} />
            <Wall width={1200} height={800} />
          </svg>
        </div>
      </div>

      {/* Scrollable centred sheet */}
      <div
        className={cx(
          "relative flex min-h-full w-full items-center justify-center",
          "pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]",
          "pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]",
        )}
      >
        <div className="my-auto grid w-full max-w-[560px] justify-items-start gap-3 rounded-[14px] bg-sheet p-7 text-ink shadow-[0_6px_0_var(--wood-dark)] max-sm:p-5">
          {art && <div className="shrink-0">{art}</div>}
          {title && (
            <Heading level={2} id={titleId} className="w-full text-xl font-semibold break-words text-ink">
              {title}
            </Heading>
          )}
          {subtitle && <div className="w-full text-base text-gray">{txt(subtitle)}</div>}
          {children && <div className="grid w-full gap-3 text-base text-ink">{txt(children)}</div>}
          {actions && <div className="flex w-full flex-wrap items-center gap-3 pt-1">{actions}</div>}
        </div>
      </div>
    </div>
  );
  if (!locked) return frame;
  return (
    <dialog
      ref={popup}
      aria-labelledby={title ? titleId : undefined}
      className="m-0 size-full max-h-none max-w-none border-0 bg-transparent p-0"
      onCancel={(e) => e.preventDefault()}
      // the browser closed it itself (an Esc it wouldn't let us cancel): it must be finished first, so open it again
      onClose={(e) => e.currentTarget.showModal()}
    >
      {frame}
    </dialog>
  );
}
