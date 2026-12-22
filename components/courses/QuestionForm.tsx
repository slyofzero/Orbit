"use client";
// Writing one question of an assignment. The boxes and the checks are the ones Manage pack uses.

import { useState } from "react";
import { Button, Callout, Dialog, Dropdown, RichEditor, Text, TextField } from "@/components/ui";
import { AnswerFields, Preview } from "@/components/manage/AnswerFields";
import { useImageAdder } from "@/components/utils";
import { fromForm, newForm, toForm } from "@/lib/courses/questions";
import { TYPE_LABEL, changeType, type QuestionForm as Form } from "@/lib/manage";
import { QUESTION_TYPES } from "@/lib/questionFile";
import type { QuestionInput } from "@/lib/courses/logic";
import type { QuestionType } from "@/types/tables";

export function QuestionForm({
  question,
  onSave,
  onClose,
}: {
  question: QuestionInput | null; // null = a new one
  onSave: (q: QuestionInput) => void;
  onClose: () => void;
}) {
  const addImage = useImageAdder();
  const [form, setForm] = useState<Form>(() => (question ? toForm(question) : newForm("mcq")));
  const [errors, setErrors] = useState<string[]>([]);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const save = () => {
    const r = fromForm(form);
    setErrors(r.errors);
    if (r.question) onSave({ ...r.question, id: question?.id });
  };
  return (
    <Dialog
      open
      size="wide"
      onClose={onClose}
      title={question ? "Edit question" : "New question"}
      footer={
        <>
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            {question ? "Keep changes" : "Add question"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <div className="grid grid-cols-[2fr_1fr_1fr] items-start gap-2.5 max-[640px]:grid-cols-1">
          <Dropdown
            label="Type"
            value={form.type}
            onChange={(v: QuestionType) =>
              setForm((f) => ({ ...changeType(f, v), ...(f.picked.length ? {} : { picked: [] }) }))
            }
            options={QUESTION_TYPES.map((t) => ({
              value: t,
              label: t === "code" ? "Programming (you mark it)" : TYPE_LABEL[t],
            }))}
          />
          <TextField
            label="Marks"
            inputMode="decimal"
            value={form.marks}
            onChange={(e) => set({ marks: e.target.value })}
          />
          <TextField
            label="Taken off if wrong"
            inputMode="decimal"
            value={form.negativeMarks}
            onChange={(e) => set({ negativeMarks: e.target.value })}
            hint="0 = none"
          />
        </div>
        <RichEditor
          label="Question"
          onAddImage={addImage}
          hint="Maths goes between dollar signs."
          rows={4}
          value={form.text}
          onChange={(text) => set({ text })}
        />
        <Preview text={form.text} onChange={(text) => set({ text })} />
        <AnswerFields form={form} setForm={setForm} />
        {form.type === "code" && (
          <Text variant="hint">Code isn't run or marked by itself: you read it and give the marks.</Text>
        )}
        <RichEditor
          label={
            form.type === "code"
              ? "Model solution, shown with the results (optional)"
              : "Explanation, shown with the results (optional)"
          }
          onAddImage={addImage}
          rows={2}
          value={form.explanation}
          onChange={(explanation) => set({ explanation })}
        />
        <Preview text={form.explanation} onChange={(explanation) => set({ explanation })} />
        {errors.length > 0 && (
          <div role="alert">
            <Callout tone="warn" title="Fix this first">
              {errors.map((e) => (
                <Text key={e}>{e}</Text>
              ))}
            </Callout>
          </div>
        )}
      </div>
    </Dialog>
  );
}
