// A heading inside a page on the open sky, with the small four-pointed star before it.

import type { ReactNode } from "react";
import { Heading } from "@/components/ui";

export function SkyHeading({ children }: { children: ReactNode }) {
  return (
    <div className="mt-[22px] mb-1.5 flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="size-[18px] shrink-0 bg-accent [clip-path:polygon(50%_0,60%_40%,100%_50%,60%_60%,50%_100%,40%_60%,0_50%,40%_40%)]"
      />
      <Heading level={2} className="text-lg! leading-[1.25]! text-on-sky!">
        {children}
      </Heading>
    </div>
  );
}
