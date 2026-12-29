import NextLink from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type StatusTone = "green" | "amber" | "red";

const DOT: Record<StatusTone, string> = { green: "bg-green", amber: "bg-amber", red: "bg-red" };

/** A small coloured dot (v1's topic rating: red new to you, amber shaky, green solid). `label` is read aloud
 *  and shown on hover. */
export function StatusDot({ tone, label }: { tone: StatusTone; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cx("block size-2.5 shrink-0 rounded-full", DOT[tone])}
    />
  );
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** A practice row: a lead (usually a `StatusDot`), a title, and a short `end` text. The row is its own
 *  progress bar: `good` percent of its width is tinted green, then `bad` percent red, then `skipped` percent grey
 *  (e.g. opened but never answered); the rest stays plain. `href` makes it a link, otherwise `onClick` makes it a
 *  button. `hint` is the hover text. */
export function ProgressRow({
  lead,
  title,
  end,
  good = 0,
  bad = 0,
  skipped = 0,
  hint,
  href,
  onClick,
  className,
}: {
  lead?: ReactNode;
  title: ReactNode;
  end?: ReactNode;
  good?: number; // 0-100: share tinted green
  bad?: number; // 0-100: share tinted red, after the green
  skipped?: number; // 0-100: share tinted grey, after the red
  hint?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
}) {
  const ok = clamp(good);
  const wrong = clamp(Math.min(bad, 100 - ok));
  const skip = clamp(Math.min(skipped, 100 - ok - wrong));
  const hasFill = ok + wrong + skip > 0;
  const cls = cx(
    "relative flex min-h-[44px] w-full cursor-pointer items-center gap-3 overflow-hidden rounded-[9px] px-3 py-2 text-left font-body text-ink no-underline transition-colors duration-100 hover:bg-sheet-2 focus-visible:bg-sheet-2 focus-visible:outline-none",
    className,
  );
  const inner = (
    <>
      {hasFill && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
          {ok > 0 && <span className="h-full bg-green/25" style={{ width: `${ok}%` }} />}
          {wrong > 0 && <span className="h-full bg-red/25" style={{ width: `${wrong}%` }} />}
          {skip > 0 && <span className="h-full bg-gray/20" style={{ width: `${skip}%` }} />}
        </span>
      )}
      <span className="relative flex min-w-0 flex-1 items-center gap-3">
        {lead}
        <span className="min-w-0 flex-1 leading-[1.3] font-semibold">{txt(title)}</span>
        {end && <span className="shrink-0 text-sm text-gray">{txt(end)}</span>}
      </span>
    </>
  );
  if (href)
    return (
      <NextLink href={href} className={cls} title={hint}>
        {inner}
      </NextLink>
    );
  return (
    <button type="button" className={cls} title={hint} onClick={onClick}>
      {inner}
    </button>
  );
}
