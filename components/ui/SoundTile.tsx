"use client";
import { Spinner } from "@/components/ui/Button";
import { IconPauseFill, IconPlay } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** One sound of a library: a click plays it, another stops it. `playing` tints it and moves its bars; `loading` shows a
 *  spinner until it can be heard. */
export function SoundTile({
  name,
  about,
  playing,
  loading = false,
  onClick,
}: {
  name: string;
  about: string;
  playing: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={playing}
      onClick={onClick}
      className={cx(
        "group flex w-full cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3 py-2.5 text-left transition-colors duration-150",
        playing ? "border-accent bg-accent-soft/75" : "border-line bg-sheet/70 hover:border-gray hover:bg-sheet-2/60",
      )}
    >
      <span
        className={cx(
          "grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150 [&_svg]:size-4",
          playing ? "bg-accent text-on-accent" : "bg-pad text-ink",
        )}
      >
        {playing && loading ? <Spinner /> : playing ? <IconPauseFill /> : <IconPlay />}
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-[0.92rem] leading-tight font-bold text-ink">{txt(name)}</span>
        <span className="text-[0.8rem] leading-snug text-gray">{txt(about)}</span>
      </span>
      {playing && !loading && (
        <span className="sound-bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  );
}
