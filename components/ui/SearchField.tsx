"use client";
import { IconSearch, IconX } from "@/components/icons";
import { IconButton } from "@/components/ui/Button";
import { cx } from "@/components/utils/cx";
import { FIELD_FRAME } from "@/components/utils/styles";

/** A search box for a toolbar ("Find a topic"), with a search icon and a clear button once
 *  something is typed. `label` is what screen readers say; `placeholder` is plain text (an attribute can't
 *  show maths). It grows to fill the row, up to 340px; `className` can change that. */
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cx("relative max-w-[340px] min-w-[200px] flex-1", className)}>
      <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray" />
      <input
        type="search"
        value={value}
        placeholder={placeholder ?? label}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className={cx(
          FIELD_FRAME,
          "w-full py-2 pr-10 pl-10 font-body text-base text-ink [&::-webkit-search-cancel-button]:hidden",
        )}
      />
      {value && (
        <IconButton
          label="Clear search"
          size="sm"
          variant="ghost"
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          onClick={() => onChange("")}
        >
          <IconX />
        </IconButton>
      )}
    </div>
  );
}
