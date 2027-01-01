"use client";
// Question editor → "Fix with AI": uses AiSteps with the app's own prompt (lib/prompts/editPrompt.ts)
// and reply checker (readEditReply). Shows which fields change before anything fills the editor's boxes.
// Nothing is saved here: the filled boxes wait in the editor to be checked and saved.

import { useMemo, useState } from "react";
import { AiSteps, Button, Callout, Dialog, Pill, Text } from "@/components/ui";
import { useImageResolver } from "@/components/utils/images";
import { downloadText } from "@/lib/download";
import { pictureList, refToHash } from "@/lib/images";
import { letter, type QuestionForm } from "@/lib/manage";
import { questionTexts, readEditReply } from "@/lib/prompts/editPrompt";

const CLOSE_MS = 200; // Dialog's fade-out

/** The question's pictures as small tiles, for copying into the AI chat one by one. */
function PictureTiles({ form }: { form: QuestionForm }) {
  const resolve = useImageResolver();
  const pictures = pictureList(questionTexts(form));
  if (!pictures.length) return null;
  return (
    <div className="grid gap-2">
      <Text variant="hint">
        {`**This question has ${pictures.length === 1 ? "a picture" : `${pictures.length} pictures`}.** Paste ${pictures.length === 1 ? "it" : "them"} into the same chat too: right-click ${pictures.length === 1 ? "it" : "each one"}, choose **Copy image**, then paste in the chat${pictures.length === 1 ? "" : ", in this order"}.`}
      </Text>
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
        {pictures.map((p, i) => {
          const hash = refToHash(p.src);
          const url = hash ? resolve(hash) : p.src;
          return (
            <li
              key={p.src}
              title={p.alt || `Picture ${i + 1}`}
              className="relative grid size-24 place-items-center overflow-hidden rounded-[9px] border border-line bg-sheet-2"
            >
              {url ? (
                <img src={url} alt={p.alt || `Picture ${i + 1}`} className="max-h-full max-w-full object-contain" />
              ) : (
                <Text variant="small">Not found</Text>
              )}
              <span className="absolute top-1 left-1 rounded-[5px] bg-sheet px-1.5 text-sm font-semibold text-ink">
                {i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Human-readable list of which fields the AI's reply changes. */
function changedFieldsOf(form: QuestionForm, patch: Partial<QuestionForm>): string[] {
  const changed: string[] = [];
  if (patch.text !== undefined && patch.text.trim() !== form.text.trim()) changed.push("Question");
  if (patch.options !== undefined && JSON.stringify(patch.options) !== JSON.stringify(form.options)) {
    changed.push("Options");
  }
  if (patch.picked !== undefined && [...patch.picked].sort().join() !== [...form.picked].sort().join()) {
    changed.push(
      `Right answer (${form.picked.map(letter).join(", ") || "none"} → ${patch.picked.map(letter).join(", ")})`,
    );
  }
  if (patch.natValue !== undefined && patch.natValue !== form.natValue) {
    changed.push(`Right answer (${form.natValue || "none"} → ${patch.natValue})`);
  }
  if (patch.natTol !== undefined && patch.natTol !== form.natTol) {
    changed.push(`Allowed error (${form.natTol} → ${patch.natTol})`);
  }
  if (patch.strAnswers !== undefined && patch.strAnswers.trim() !== form.strAnswers.trim()) {
    changed.push("Accepted answers");
  }
  if (patch.strMatch !== undefined && patch.strMatch !== form.strMatch) changed.push("How it is compared");
  if (patch.strCase !== undefined && patch.strCase !== form.strCase) changed.push("Capital letters rule");
  if (patch.starter !== undefined && patch.starter !== form.starter) changed.push("Starter code");
  if (patch.explanation !== undefined && patch.explanation.trim() !== form.explanation.trim()) changed.push("Solution");
  if (patch.difficulty !== undefined && patch.difficulty !== form.difficulty) {
    changed.push(`Difficulty (${form.difficulty || "none"} → ${patch.difficulty})`);
  }
  if (patch.tags !== undefined && patch.tags !== form.tags) changed.push("Tags");
  return changed;
}

/** The current question as a downloadable JSON file. */
function questionJsonOf(form: QuestionForm): string {
  const base: Record<string, unknown> = { format: "orbit-question-fix", type: form.type, text: form.text.trim() };
  if (form.type === "mcq" || form.type === "msq") {
    base.options = form.options.map((o) => o.trim());
    base.answer = form.type === "mcq" ? (form.picked.length ? letter(form.picked[0]) : null) : form.picked.map(letter);
  } else if (form.type === "nat") {
    base.answer = form.natValue.trim() === "" || isNaN(Number(form.natValue)) ? null : Number(form.natValue);
    base.tolerance = Number(form.natTol) || 0;
  } else if (form.type === "str") {
    base.answer = form.strAnswers
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    base.match = form.strMatch;
    base.case_sensitive = form.strCase;
  } else {
    base.starter = form.starter;
  }
  base.explanation = form.explanation.trim();
  base.difficulty = form.difficulty || null;
  base.tags = form.tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return JSON.stringify(base, null, 2);
}

export function FixQuestionDialog({
  form,
  prompt,
  onFill,
  onClose,
}: {
  form: QuestionForm;
  prompt: () => string;
  onFill: (patch: Partial<QuestionForm>, notes: string) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [reply, setReply] = useState("");
  const check = useMemo(() => (reply.trim() ? readEditReply(reply, form) : null), [reply, form]);
  const changed = useMemo(() => (check?.ok ? changedFieldsOf(form, check.patch) : []), [check, form]);

  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const fill = () => {
    if (!check?.ok) return;
    close();
    onFill(check.patch, check.notes);
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title="Fix with AI"
      footer={
        <>
          <Button variant="soft" shape="box" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" shape="box" disabled={!check?.ok} onClick={fill}>
            Fill the boxes
          </Button>
        </>
      }
    >
      <AiSteps
        giveText="Paste it into any AI chat. It carries this question and the rules for fixing it."
        prompt={prompt}
        file={{
          label: "Download JSON",
          onDownload: () => downloadText("question.json", questionJsonOf(form)),
        }}
        hint="**Fill the boxes** opens the question with the changes in it. Check them there, then save."
        pasteText="It is checked the moment it lands. Nothing is saved until you press Fill the boxes."
        placeholder='{ "type": "…", "text": "…", … }'
        value={reply}
        onChange={setReply}
        result={
          <div className="grid gap-3">
            {check && !check.ok && (
              <Callout tone="warn" title="Can't fill the boxes yet:">
                <ul className="m-0 grid gap-1 pl-5">
                  {check.errors.map((e) => (
                    <li key={e}>
                      <Text as="span">{e}</Text>
                    </li>
                  ))}
                </ul>
              </Callout>
            )}

            {check?.ok && (
              <div className="grid gap-2.5 rounded-[14px] border border-line bg-sheet-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="green">Ready to fill</Pill>
                  <Text as="span" variant="muted">
                    {changed.length
                      ? `Changes: ${changed.length === 1 ? "1 field" : `${changed.length} fields`}`
                      : "No fields changed."}
                  </Text>
                </div>
                {changed.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {changed.map((item) => (
                      <Pill key={item} tone="neutral">
                        {item}
                      </Pill>
                    ))}
                  </div>
                )}
              </div>
            )}

            {check?.ok && check.warnings.length > 0 && (
              <Callout tone="info" title="Check before you save">
                <ul className="m-0 grid gap-1 pl-5">
                  {check.warnings.map((w) => (
                    <li key={w}>
                      <Text as="span">{w}</Text>
                    </li>
                  ))}
                </ul>
              </Callout>
            )}
          </div>
        }
      >
        <PictureTiles form={form} />
      </AiSteps>
    </Dialog>
  );
}
