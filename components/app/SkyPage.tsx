"use client";
// The frame of every page that stands in the open sky (Hub, Mock tests, Question pack, Your numbers, the plan as a
// list…): the section's pages at the top right, a big title with its actions, tabs, then the content, with no card
// around it. Text straight on the sky uses `text-on-sky` / `text-on-sky-2`; anything longer goes on a `bg-sheet` card.

import type { ReactNode } from "react";
import { SectionNav, type Section } from "@/components/app/SectionNav";
import { useSkyFade } from "@/components/app/useSkyFade";
import { IconChevronLeft } from "@/components/icons";
import { Button, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

export function SkyPage({
  title,
  sub,
  section,
  at,
  back,
  actions,
  wideActions = false,
  tabs,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  section?: Section;
  /** The section page to mark, when this page isn't one of them. */
  at?: string;
  /** A page one step inside another: where its Back button goes. */
  back?: { label: string; href?: string; onClick?: () => void };
  actions?: ReactNode;
  /** The actions take the room beside the title (a shelf of tools), instead of only their own width. */
  wideActions?: boolean;
  /** <Tabs shape="sky"> */
  tabs?: ReactNode;
  children: ReactNode;
}) {
  const fade = useSkyFade<HTMLDivElement>();
  return (
    <div className="overflow-x-clip px-[clamp(24px,7vw,120px)] pb-28 max-[899px]:px-4">
      {section && (
        <div className="sticky top-[14px] z-10 -mt-[22px] -mr-[calc(clamp(24px,7vw,120px)-clamp(14px,1.6vw,24px))] max-[899px]:mx-[-4px] max-[899px]:top-[60px] max-[899px]:mt-6">
          <SectionNav section={section} at={at} />
        </div>
      )}
      <div
        ref={fade}
        className={cx(
          "sky-fade mx-auto max-w-[1180px]",
          section ? "pt-[42px] max-[899px]:pt-[22px]" : "pt-[68px] max-[899px]:pt-10",
        )}
      >
        <header className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2.5">
          {back && (
            <div className="basis-full">
              <Button
                icon={<IconChevronLeft />}
                href={back.href}
                onClick={back.onClick}
                className="min-h-11! rounded-[13px]! bg-wood-dark! pr-[18px]! pl-[13px]! text-sm! font-medium! text-[#ecd6bf]! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! focus-visible:bg-wood! [&_svg]:size-[18px]!"
              >
                {back.label}
              </Button>
            </div>
          )}
          <div className="min-w-0 flex-[1_1_320px]">
            <Heading level={1} className="text-on-sky!">
              {title}
            </Heading>
            {sub && <Text className="mt-1 text-on-sky-2!">{sub}</Text>}
          </div>
          {actions && (
            <div
              className={
                wideActions
                  ? "max-w-[760px] flex-[1_1_640px] max-[899px]:max-w-none max-[899px]:basis-full"
                  : "flex flex-wrap items-center gap-2"
              }
            >
              {actions}
            </div>
          )}
        </header>
        {tabs && <div className="mb-2.5">{tabs}</div>}
        <div className="pt-1.5">{children}</div>
      </div>
    </div>
  );
}
