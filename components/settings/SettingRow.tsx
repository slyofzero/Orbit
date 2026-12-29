// A row of the Settings dialog (every screen in components/settings/), and the name over a group of rows. Each row sits
// on a soft `bg-sheet-2` card with a 42px icon tile (radius 12) filled with the section colour (`var(--tc)`), its name
// and one line of help, and its control on the right (under it on phones).

import type { ReactNode } from "react";
import { IconFourStar } from "@/components/icons";
import { Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

export type SettingTone = "brick" | "leaf" | "indigo" | "plum" | "pond" | "wood" | "red";

const TONE_TILE: Record<SettingTone, string> = {
  brick: "bg-[#a5432d] text-[#fff8ea]",
  leaf: "bg-[#3a6b52] text-[#fff8ea]",
  indigo: "bg-[#564a86] text-[#fff8ea]",
  plum: "bg-[#77496c] text-[#fff8ea]",
  pond: "bg-[#3f6d87] text-[#fff8ea]",
  wood: "bg-[#86532d] text-[#fff8ea]",
  red: "bg-red text-[#fff8ea]",
};

/** One setting: 42px coloured icon tile, title and help on the left, its control on the right (under it on phones). */
export function SettingRow({
  title,
  about,
  icon,
  tone = "wood",
  className,
  children,
}: {
  title: ReactNode;
  about?: ReactNode;
  icon?: ReactNode;
  tone?: SettingTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "grid items-center gap-x-[15px] gap-y-2 rounded-[13px] bg-sheet-2 py-[13px] pr-4 pl-[13px] max-[620px]:grid-cols-1",
        icon ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]",
        className,
      )}
    >
      {icon && (
        <span
          className={cx(
            "grid size-[42px] shrink-0 place-items-center rounded-[12px] p-2.5 [&_svg]:size-[22px] max-[620px]:hidden",
            TONE_TILE[tone],
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span
            className={cx(
              "hidden size-[42px] shrink-0 place-items-center rounded-[12px] p-2.5 [&_svg]:size-[22px] max-[620px]:grid",
              TONE_TILE[tone],
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <div className="grid min-w-0 gap-0.5">
          <Text as="span" className="text-[16px] leading-snug font-semibold text-ink">
            {title}
          </Text>
          {about && (
            <Text as="span" variant="small" className="leading-snug text-gray">
              {about}
            </Text>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 max-[620px]:justify-self-start">{children}</div>
    </div>
  );
}

/** A subgroup's name inside a Settings panel, with the 4-point star mark beside it. */
export function SettingGroupTitle({ children, className }: { children: string; className?: string }) {
  return (
    <Heading
      level={3}
      className={cx(
        "mt-4 mb-2 flex items-center gap-[9px] font-display text-[20px]! font-semibold text-ink",
        className,
      )}
    >
      <IconFourStar className="size-[18px] shrink-0 fill-accent stroke-none text-accent" />
      <span>{children}</span>
    </Heading>
  );
}
