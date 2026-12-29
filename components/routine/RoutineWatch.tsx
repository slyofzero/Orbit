"use client";
// One video or page link inside a routine step: a YouTube video plays inside Orbit with speed/captions/resume
// (VideoClip), and its parts sit beside it as a clickable chapter list. Non-YouTube links open in a new tab.

import { useState } from "react";
import { Button, Link, Rich, VideoClip } from "@/components/ui";
import { IconClock, IconExternal, IconPlay } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { useQuery } from "@/lib/db/client";
import { clipRange, clipTime, linkAt, type RoutineLink } from "@/lib/routineFile";
import { videoDefaults, youtubeId } from "@/lib/video";

const partTime = ({ from, to }: RoutineLink["parts"][number]) =>
  to == null ? clipRange(from, to) : `${clipTime(from)} to ${clipTime(to)}`;

export function RoutineWatch({
  link,
  open,
  onOpen,
}: {
  link: RoutineLink;
  open: boolean;
  onOpen: (show: boolean) => void;
}) {
  const video = youtubeId(link.url);
  const settings = useQuery("settings.all").data;
  const [goTo, setGoTo] = useState<{ part: number; key: number } | null>(null);
  const range = link.parts.length === 1 ? clipRange(link.parts[0].from, link.parts[0].to) : "";

  if (!video) {
    return (
      <Link
        href={linkAt(link.url, link.parts[0]?.from)}
        variant="subtle"
        className="flex items-start gap-3 rounded-[14px] border border-line bg-sheet px-4 py-3 text-ink no-underline! hover:border-accent"
      >
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <IconExternal className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold text-ink">
            <Rich text={link.title} />
          </span>
          {range && (
            <span className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-accent tabular-nums">
              <IconClock className="size-3.5" />
              <Rich text={range} />
            </span>
          )}
          {link.note && (
            <span className="mt-0.5 block text-sm text-gray">
              <Rich text={link.note} />
            </span>
          )}
        </span>
      </Link>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] min-[1101px]:gap-[26px]">
      <div className="min-w-0 overflow-hidden rounded-[12px] bg-code-bg">
        {open ? (
          <VideoClip
            videoId={video}
            url={link.url}
            title={link.title}
            parts={link.parts}
            goTo={goTo}
            defaults={videoDefaults(settings)}
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setGoTo(null);
              onOpen(true);
            }}
            aria-label={`Play ${link.title}`}
            className="group relative grid aspect-video w-full cursor-pointer place-items-center bg-code-bg p-0 text-cream focus-visible:outline-none"
          >
            <img
              src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`}
              alt=""
              className="absolute inset-0 size-full object-cover opacity-75 transition-opacity duration-200 group-hover:opacity-90 group-focus-visible:opacity-90"
            />
            <span className="relative grid aspect-square w-[18.75%] place-items-center rounded-full bg-cream text-code-bg shadow-md transition-transform duration-150 group-hover:scale-105 group-focus-visible:scale-105">
              <IconPlay className="ml-[6%] size-[46%]" />
            </span>
          </button>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-display text-base leading-[1.3] font-semibold text-on-sky ">
            <Rich text={link.title} />
          </span>
        </div>
        {link.note && (
          <div className="mt-1 text-sm text-(--today-glass)">
            <Rich text={link.note} />
          </div>
        )}

        {link.parts.length > 0 && (
          <ol className="m-0 mt-2 grid list-none gap-0 p-0">
            {link.parts.map((part, index) => (
              <li key={index} className="border-t border-on-sky/24">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setGoTo({ part: index, key: Date.now() });
                    onOpen(true);
                  }}
                  className={cx(
                    "h-auto! min-h-[39px]! max-[899px]:min-h-11! w-full justify-between! gap-3! rounded-none! px-0! py-[7px]! text-left! font-normal! leading-snug! whitespace-normal! text-on-sky! ",
                    "hover:bg-on-sky/12!",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className={cx("block text-base")}>
                      <Rich text={part.note || `Part ${index + 1}`} />
                    </span>
                    {part.optional && <span className="block text-sm text-(--today-glass)">Optional</span>}
                  </span>
                  <span className="shrink-0 text-sm text-(--today-glass) tabular-nums">{partTime(part)}</span>
                </Button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
