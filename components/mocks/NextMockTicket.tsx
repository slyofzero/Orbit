"use client";
// Wide ticket for the next mock test to take, or the yellow banner for a test that is still running.

import { MockPicture } from "@/components/mocks/MockPicture";
import { Button, Heading, Text } from "@/components/ui";

export function NextMockTicket({
  name,
  meta,
  when,
  href,
  actionLabel = "Start",
  paletteIndex = 0,
  busy = false,
  note,
}: {
  name: string;
  meta?: string;
  when?: string;
  href: string;
  actionLabel?: string;
  paletteIndex?: number;
  busy?: boolean;
  note?: string;
}) {
  if (busy)
    return (
      <section className="mt-2 flex items-center gap-x-[30px] gap-y-3.5 rounded-[8px] bg-glow px-[30px] py-2 text-[#38251f] shadow-[4px_6px_0_#0003] max-[899px]:block max-[899px]:px-[18px] max-[899px]:pt-1.5 max-[899px]:pb-[18px]">
        <div className="min-w-0 flex-1 py-4 max-[899px]:py-3.5">
          <Heading level={2} className="text-[28px]! leading-[1.15]! text-[#38251f]!">
            {name}
          </Heading>
          {note && <Text className="text-[#5b3626]!">{note}</Text>}
        </div>
        <Button
          variant="primary"
          href={href}
          className="min-w-[130px] bg-[#3a1f16]! text-[#fff3dc]! [--accent-dark:#1f0f0a] max-[899px]:w-full"
        >
          {actionLabel}
        </Button>
      </section>
    );
  return (
    <section className="rope-card relative mt-2 flex items-center gap-x-[30px] gap-y-3.5 overflow-hidden rounded-[8px] bg-sheet pr-[30px] text-ink max-[899px]:block max-[899px]:pr-0 max-[899px]:pb-[18px]">
      <MockPicture
        wide
        paletteIndex={paletteIndex}
        className="h-[176px] w-[min(42%,460px)] shrink-0 border-r-[3px] border-dashed border-line max-[899px]:h-[150px] max-[899px]:w-full max-[899px]:border-r-0 max-[899px]:border-b-[3px]"
      />
      <div className="min-w-0 flex-1 py-4 max-[899px]:px-[18px] max-[899px]:py-3.5">
        {when && <Text className="font-semibold text-accent!">{when}</Text>}
        <Heading level={2} className="text-[28px]! leading-[1.15]!">
          {name}
        </Heading>
        {meta && <Text className="text-gray!">{meta}</Text>}
        {note && <Text className="text-gray!">{note}</Text>}
      </div>
      <Button
        variant="primary"
        href={href}
        className="min-w-[130px] max-[899px]:mx-[18px] max-[899px]:w-[calc(100%-36px)]"
      >
        {actionLabel}
      </Button>
    </section>
  );
}
