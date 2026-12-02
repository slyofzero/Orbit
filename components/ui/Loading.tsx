import { Spinner } from "@/components/ui/Button";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

/** Holds a page's (or a panel's) place while its data loads, so a page change shows at once and the data
 *  follows. Invisible for the first 250 ms, then fades in: a quick load never flashes it.
 *  page = a tall block for a whole page or tab · inline = a small row inside a card. */
export function Loading({
  label = "Loading…",
  size = "page",
  className,
}: {
  label?: string;
  size?: "page" | "inline";
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        "flex items-center justify-center gap-3 text-gray motion-safe:animate-loading-in",
        size === "page" ? "min-h-[40vh] w-full flex-col text-[0.95rem]" : "py-4 text-[0.9rem]",
        className,
      )}
    >
      <span className={size === "page" ? "text-[1.6rem]" : "text-[1.1rem]"}>
        <Spinner special />
      </span>
      <span>{txt(label)}</span>
    </div>
  );
}
