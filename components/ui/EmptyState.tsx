import type { ReactNode } from "react";
import { txt } from "@/components/utils/txt";
import { Heading } from "@/components/ui/Heading";
import { IconPlanet } from "@/components/icons";

/** What a list or page shows when it has nothing yet: say why, and offer the next step. `icon`: a line icon from
 *  components/icons.tsx (never an emoji, AGENTS.md rule 12), drawn in a soft round tile. */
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
    <div className="grid justify-items-center gap-2 rounded-lg border-[1.5px] border-dashed border-line px-5 py-9 text-center">
      <span
        className="mb-1 grid size-12 place-items-center rounded-full bg-sheet-2 text-gray [&>svg]:size-6"
        aria-hidden="true"
      >
        {icon}
      </span>
      <Heading level={3}>{title}</Heading>
      {children && <p className="max-w-[46ch] text-gray">{txt(children)}</p>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}
