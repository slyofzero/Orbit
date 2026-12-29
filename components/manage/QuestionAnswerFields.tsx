"use client";
// The answer / options section of the question editor, switched by question type (mcq, msq, nat, str, code).
// Keeps validation errors right beside the field they belong to.

import { IconPlus, IconX } from "@/components/icons";
import { Button, Checkbox, CodeEditor, Dropdown, IconButton, Radio, Text, TextArea, TextField } from "@/components/ui";
import { QuestionOptionField } from "@/components/manage/QuestionOptionField";
import { QuestionPreview } from "@/components/manage/QuestionPreview";
import type { QuestionFieldErrors } from "@/components/manage/questionErrors";
import { dropOption, letter, toggleRight, type QuestionForm } from "@/lib/manage";
import { LIMITS } from "@/lib/questionFile";
import type { StrMatch } from "@/types/tables";

export function QuestionAnswerFields({
  form,
  errors,
  onForm,
}: {
  form: QuestionForm;
  errors: QuestionFieldErrors;
  onForm: (updater: (f: QuestionForm) => QuestionForm) => void;
}) {
  if (form.type === "code") {
    return (
      <div className="grid gap-1.5">
        <CodeEditor
          label="Starter code (optional)"
          hint="Already in the editor when the question opens."
          showLanguage={false}
          rows={6}
          value={form.starter}
          onChange={(v) => onForm((f) => ({ ...f, starter: v }))}
        />
        {errors.starter && <Text variant="error">{errors.starter}</Text>}
      </div>
    );
  }

  if (form.type === "str") {
    return (
      <div className="grid gap-2.5">
        <TextArea
          label="Accepted answers"
          hint="One per line. Any one is accepted."
          rows={3}
          spellCheck={false}
          placeholder="I,D,B"
          value={form.strAnswers}
          error={errors.answer}
          onChange={(e) => onForm((f) => ({ ...f, strAnswers: e.target.value }))}
        />
        <div className="grid grid-cols-2 items-end gap-3 max-[640px]:grid-cols-1">
          <Dropdown
            label="How it is compared"
            value={form.strMatch}
            error={errors.match}
            onChange={(v: StrMatch) => onForm((f) => ({ ...f, strMatch: v }))}
            options={[
              { value: "exact", label: "Exact text" },
              { value: "list", label: "Ordered list (comma separated)" },
              { value: "set", label: "Set, any order (comma separated)" },
            ]}
          />
          <div className="pb-2.5">
            <Checkbox
              checked={form.strCase}
              onChange={(v) => onForm((f) => ({ ...f, strCase: v }))}
              label="Capital letters matter"
            />
          </div>
        </div>
        <Text variant="hint">Spaces are ignored and capital letters are ignored unless ticked.</Text>
      </div>
    );
  }

  if (form.type === "nat") {
    return (
      <div className="grid grid-cols-2 items-start gap-3 max-[640px]:grid-cols-1">
        <TextField
          label="Right answer (a number)"
          inputMode="decimal"
          value={form.natValue}
          error={errors.answer}
          onChange={(e) => onForm((f) => ({ ...f, natValue: e.target.value }))}
        />
        <TextField
          label="Allowed error (±)"
          inputMode="decimal"
          value={form.natTol}
          error={errors.tolerance}
          onChange={(e) => onForm((f) => ({ ...f, natTol: e.target.value }))}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-2.5">
      <Text variant="caption">{`Options. Tick the right ${form.type === "mcq" ? "one" : "ones"}.`}</Text>
      {form.options.map((o, i) => (
        <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5">
          {form.type === "mcq" ? (
            <span className="flex items-center gap-2">
              <Radio
                name="right-option"
                checked={form.picked.includes(i)}
                onChange={() => onForm((f) => toggleRight(f, i))}
                label={`Option ${letter(i)} is right`}
              />
              <Text as="span" className="w-[18px] font-semibold">
                {letter(i)}
              </Text>
            </span>
          ) : (
            <span className="w-[46px]">
              <Checkbox
                checked={form.picked.includes(i)}
                onChange={() => onForm((f) => toggleRight(f, i))}
                label={`**${letter(i)}**`}
              />
            </span>
          )}
          <QuestionOptionField
            label={`Option ${letter(i)}`}
            value={o}
            onChange={(v) => onForm((f) => ({ ...f, options: f.options.map((x, k) => (k === i ? v : x)) }))}
          />
          {form.options.length > LIMITS.minOptions ? (
            <IconButton label={`Remove option ${letter(i)}`} onClick={() => onForm((f) => dropOption(f, i))}>
              <IconX />
            </IconButton>
          ) : (
            <span />
          )}
          {/(!\[|\$|`|\n)/.test(o) && (
            <div className="col-start-2">
              <QuestionPreview
                text={o}
                inline
                label=""
                onChange={(v) => onForm((f) => ({ ...f, options: f.options.map((x, k) => (k === i ? v : x)) }))}
              />
            </div>
          )}
        </div>
      ))}
      {(errors.options || errors.answer) && (
        <div className="grid gap-0.5">
          {errors.options && <Text variant="error">{errors.options}</Text>}
          {errors.answer && <Text variant="error">{errors.answer}</Text>}
        </div>
      )}
      {form.options.length < LIMITS.maxOptions && (
        <div>
          <Button
            variant="soft"
            size="sm"
            shape="box"
            icon={<IconPlus />}
            onClick={() => onForm((f) => ({ ...f, options: [...f.options, ""] }))}
          >
            Add an option
          </Button>
        </div>
      )}
    </div>
  );
}
