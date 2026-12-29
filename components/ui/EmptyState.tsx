import type { ReactNode } from "react";
import { txt } from "@/components/utils/txt";
import { Heading } from "@/components/ui/Heading";
import { IconPlanet } from "@/components/icons";

/** What a list or page shows when it has nothing yet: say why, and offer the next step. `icon`: a line icon from
 *  components/icons.tsx (never an emoji, AGENTS.md rule 12). */
export function EmptyState({
  icon = <IconPlanet />,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-[520px] justify-items-center gap-2 px-5 py-9 text-center">
      <span className="mb-1 grid place-items-center text-gray [&>svg]:size-[44px]" aria-hidden="true">
        {icon}
      </span>
      <Heading level={3} className="text-lg">
        {title}
      </Heading>
      {children && <p className="max-w-[520px] text-gray">{txt(children)}</p>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}
