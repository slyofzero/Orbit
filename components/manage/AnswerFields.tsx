"use client";
// The part of a question form that depends on its type: the options and the right ones, the number, the accepted
// texts, or the starter code. Used by Manage pack's editor (QuestionEditor.tsx) and by assignments in Courses
// (components/courses/QuestionForm.tsx). What the boxes hold: lib/manage.ts QuestionForm.

import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { IconPlus, IconX } from "@/components/icons";
import { Button, Checkbox, CodeEditor, Dropdown, IconButton, Radio, Text, TextArea, TextField } from "@/components/ui";
import { PicturePreview } from "@/components/ui/PicturePreview";
import { dropOption, letter, toggleRight, type QuestionForm } from "@/lib/manage";
import { needsBlock } from "@/lib/markdown";
import { LIMITS } from "@/lib/questionFile";
import type { StrMatch } from "@/types/tables";

/** A preview of rich text under its box (v1's pk-prev). */
export function Preview({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  if (!text.trim()) return null;
  return (
    <div className="rounded-md bg-sheet-2 px-3.5 py-2.5">
      <PicturePreview text={text} onChange={onChange} />
    </div>
  );
}

/** One option's box. A one-line input until the option needs more lines (it holds a line break, or starts a ```
 *  code fence): then a multi-line box, since a one-line input silently drops line breaks and would flatten code
 *  on the next keystroke. Typing the fence moves the caret into the new box, so typing goes on. */
function OptionField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const multi = /\n/.test(value) || value.trimStart().startsWith("```");
  const grew = useRef(false); // the box just turned multi-line under the user's typing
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

export function AnswerFields({
  form,
  setForm,
}: {
  form: QuestionForm;
  setForm: Dispatch<SetStateAction<QuestionForm>>;
}) {
  const set = (patch: Partial<QuestionForm>) => setForm((f) => ({ ...f, ...patch }));
  return form.type === "code" ? (
    <CodeEditor
      label="Starter code (optional)"
      hint="Already in the editor when the question opens."
      showLanguage={false}
      rows={6}
      value={form.starter}
      onChange={(v) => set({ starter: v })}
    />
  ) : form.type === "str" ? (
    <div className="grid gap-2.5">
      <TextArea
        label="Accepted answer(s)"
        hint="One per line; any one is accepted."
        rows={3}
        spellCheck={false}
        placeholder="I,D,B"
        value={form.strAnswers}
        onChange={(e) => set({ strAnswers: e.target.value })}
      />
      <div className="grid grid-cols-2 items-end gap-2.5 max-[640px]:grid-cols-1">
        <Dropdown
          label="How it is compared"
          value={form.strMatch}
          onChange={(v: StrMatch) => set({ strMatch: v })}
          options={[
            { value: "exact", label: "Exact text" },
            { value: "list", label: "Ordered list (comma separated)" },
            { value: "set", label: "Set, any order (comma separated)" },
          ]}
        />
        <div className="pb-2.5">
          <Checkbox checked={form.strCase} onChange={(v) => set({ strCase: v })} label="Case matters" />
        </div>
      </div>
      <Text variant="small">Spaces are ignored and case is ignored (unless it matters).</Text>
    </div>
  ) : form.type === "nat" ? (
    <div className="grid grid-cols-2 gap-2.5 max-[640px]:grid-cols-1">
      <TextField
        label="Right answer (a number)"
        inputMode="decimal"
        value={form.natValue}
        onChange={(e) => set({ natValue: e.target.value })}
      />
      <TextField
        label="Allowed error (±)"
        inputMode="decimal"
        value={form.natTol}
        onChange={(e) => set({ natTol: e.target.value })}
      />
    </div>
  ) : (
    <div className="grid gap-2">
      <Text variant="small">{`Options. Tick the right ${form.type === "mcq" ? "one" : "ones"}.`}</Text>
      {form.options.map((o, i) => (
        <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5">
          {form.type === "mcq" ? (
            <span className="flex items-center gap-2">
              <Radio
                name="right-option"
                checked={form.picked.includes(i)}
                onChange={() => setForm((f) => toggleRight(f, i))}
                label={`Option ${letter(i)} is right`}
              />
              <b className="w-[18px]">{letter(i)}</b>
            </span>
          ) : (
            <span className="w-[46px]">
              <Checkbox
                checked={form.picked.includes(i)}
                onChange={() => setForm((f) => toggleRight(f, i))}
                label={`**${letter(i)}**`}
              />
            </span>
          )}
          <OptionField
            label={`Option ${letter(i)}`}
            value={o}
            onChange={(v) => set({ options: form.options.map((x, k) => (k === i ? v : x)) })}
          />
          {form.options.length > LIMITS.minOptions ? (
            <IconButton label={`Remove option ${letter(i)}`} onClick={() => setForm((f) => dropOption(f, i))}>
              <IconX />
            </IconButton>
          ) : (
            <span />
          )}
          {(/(!\[|\$|`)/.test(o) || needsBlock(o)) && (
            <div className="col-start-2 rounded-md bg-sheet-2 px-3 py-2 text-[0.95rem]">
              <PicturePreview
                text={o}
                block={needsBlock(o)}
                onChange={(v) => set({ options: form.options.map((x, k) => (k === i ? v : x)) })}
              />
            </div>
          )}
        </div>
      ))}
      {form.options.length < LIMITS.maxOptions && (
        <div>
          <Button variant="soft" size="sm" icon={<IconPlus />} onClick={() => set({ options: [...form.options, ""] })}>
            Add option
          </Button>
        </div>
      )}
    </div>
  );
}
