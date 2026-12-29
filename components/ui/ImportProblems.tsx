"use client";
// What every import screen shows when a plan, question or progress file is refused: the exact problems, in a
// numbered list, and a button that copies how to fix the file (lib/importFix.ts). The text works pasted into
// any AI chat or read by hand. Nothing is imported while this is on screen.

import { IconAlert } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { Text } from "@/components/ui/Text";
import { txt } from "@/components/utils/txt";
import { fixInstructions, IMPORT_KIND, type ImportKind } from "@/lib/importFix";

/** `fileName`: shown in the title when several files are checked together. */
export function ImportProblems({ kind, errors, fileName }: { kind: ImportKind; errors: string[]; fileName?: string }) {
  const { noun } = IMPORT_KIND[kind];
  const title = `${fileName ?? `This ${noun}`} can't be imported yet: ${errors.length} problem${errors.length === 1 ? "" : "s"}`;

  return (
    <div
      role="alert"
      className="min-w-0 rounded-[11px] bg-sheet-2 px-[17px] py-[13px] shadow-[inset_0_0_0_2px_var(--red)]"
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-px grid size-6 shrink-0 place-items-center rounded-[8px] bg-red-soft text-red"
        >
          <IconAlert className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="wrap-anywhere text-base font-semibold leading-snug text-ink">{txt(title)}</div>
          {errors.length > 0 && (
            <ol className="m-0 mt-2.5 grid max-h-[240px] list-decimal gap-1.5 overflow-y-auto pr-1 pl-5 text-sm leading-relaxed text-ink-2">
              {errors.map((error, index) => (
                <li key={`${index}-${error}`} className="min-w-0 wrap-anywhere">
                  <Text as="span" variant="small">
                    {error}
                  </Text>
                </li>
              ))}
            </ol>
          )}
          <Text variant="hint" block className="mt-3">
            {kind === "backup"
              ? "Nothing was changed. Use a file saved by Export progress."
              : "Nothing was imported. Paste it into AI chat to fix."}
          </Text>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <CopyButton
              size="sm"
              text={() => fixInstructions(kind, errors)}
              label="Copy how to fix this"
              copiedLabel="Copied. Paste it into your AI chat"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
