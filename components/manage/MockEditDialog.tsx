"use client";
// Manage pack → Mock tests → Edit with JSON.
// Uses AiSteps with the app's own prompt (lib/prompts/mockEditPrompt.ts) and check (mockEdit.check),
// showing what changes per mock and per question before anything is saved (mockEdit.apply: all or nothing).

import { useEffect, useState } from "react";
import { AiSteps, Button, Callout, Checkbox, Dialog, Text, useToast } from "@/components/ui";
import { MockEditPreview } from "@/components/manage/MockEditPreview";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { downloadText } from "@/lib/download";
import { fileNameOf } from "@/lib/manage";
import { mockEditPromptFor } from "@/lib/prompts/mockEditPrompt";

type Check = ResultOf<"mockEdit.check">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PASTE_MAX = 400_000;
const CLOSE_MS = 200; // Dialog's fade-out

export function MockEditDialog({ onClose, initial }: { onClose: () => void; initial: string[] }) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const [picked, setPicked] = useState<string[]>(initial);
  const [source, setSource] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [deleteLeftover, setDeleteLeftover] = useState(false);
  const apply = useMutation("mockEdit.apply");
  const exp = useQuery("mockEdit.export", { mockIds: picked });
  const mocks = useQuery("manage.mocks").data ?? [];

  useEffect(() => {
    if (!source.trim()) return setCheck(null);
    let live = true;
    const t = setTimeout(() => {
      void dbCall("mockEdit.check", { text: source }).then((r) => live && setCheck(r));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [source]);

  const fileText = exp.data ? JSON.stringify(exp.data.file, null, 2) : "";
  const prompt = fileText ? mockEditPromptFor(fileText) : null;
  const fileName = fileNameOf(
    exp.data && exp.data.names.length === 1 ? `${exp.data.names[0]} edit` : `${exp.data?.mocks ?? 0} mock tests edit`,
  );
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)).filter((x, i, a) => a.indexOf(x) === i));

  const applyIt = async () => {
    const r = await apply.run({ text: source, leftover: deleteLeftover ? "delete" : "practice" });
    if (!r) return;
    if (!r.ok) return setCheck(r);
    toast(
      [
        r.edited ? plural(r.edited, "question") + " changed" : "",
        r.added ? plural(r.added, "question") + " added" : "",
        r.mocksAdded ? plural(r.mocksAdded, "mock test") + " added" : "",
        r.merged ? plural(r.merged, "repeated question") + " merged" : "",
        r.removed ? plural(r.removed, "mock-only question") + " deleted" : "",
        r.toPractice ? plural(r.toPractice, "question") + " moved to Practice" : "",
      ]
        .filter(Boolean)
        .join(", ") + ".",
      "success",
      await undoChange(),
    );
    close();
  };

  const hint =
    picked.length === 0
      ? "Tick at least one mock test."
      : exp.data
        ? `${plural(exp.data.mocks, "mock test")}, ${plural(exp.data.questions, "question")}.${
            prompt?.attached
              ? " Too long to paste in one message: download the JSON and attach it in the same chat as the prompt."
              : ""
          }`
        : undefined;

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title="Edit mock tests with JSON"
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
        giveTitle="Get the mock tests as JSON"
        giveText="Tick the mock tests to edit. Copy the prompt into any AI chat and say what to change, or download the file and edit it yourself."
        prompt={() => prompt?.prompt ?? ""}
        file={fileText ? { label: "Download JSON", onDownload: () => downloadText(fileName, fileText) } : undefined}
        hint={hint}
        pasteTitle="Paste or drop the edited JSON"
        pasteText="Checked the moment it lands. Nothing is saved until you press Apply changes."
        placeholder='{ "format": "orbit-mock-edit", "mocks": [ … ], "questions": [ … ] }'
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
                This file matches your mock tests as they are.
              </Callout>
            )}
            {check?.ok && !check.summary.nothing && (
              <MockEditPreview check={check} deleteLeftover={deleteLeftover} setDeleteLeftover={setDeleteLeftover} />
            )}
          </div>
        }
      >
        {mocks.length > 1 && (
          <div className="grid max-h-56 gap-1 overflow-auto rounded-[14px] border border-line bg-sheet-2 p-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => setPicked(mocks.map((m) => m.id))}>
                Tick all
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
                Untick all
              </Button>
            </div>
            {mocks.map((m) => (
              <Checkbox key={m.id} checked={picked.includes(m.id)} onChange={(on) => toggle(m.id, on)} label={m.name} />
            ))}
          </div>
        )}
      </AiSteps>
    </Dialog>
  );
}
