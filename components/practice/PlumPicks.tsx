// A few choices side by side on the open sky, one of them picked (All, To do, Solved): the picked one is plum.

import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export function PlumPicks<Value extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cx(
            "min-h-11 cursor-pointer rounded-[11px] border-2 px-3.5 font-body text-base font-medium transition-colors duration-150 focus-visible:outline-none",
            option.value === value
              ? "border-[color-mix(in_srgb,#77496c_60%,white)] bg-[#77496c] text-[#fff8ea]"
              : "border-line bg-sheet-2 text-ink hover:border-gray focus-visible:border-gray",
          )}
        >
          {txt(option.label)}
        </button>
      ))}
    </div>
  );
}
