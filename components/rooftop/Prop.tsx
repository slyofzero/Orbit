import type { ReactNode } from "react";

/** Standalone SVG wrapper for any rooftop `<g>` drawing. */
export function Prop({
  viewBox,
  label,
  className,
  preserveAspectRatio,
  children,
}: {
  viewBox: string;
  label?: string;
  className?: string;
  preserveAspectRatio?: string;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      preserveAspectRatio={preserveAspectRatio}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  );
}
