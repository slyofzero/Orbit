// Question type icons drawn from the mockup's line set (stroke 1.7, round caps), plus the plain two-bar suspend icon.

import type { SVGProps } from "react";
import type { QuestionType } from "@/types/tables";

const TYPE_PATH: Record<QuestionType, string> = {
  mcq: "M6 4a3 3 0 1 0 0 6a3 3 0 0 0 0-6M6 14a3 3 0 1 0 0 6a3 3 0 0 0 0-6M13 7h8M13 17h8",
  msq: "M3 4h6v6H3ZM3 14h6v6H3ZM13 7h8M13 17h8M4.5 17l1.2 1.2l2-2.4",
  nat: "M9 4L7 20M17 4l-2 16M4 9h17M3 15h17",
  str: "M4 6h16M4 12h10M4 18h6M15 18l5-5",
  code: "M8 7l-5 5l5 5M16 7l5 5l-5 5M14 5l-4 14",
};

export function TypeIcon({ type, className = "size-7", ...rest }: { type: QuestionType } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      <path d={TYPE_PATH[type]} />
    </svg>
  );
}

/** Two plain vertical bars for Suspend (matches the mockup's pause glyph without a circle). */
export function SuspendBarsIcon({ className = "size-4", ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      <path d="M9 5v14M15 5v14" />
    </svg>
  );
}
