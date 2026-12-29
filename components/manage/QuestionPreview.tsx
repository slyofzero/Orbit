"use client";
// Live preview of rich markdown + maths text under a question editor field, with picture size slider and crop button.

import { PicturePreview, Text } from "@/components/ui";
import { needsBlock } from "@/lib/markdown";

export function QuestionPreview({
  text,
  onChange,
  label = "Preview",
  inline = false,
  emptyHint,
}: {
  text: string;
  onChange: (next: string) => void;
  label?: string;
  inline?: boolean;
  emptyHint?: string;
}) {
  if (!text.trim() && !emptyHint) return null;
  return (
    <div className="grid gap-1.5 rounded-[11px] border-2 border-dashed border-line px-[18px] pt-2.5 pb-3.5">
      {label && (
        <Text as="span" variant="small" className="font-semibold text-gray">
          {label}
        </Text>
      )}
      {text.trim() ? (
        <PicturePreview text={text} block={inline ? needsBlock(text) : true} onChange={onChange} />
      ) : (
        <Text as="span" variant="hint">
          {emptyHint}
        </Text>
      )}
    </div>
  );
}
