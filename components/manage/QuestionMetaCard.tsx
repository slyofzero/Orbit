"use client";
// The small metadata fields of the question editor grouped inside one soft card:
// Topic, Type, Kept in (+ mock section when applicable), Difficulty, Marks and Negative marks.

import { Dropdown, TextField } from "@/components/ui";
import type { Overview } from "@/components/manage/QuestionsPanel";
import type { QuestionFieldErrors } from "@/components/manage/questionErrors";
import { DIFFICULTIES, DIFFICULTY_LABEL, TYPE_LABEL, changeType, type QuestionForm } from "@/lib/manage";
import { QUESTION_TYPES } from "@/lib/questionFile";
import type { Difficulty, QuestionType } from "@/types/tables";

export const NEW_SECTION = "__new__";

export function QuestionMetaCard({
  overview,
  form,
  isExisting,
  where,
  sectionValue,
  newSection,
  sections,
  hasMock,
  errors,
  onForm,
  onWhere,
  onSection,
  onNewSection,
}: {
  overview: Overview;
  form: QuestionForm;
  isExisting: boolean;
  where: string;
  sectionValue: string;
  newSection: string;
  sections: Overview["mocks"][number]["sections"];
  hasMock: boolean;
  errors: QuestionFieldErrors;
  onForm: (updater: (f: QuestionForm) => QuestionForm) => void;
  onWhere: (next: string) => void;
  onSection: (next: string) => void;
  onNewSection: (next: string) => void;
}) {
  return (
    <div className="grid gap-3 rounded-[14px] bg-sheet-2 p-4">
      <div className="grid grid-cols-3 items-start gap-3 max-[760px]:grid-cols-2 max-[520px]:grid-cols-1">
        <Dropdown
          label="Topic"
          searchable
          value={form.topicId || null}
          onChange={(v) => onForm((f) => ({ ...f, topicId: v }))}
          options={overview.topics.map((t) => ({ value: t.id, label: t.name, group: t.subject_name }))}
        />
        <Dropdown
          label="Type"
          value={form.type}
          onChange={(v: QuestionType) => onForm((f) => changeType(f, v))}
          hint={isExisting ? "A saved question keeps its type." : undefined}
          error={errors.type}
          options={QUESTION_TYPES.map((t) => ({
            value: t,
            label: TYPE_LABEL[t],
            disabled: isExisting && t !== form.type,
          }))}
        />
        <Dropdown
          label="Kept in"
          value={where}
          onChange={onWhere}
          options={[
            { value: "practice", label: "Practice" },
            ...overview.mocks.map((m) => ({ value: `mock:${m.id}`, label: `Mock: ${m.name}` })),
          ]}
        />
        <Dropdown
          label="Difficulty"
          placeholder="Pick one…"
          value={form.difficulty || null}
          onChange={(v: Difficulty) => onForm((f) => ({ ...f, difficulty: v }))}
          error={errors.difficulty}
          options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }))}
        />
        <TextField
          label="Marks"
          inputMode="decimal"
          value={form.marks}
          error={errors.marks}
          onChange={(e) => onForm((f) => ({ ...f, marks: e.target.value }))}
        />
        <TextField
          label="Negative marks"
          inputMode="decimal"
          value={form.negativeMarks}
          hint="0 means none"
          error={errors.negativeMarks}
          onChange={(e) => onForm((f) => ({ ...f, negativeMarks: e.target.value }))}
        />
      </div>

      {hasMock && (
        <div className="grid gap-2 border-t border-line-2 pt-3">
          {sections.length > 0 && (
            <Dropdown
              label="Section of the mock"
              value={sectionValue}
              onChange={onSection}
              options={[
                ...sections.map((s) => ({ value: String(s.id), label: s.name })),
                { value: NEW_SECTION, label: "New section…" },
              ]}
            />
          )}
          {sectionValue === NEW_SECTION && (
            <TextField
              label={sections.length ? undefined : "Section of the mock"}
              aria-label="New section name"
              placeholder="Section name, e.g. Part A"
              value={newSection}
              onChange={(e) => onNewSection(e.target.value)}
            />
          )}
        </div>
      )}
    </div>
  );
}
