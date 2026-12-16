// A row of the Settings dialog (every screen in components/settings/), and the name over a group of rows. A row
// shows what it is and what it does on the left, its control on the right. A row right above a Divider drops its own line and bottom padding, so the two never show as
// a double line or a double gap (the Divider has its own margin).

import type { ReactNode } from "react";
import { Heading, Text } from "@/components/ui";

/** One setting: what it is and what it does on the left, its control on the right (stacked on narrow screens). */
export function SettingRow({ title, about, children }: { title: ReactNode; about?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-line-2 py-3 last:border-b-0 [&:has(+[role=separator])]:border-b-0 [&:has(+[role=separator])]:pb-0 max-[560px]:grid-cols-1">
      <div className="grid gap-0.5">
        <Text as="span" className="font-semibold">
          {title}
        </Text>
        {about && (
          <Text as="span" variant="small">
            {about}
          </Text>
        )}
      </div>
      <div className="justify-self-end max-[560px]:justify-self-start">{children}</div>
    </div>
  );
}

/** A subgroup's name: small, grey and in capitals, so it reads apart from the settings under it. */
export function SettingGroupTitle({ children }: { children: string }) {
  return (
    <Heading level={3} className="mb-1 text-[0.78rem] tracking-[0.08em] text-gray uppercase">
      {children}
    </Heading>
  );
}
