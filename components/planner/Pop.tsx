// The planner's tab contents pop in (rise and grow a little), piece by piece: `i` steps after the first piece of
// the tab. Long lists stop staggering after a dozen so the last rows don't wait.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";

export function Pop({ i, className, children }: { i: number; className?: string; children: ReactNode }) {
  return (
    <div
      className={cx("animate-card-in", className)}
      style={{ animationDelay: `${Math.min(i, 12) * 60}ms`, animationFillMode: "both" }}
    >
      {children}
    </div>
  );
}
