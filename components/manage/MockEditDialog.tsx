"use client";
// Manage pack → Mock tests → Edit with JSON (the list, for one or several mocks; a mock's page, for that mock).
// Step 1: pick the mocks, then copy an AI prompt that carries them as an "orbit-mock-edit" file (lib/mockEdit.ts,
// lib/prompts/mockEditPrompt.ts) or download the file to change by hand. Step 2: paste or drop the edited file; it
// is checked against the bank as it lands (mockEdit.check) and a preview lists what changes per mock and per
// question. Nothing is saved until Apply (mockEdit.apply: all or nothing). Editing practice questions in bulk is a
// separate screen.

import { useEffect, useState } from "react";
import {
  Button,
  Callout,
  Checkbox,
  CopyButton,
  Dialog,
  Disclosure,
  FileInput,
  Pill,
  Text,
  TextArea,
  useToast,
} from "@/components/ui";
import { Step } from "@/components/dashboard/PlanOnboarding";
import { IconUpload } from "@/components/icons";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { useUndoChange } from "@/components/utils/useUndoChange";
import type { ResultOf } from "@/lib/db/queries";
import { downloadText } from "@/lib/download";
import { fileNameOf } from "@/lib/manage";
import { mockEditPromptFor } from "@/lib/prompts/mockEditPrompt";

type Check = ResultOf<"mockEdit.check">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Pasting is for one file's text; a huge one is better dropped as a file. */
const PASTE_MAX = 400_000;
const CLOSE_MS = 200; // Dialog's fade-out

