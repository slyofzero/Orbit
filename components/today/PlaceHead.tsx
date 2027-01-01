"use client";
// The top of Left over and Mistakes: the cloud with the other places, exactly where the Day view has it, and the page's
// name beside it.

import { PlaceCloud } from "@/components/today/PlaceCloud";
import { Heading, Text } from "@/components/ui";

export function PlaceHead({ here, title, sub }: { here: "left-over" | "mistakes"; title: string; sub: string }) {
  return (
    <div className="mx-auto w-full max-w-[1240px] gap-x-6 max-[900px]:grid max-[900px]:justify-items-center max-[900px]:gap-7 max-[900px]:pt-[60px] min-[901px]:grid min-[901px]:min-h-[202px] min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,580px)_minmax(0,1fr)] min-[901px]:items-end min-[901px]:max-[1150px]:grid-cols-[minmax(0,1fr)_minmax(0,380px)_minmax(0,1fr)] min-[901px]:max-[1150px]:gap-x-5">
      <PlaceCloud here={here} className="min-[901px]:mb-[39px] min-[901px]:justify-self-center" />
      <header
        data-move="head"
        className="grid gap-1 pb-5 max-[900px]:w-full max-[900px]:pb-4 min-[901px]:col-span-2 min-[901px]:pl-4"
      >
        <Heading level={1} className="text-[40px]! leading-[1.15]! text-on-sky! max-[900px]:text-[28px]!">
          {title}
        </Heading>
        <Text className="max-w-[62ch] text-on-sky-2!">{sub}</Text>
      </header>
    </div>
  );
}
