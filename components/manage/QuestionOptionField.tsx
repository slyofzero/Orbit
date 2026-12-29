"use client";
// One option's input box in the question editor: a one-line field until the option holds a line break
// or starts a ``` code fence, when it grows into a multi-line monospace box without losing focus.

import { useCallback, useRef } from "react";
import { TextArea, TextField } from "@/components/ui";

export function QuestionOptionField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const multi = /\n/.test(value) || value.trimStart().startsWith("```");
  const grew = useRef(false);
  const area = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el || !grew.current) return;
    grew.current = false;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  if (multi) {
    return (
      <TextArea
        ref={area}
        aria-label={label}
        spellCheck={false}
        rows={Math.min(12, value.split("\n").length + 1)}
        className="[&_textarea]:min-h-0 [&_textarea]:font-mono"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <TextField
      aria-label={label}
      spellCheck={false}
      value={value}
      onChange={(e) => {
        grew.current = e.target.value.trimStart().startsWith("```");
        onChange(e.target.value);
      }}
    />
  );
}
