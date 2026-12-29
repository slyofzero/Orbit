"use client";
// The horizontal strip of section tabs directly under the exam top bar.

import { EXAM_HEX } from "@/components/exam/examTheme";
import { txt } from "@/components/utils";

export function ExamSections({
  sections,
  current,
  onSelect,
}: {
  sections: { name: string }[];
  current: number;
  onSelect: (index: number) => void;
}) {
  if (sections.length === 0) return null;

  return (
    <nav
      aria-label="Sections"
      className="flex shrink-0 overflow-x-auto border-b"
      style={{ backgroundColor: EXAM_HEX.strip, borderColor: EXAM_HEX.border }}
    >
      {sections.map((section, index) => {
        const active = index === current;
        return (
          <button
            key={`${section.name}-${index}`}
            type="button"
            aria-current={active ? "true" : undefined}
            onClick={() => onSelect(index)}
            className="shrink-0 cursor-pointer border-r px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none"
            style={{
              backgroundColor: active ? EXAM_HEX.blue : "transparent",
              color: active ? EXAM_HEX.white : EXAM_HEX.ink,
              borderColor: EXAM_HEX.rule,
            }}
          >
            {txt(section.name)}
          </button>
        );
      })}
    </nav>
  );
}
