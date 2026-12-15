"use client";
// Question editor → "Fix question", laid out like the routine import (components/routine/RoutineImport.tsx): step 1
// copies a prompt (lib/prompts/editPrompt.ts) for any AI chat, with the question's pictures as tiles to copy into
// the same chat (the clipboard holds one picture at a time, so each is copied with a right-click); step 2 takes the
// AI's whole reply back, checks it as it lands (readEditReply), and fills the editor's boxes. Nothing is saved here:
// the filled boxes wait in the editor to be checked and saved. The right answer is never read from the reply.

import { useMemo, useState } from "react";
import { Step } from "@/components/dashboard/PlanOnboarding";
import { SendToAgentButton } from "@/components/chat/SendToAgentButton";
import { Button, Callout, CopyButton, Dialog, Text, TextArea } from "@/components/ui";
import { useImageResolver } from "@/components/utils/images";
import { pictureList, refToHash } from "@/lib/images";
import { questionTexts, readEditReply } from "@/lib/prompts/editPrompt";
import type { QuestionForm } from "@/lib/manage";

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
              className="relative grid size-24 place-items-center overflow-hidden rounded-md border border-line bg-sheet-2"
            >
              {url ? (
                <img src={url} alt={p.alt || `Picture ${i + 1}`} className="max-h-full max-w-full object-contain" />
              ) : (
                <Text variant="small">Not found</Text>
              )}
              <span className="absolute top-1 left-1 rounded-sm bg-sheet px-1.5 text-xs font-bold text-ink">
                {i + 1}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function FixQuestionDialog({
  form,
  prompt,
  onFill,
  onClose,
}: {
  form: QuestionForm;
  /** the prompt to copy (built when clicked, from the boxes as they are now) */
  prompt: () => string;
  /** the boxes read from the reply and the AI's notes ("" if none) */
  onFill: (patch: Partial<QuestionForm>, notes: string) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [reply, setReply] = useState("");
  const check = useMemo(() => (reply.trim() ? readEditReply(reply, form) : null), [reply, form]);

  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const fill = () => {
    if (!check?.ok) return;
    onFill(check.patch, check.notes);
    close();
  };

  return (
    <Dialog open={open} onClose={close} size="wide" title="Fix question">
      <div className="grid gap-4">
        <ol className="m-0 grid list-none gap-6 p-0">
          <Step n={1} title="Ask an AI to fix it" delay={0} bare>
            <Text variant="muted">
              Copy this prompt into any AI chat. It carries the question as JSON and the rules for fixing it: OCR slips,
              broken maths, missing pieces, and pictures that only repeat the text. The AI keeps the answer unless it
              can prove it wrong.
            </Text>
            <div className="flex flex-wrap gap-2">
              <CopyButton
                text={prompt}
                label="Copy the AI prompt"
                copiedLabel="Copied. Paste it into your AI chat"
                variant="primary"
              />
              <SendToAgentButton prompt={prompt} onReply={setReply} />
            </div>
            <PictureTiles form={form} />
          </Step>
          <Step n={2} title="Paste the AI's reply" delay={0} bare>
            <TextArea
              aria-label="Paste the AI's reply here"
              spellCheck={false}
              rows={6}
              className="font-mono text-xs"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={`Paste the reply, copied with the chat's copy button: { "type": "…", "text": "…", … }`}
            />
            {check?.ok && !check.warnings.length && (
              <Text variant="hint">
                Ready: fills the question, the answer, the explanation, the difficulty and the tags.
              </Text>
            )}
          </Step>
        </ol>

        {check && !check.ok && (
          <div role="alert">
            <Callout tone="warn" title="Can't fill the boxes yet:">
              <ul className="m-0 grid gap-1 pl-5">
                {check.errors.map((e) => (
                  <li key={e}>
                    <Text as="span">{e}</Text>
                  </li>
                ))}
              </ul>
            </Callout>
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

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!check?.ok} onClick={fill}>
            Fill the boxes
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
