"use client";
import type { ReactNode } from "react";
import { txt } from "@/components/utils/txt";

/** On/off setting that applies immediately (use Checkbox inside forms that are submitted). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="group inline-flex min-h-[36px] cursor-pointer items-center gap-2.5 text-left text-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      onClick={() => onChange(!checked)}
    >
      <span className="relative h-7 w-[50px] shrink-0 rounded-full bg-line transition-colors duration-200 group-hover:brightness-95 group-focus-visible:brightness-95 group-aria-checked:bg-accent after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-sheet after:transition-transform after:duration-200 after:content-[''] group-aria-checked:after:translate-x-[22px]" />
      <span>{txt(label)}</span>
    </button>
  );
}
