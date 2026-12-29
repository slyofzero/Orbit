"use client";
// Manage pack → Questions → Edit with JSON (Practice and Programming banks).
// Uses AiSteps with the app's own prompt (lib/prompts/questionEditPrompt.ts) and check (questionEdit.check),
// showing what changes before anything is saved (questionEdit.apply: all or nothing).

import { useEffect, useState } from "react";
import { AiSteps, Button, Callout, Checkbox, Dialog, Text, useToast } from "@/components/ui";
import { QuestionEditPreview } from "@/components/manage/QuestionEditPreview";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { downloadText } from "@/lib/download";
import { BANK_LABEL, fileNameOf } from "@/lib/manage";
import { questionEditPromptFor } from "@/lib/prompts/questionEditPrompt";
import type { EditBank } from "@/lib/questionEdit";

type Check = ResultOf<"questionEdit.check">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PASTE_MAX = 400_000;
const CLOSE_MS = 200; // Dialog's fade-out
const AI_COMFORT = 150;

export function QuestionEditDialog({
  onClose,
  bank,
  initial,
}: {
  onClose: () => void;
  bank: EditBank;
  initial: string[];
}) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const topics = useQuery("questionEdit.topics", { bank }).data;
  const [picked, setPicked] = useState<string[] | null>(initial.length ? initial : null);
  const [source, setSource] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const apply = useMutation("questionEdit.apply");
  const ticked = picked ?? topics?.map((t) => t.id) ?? [];
  const exp = useQuery("questionEdit.export", { bank, topicIds: ticked });

  useEffect(() => {
    if (!source.trim()) return setCheck(null);
    let live = true;
    const t = setTimeout(() => {
      void dbCall("questionEdit.check", { text: source }).then((r) => live && setCheck(r));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [source]);

  const fileText = exp.data?.file.questions.length ? JSON.stringify(exp.data.file, null, 2) : "";
  const prompt = fileText ? questionEditPromptFor(fileText) : null;
  const one = topics && ticked.length === 1 ? topics.find((t) => t.id === ticked[0])?.name : undefined;
  const fileName = fileNameOf(`${one ?? BANK_LABEL[bank]} questions edit`);
  const shown = exp.data?.file.questions.length ?? 0;
  const toggle = (id: string, on: boolean) =>
    setPicked((on ? [...ticked, id] : ticked.filter((x) => x !== id)).filter((x, i, a) => a.indexOf(x) === i));

  const applyIt = async () => {
    const r = await apply.run({ text: source });
    if (!r) return;
    if (!r.ok) return setCheck(r);
    toast(
      [
        r.added ? plural(r.added, "question") + " added" : "",
        r.edited ? plural(r.edited, "question") + " changed" : "",
        r.merged ? plural(r.merged, "repeated question") + " merged" : "",
        r.suspended ? `${r.suspended} suspended` : "",
        r.restored ? `${r.restored} brought back` : "",
        r.bookmarked ? `${r.bookmarked} bookmarked` : "",
        r.unbookmarked ? plural(r.unbookmarked, "bookmark") + " removed" : "",
        r.deleted ? plural(r.deleted, "question") + " deleted" : "",
      ]
        .filter(Boolean)
        .join(", ") + ".",
      "success",
      await undoChange(),
    );
    close();
  };

  const groups: { subject: string; topics: NonNullable<typeof topics> }[] = [];
  for (const t of topics ?? []) {
    const g = groups.at(-1);
    if (g && g.subject === t.subject_name) g.topics.push(t);
    else groups.push({ subject: t.subject_name, topics: [t] });
  }

  const hint =
    topics && topics.length > 0 && ticked.length === 0
      ? "Tick at least one topic."
      : exp.data
        ? [
            exp.data.total > shown
              ? `${plural(exp.data.total, "question")}; the file holds the first ${shown}. Tick fewer topics to edit the rest.`
              : `${plural(shown, "question")}.`,
            shown > AI_COMFORT ? "AI chats work best with fewer questions at a time: tick a few topics." : "",
            prompt?.attached
              ? "Too long to paste in one message: download the JSON and attach it in the same chat as the prompt."
              : "",
          ]
            .filter(Boolean)
            .join(" ")
        : undefined;

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title={`Edit ${BANK_LABEL[bank].toLowerCase()} questions with JSON`}
      footer={
        <>
          <Button variant="soft" shape="box" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            shape="box"
            disabled={!check?.ok || check.summary.nothing}
            loading={apply.pending}
            onClick={applyIt}
          >
            Apply changes
          </Button>
        </>
      }
    >
      <AiSteps
        giveTitle="Get the questions as JSON"
        giveText="Tick the topics to edit. Copy the prompt into any AI chat and say what to change, or download the file and edit it yourself. A question written with no `id` is new and joins this bank; `delete: true` deletes one."
        prompt={() => prompt?.prompt ?? ""}
        file={fileText ? { label: "Download JSON", onDownload: () => downloadText(fileName, fileText) } : undefined}
        hint={hint}
        pasteTitle="Paste or drop the edited JSON"
        pasteText="Checked the moment it lands. Nothing is saved until you press Apply changes."
        placeholder='{ "format": "orbit-question-edit", "questions": [ … ] }'
        value={
          source.length > PASTE_MAX
            ? `(${(source.length / 1e6).toFixed(1)} MB loaded: too big to show. Check the preview below, or press Clear.)`
            : source
        }
        onChange={(next) => {
          if (source.length > PASTE_MAX && next.startsWith("(")) return;
          setSource(next);
        }}
        result={
          <div className="grid gap-3">
            {source && (
              <div>
                <Button variant="soft" size="sm" shape="box" onClick={() => setSource("")}>
                  Clear
                </Button>
              </div>
            )}
            {check && !check.ok && (
              <Callout tone="warn" title="Can't apply this file yet:">
                <ul className="m-0 grid gap-1 pl-5">
                  {check.errors.map((e) => (
                    <li key={e}>
                      <Text as="span">{e}</Text>
                    </li>
                  ))}
                </ul>
              </Callout>
            )}
            {check?.ok && check.summary.nothing && (
              <Callout tone="info" title="Nothing to change">
                This file matches your questions as they are.
              </Callout>
            )}
            {check?.ok && !check.summary.nothing && <QuestionEditPreview check={check} />}
          </div>
        }
      >
        {topics && topics.length === 0 && (
          <Text variant="hint">
            {
              'This bank has no questions yet. Add some in step 2: `{ "format": "orbit-question-edit", "questions": [ … ] }` with each question written in full and no `id`.'
            }
          </Text>
        )}
        {topics && topics.length > 1 && (
          <div className="grid max-h-60 gap-1 overflow-auto rounded-[14px] border border-line bg-sheet-2 p-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => setPicked(topics.map((t) => t.id))}>
                Tick all
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
                Untick all
              </Button>
            </div>
            {groups.map((g) => (
              <div key={g.subject} className="grid gap-1">
                <Text as="span" variant="small" className="mt-1.5 font-semibold">
                  {g.subject}
                </Text>
                {g.topics.map((t) => (
                  <Checkbox
                    key={t.id}
                    checked={ticked.includes(t.id)}
                    onChange={(on) => toggle(t.id, on)}
                    label={`${t.name} (${t.questions})`}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </AiSteps>
    </Dialog>
  );
}