/** What the file would change, before anything is saved. */
function Preview({
  check,
  deleteLeftover,
  setDeleteLeftover,
}: {
  check: Extract<Check, { ok: true }>;
  deleteLeftover: boolean;
  setDeleteLeftover: (on: boolean) => void;
}) {
  const s = check.summary;
  return (
    <div className="grid gap-3.5 rounded-lg border border-line glass-card p-4 shadow-[inset_3px_0_0_var(--green)]">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="green">Ready to apply</Pill>
        <Text as="span" variant="muted">
          {[
            s.editedTotal ? plural(s.editedTotal, "question changes", "questions change") : "",
            s.unchanged ? `${s.unchanged} unchanged` : "",
            s.added ? plural(s.added, "new question") : "",
            s.reused ? `${s.reused} already in your bank` : "",
            s.merged.length ? `${s.merged.length} merged` : "",
          ]
            .filter(Boolean)
            .join(" · ") || "No question changes"}
        </Text>
      </div>
      <div className="grid gap-2">
        {s.mocks.map((m, i) => (
          <div key={m.id ?? `new-${i}`} className="grid gap-1.5 rounded-[14px] bg-sheet px-3.5 py-2.5">
            <Text as="span" className="min-w-0 font-bold">
              {m.name}
            </Text>
            <span className="flex flex-wrap gap-1.5">
              <Pill tone="neutral">{plural(m.questions, "question")}</Pill>
              {m.edited > 0 && <Pill tone="accent">{`${m.edited} changed`}</Pill>}
              {m.added > 0 && <Pill tone="green">{`+${m.added} added`}</Pill>}
              {m.dropped > 0 && <Pill tone="red">{`−${m.dropped} taken out`}</Pill>}
            </span>
            {m.changes.length > 0 && <Text variant="small">{m.changes.join(" · ")}</Text>}
          </div>
        ))}
      </div>
      {s.edited.length > 0 && (
        <Disclosure title={`Which fields change (${plural(s.editedTotal, "question")})`}>
          <ul className="m-0 grid max-h-64 gap-1 overflow-auto pl-5">
            {s.edited.map((e) => (
              <li key={e.id}>
                <Text as="span" variant="small">{`\`${e.id}\`: ${e.fields.join(", ")}`}</Text>
              </li>
            ))}
            {s.editedTotal > s.edited.length && (
              <li>
                <Text as="span" variant="hint">{`…and ${s.editedTotal - s.edited.length} more.`}</Text>
              </li>
            )}
          </ul>
        </Disclosure>
      )}
      {s.merged.length > 0 && (
        <Callout
          tone="info"
          title={`${plural(s.merged.length, "repeated question becomes one", "repeated questions become one each")}`}
        >
          <Text variant="small">
            After this edit these copies are word for word the same, so each pair is kept once. The copy on the left
            goes: its mocks use the one on the right, and its past answers, plan links and bookmark move there. The one
            on the right keeps its own explanation, tags and marks.
          </Text>
          <ul className="m-0 mt-1.5 grid max-h-48 gap-1 overflow-auto pl-5">
            {s.merged.map((m) => (
              <li key={m.drop}>
                <Text as="span" variant="small">
                  {`\`${m.drop}\` → \`${m.keep}\`${m.mocks.length ? ` (used in ${m.mocks.map((n) => `"${n}"`).join(", ")})` : ""}`}
                </Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}
      {s.removed > 0 && (
        <Callout
          tone={deleteLeftover ? "caution" : "info"}
          title={
            deleteLeftover
              ? `${plural(s.removed, "mock-only question")} will be deleted`
              : `${plural(s.removed, "mock-only question moves", "mock-only questions move")} to Practice`
          }
        >
          <Text variant="small">
            {deleteLeftover
              ? `${s.removed === 1 ? "It leaves" : "They leave"} every mock test. Any with past answers are kept in your stats (retired, not shown anywhere). Use **Download JSON** first if you might want them back.`
              : `${s.removed === 1 ? "It leaves" : "They leave"} every mock test, so ${s.removed === 1 ? "it moves" : "they move"} to the Practice bank with ${s.removed === 1 ? "its" : "their"} answers and stats.`}
          </Text>
          <div className="mt-2">
            <Checkbox checked={deleteLeftover} onChange={setDeleteLeftover} label="Delete them instead" />
          </div>
        </Callout>
      )}
      {check.warnings.length > 0 && (
        <Callout tone="info" title="Check before you apply">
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
  );
}

export function MockEditDialog({
  onClose,
  initial,
}: {
  /** the dialog has faded out */
  onClose: () => void;
  /** the mocks ticked when it opens (render it only while open, so each opening starts fresh) */
  initial: string[];
}) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const [picked, setPicked] = useState<string[]>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [source, setSource] = useState(""); // the text being checked (pasted, or the dropped file's)
  const [check, setCheck] = useState<Check | null>(null);
  const [deleteLeftover, setDeleteLeftover] = useState(false);
  const apply = useMutation("mockEdit.apply");
  const exp = useQuery("mockEdit.export", { mockIds: picked });
  const mocks = useQuery("manage.mocks").data ?? [];

  // the file to check: a dropped file wins over pasted text
  useEffect(() => {
    let live = true;
    if (files[0]) void files[0].text().then((t) => live && setSource(t));
    else setSource(text);
    return () => {
      live = false;
    };
  }, [files, text]);

  // check it as it lands (a short pause while typing)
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
    if (!r) return; // the hook already showed the error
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

  return (
    <Dialog open={open} onClose={close} size="wide" title="Edit mock tests with JSON">
      <div className="grid gap-4">
        <ol className="m-0 grid list-none gap-6 p-0">
          <Step n={1} title="Get the mock tests as JSON" delay={0} bare>
            <Text variant="muted">
              Tick the mock tests to edit. Copy the prompt into any AI chat and say what to change (fix questions, take
              some out, change the time, add questions or a whole new mock), or download the file and edit it yourself.
            </Text>
            {mocks.length > 1 && (
              <div className="grid max-h-56 gap-1 overflow-auto rounded-[14px] border border-line p-2.5">
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPicked(mocks.map((m) => m.id))}>
                    Tick all
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
                    Untick all
                  </Button>
                </div>
                {mocks.map((m) => (
                  <Checkbox
                    key={m.id}
                    checked={picked.includes(m.id)}
                    onChange={(on) => toggle(m.id, on)}
                    label={m.name}
                  />
                ))}
              </div>
            )}
            {picked.length === 0 ? (
              <Text variant="hint">Tick at least one mock test.</Text>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <CopyButton
                    variant="primary"
                    text={() => prompt?.prompt ?? ""}
                    label="Copy the AI prompt"
                    copiedLabel="Copied. Paste it into your AI chat"
                  />
                  <Button variant="soft" disabled={!fileText} onClick={() => downloadText(fileName, fileText)}>
                    Download JSON
                  </Button>
                </div>
                {exp.data && (
                  <Text variant="hint">
                    {`${plural(exp.data.mocks, "mock test")}, ${plural(exp.data.questions, "question")}.`}
                    {prompt?.attached
                      ? " Too long to paste in one message: download the JSON and attach it in the same chat as the prompt."
                      : ""}
                  </Text>
                )}
              </>
            )}
          </Step>
          <Step n={2} title="Paste or drop the edited JSON" delay={0} bare>
            <FileInput
              accept=".json,application/json"
              files={files}
              onChange={setFiles}
              title="Drop the edited file here"
              description="Checked the moment it lands · nothing is saved until you press Apply"
              buttonLabel={
                <span className="inline-flex items-center gap-1.5">
                  <IconUpload /> Upload JSON file
                </span>
              }
            />
            <TextArea
              aria-label="Paste the edited JSON"
              rows={6}
              spellCheck={false}
              className="font-mono text-xs"
              placeholder='…or paste it here: { "format": "orbit-mock-edit", "mocks": [ … ], "questions": [ … ] }'
              value={
                text.length > PASTE_MAX
                  ? `(${(text.length / 1e6).toFixed(1)} MB pasted: too big to show. Check the preview below, or press Clear.)`
                  : text
              }
              readOnly={text.length > PASTE_MAX}
              onChange={(e) => setText(e.target.value)}
            />
            {(text || files.length > 0) && (
              <div>
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => {
                    setText("");
                    setFiles([]);
                  }}
                >
                  Clear
                </Button>
              </div>
            )}
          </Step>
        </ol>

        {check && !check.ok && (
          <div role="alert">
            <Callout tone="warn" title="Can't apply this file yet:">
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
        {check?.ok && check.summary.nothing && (
          <Callout tone="info" title="Nothing to change">
            This file matches your mock tests as they are.
          </Callout>
        )}
        {check?.ok && !check.summary.nothing && (
          <Preview check={check} deleteLeftover={deleteLeftover} setDeleteLeftover={setDeleteLeftover} />
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!check?.ok || check.summary.nothing}
            loading={apply.pending}
            onClick={applyIt}
          >
            Apply changes
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
