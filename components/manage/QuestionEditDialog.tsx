"use client";
// Manage pack → Questions → Edit with JSON (Practice and Programming banks). Step 1: tick the topics, then copy an AI
// prompt that carries their questions as an "orbit-question-edit" file (lib/questionEdit.ts,
// lib/prompts/questionEditPrompt.ts) or download the file to change by hand. Step 2: paste or drop the edited file;
// it is checked against the bank as it lands (questionEdit.check) and a preview lists the questions added and which
// change. A question with no "id" in the file is new and joins this bank (Upload stays for a whole new pack);
// "delete": true deletes one. Nothing is saved until Apply (questionEdit.apply: all or nothing). Mock tests have their own screen
// (MockEditDialog).

import { useEffect, useState } from "react";
import {
  Button,
  Callout,
  Checkbox,
  Code,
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
import type { EditBank } from "@/lib/questionEdit";
import { downloadText } from "@/lib/download";
import { BANK_LABEL, fileNameOf } from "@/lib/manage";
import { questionEditPromptFor } from "@/lib/prompts/questionEditPrompt";

type Check = ResultOf<"questionEdit.check">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Pasting is for one file's text; a huge one is better dropped as a file. */
const PASTE_MAX = 400_000;
const CLOSE_MS = 200; // Dialog's fade-out
/** Past this many questions an AI chat tends to skip or garble some: the hint says to tick fewer topics. */
const AI_COMFORT = 150;

type Summary = Extract<Check, { ok: true }>["summary"];
/** The preview's groups, in order: only the ids of the questions in each. */
const GROUPS: { key: keyof Summary["groups"]; label: string; count: (s: Summary) => number }[] = [
  { key: "changed", label: "Changed", count: (s) => s.changed },
  { key: "suspended", label: "Suspended", count: (s) => s.suspended },
  { key: "restored", label: "Brought back", count: (s) => s.restored },
  { key: "bookmarked", label: "Bookmarked", count: (s) => s.bookmarked },
  { key: "unbookmarked", label: "Bookmark removed", count: (s) => s.unbookmarked },
  { key: "deleted", label: "Deleted", count: (s) => s.deleted },
];

/** What the file would change, before anything is saved. */
function Preview({ check }: { check: Extract<Check, { ok: true }> }) {
  const s = check.summary;
  return (
    <div className="grid gap-3.5 rounded-lg border border-line glass-card p-4 shadow-[inset_3px_0_0_var(--green)]">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="green">Ready to apply</Pill>
        <Text as="span" variant="muted">
          {[
            s.added ? `${s.added} added` : "",
            s.changed ? `${s.changed} changed` : "",
            s.unchanged ? `${s.unchanged} unchanged` : "",
            s.merged.length ? `${s.merged.length} merged` : "",
            s.suspended ? `${s.suspended} suspended` : "",
            s.restored ? `${s.restored} brought back` : "",
            s.bookmarked ? `${s.bookmarked} bookmarked` : "",
            s.unbookmarked ? `${s.unbookmarked} bookmark${s.unbookmarked === 1 ? "" : "s"} removed` : "",
            s.deleted ? `${s.deleted} deleted` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </div>
      {s.addedList.length > 0 && (
        <Disclosure title={`Added (${s.added})`} defaultOpen>
          <ul className="m-0 grid max-h-48 gap-1 overflow-auto pl-5">
            {s.addedList.map((a) => (
              <li key={a.where}>
                <Text as="span" variant="small">{`\`${a.where}\` ${a.label}`}</Text>
              </li>
            ))}
            {s.added > s.addedList.length && (
              <li className="list-none">
                <Text as="span" variant="hint">{`…and ${s.added - s.addedList.length} more.`}</Text>
              </li>
            )}
          </ul>
        </Disclosure>
      )}
      {GROUPS.map(({ key, label, count }) =>
        s.groups[key].length ? (
          <Disclosure key={key} title={`${label} (${count(s)})`} defaultOpen>
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-auto">
              {s.groups[key].map((id) => (
                <Code key={id}>{id}</Code>
              ))}
              {count(s) > s.groups[key].length && (
                <Text as="span" variant="hint">{`…and ${count(s) - s.groups[key].length} more.`}</Text>
              )}
            </div>
          </Disclosure>
        ) : null,
      )}
      {s.merged.length > 0 && (
        <Callout
          tone="info"
          title={`${plural(s.merged.length, "repeated question becomes one", "repeated questions become one each")}`}
        >
          <Text variant="small">
            After this edit these copies are word for word the same, so each pair is kept once. The copy on the left
            goes: its past answers, plan links, bookmark and mock slots move to the one on the right, which keeps its
            own explanation, tags and marks.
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

export function QuestionEditDialog({
  onClose,
  bank,
  initial,
}: {
  /** the dialog has faded out */
  onClose: () => void;
  bank: EditBank;
  /** the topics ticked when it opens; empty = every topic (render it only while open, so each opening starts fresh) */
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
  const [picked, setPicked] = useState<string[] | null>(initial.length ? initial : null); // null = all, once loaded
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [source, setSource] = useState(""); // the text being checked (pasted, or the dropped file's)
  const [check, setCheck] = useState<Check | null>(null);
  const apply = useMutation("questionEdit.apply");
  const ticked = picked ?? topics?.map((t) => t.id) ?? [];
  const exp = useQuery("questionEdit.export", { bank, topicIds: ticked });

  useEffect(() => {
    let live = true;
    if (files[0]) void files[0].text().then((t) => live && setSource(t));
    else setSource(text);
    return () => {
      live = false;
    };
  }, [files, text]);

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
    if (!r) return; // the hook already showed the error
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

  // the topic list, grouped under each subject
  const groups: { subject: string; topics: NonNullable<typeof topics> }[] = [];
  for (const t of topics ?? []) {
    const g = groups.at(-1);
    if (g && g.subject === t.subject_name) g.topics.push(t);
    else groups.push({ subject: t.subject_name, topics: [t] });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title={`Edit ${BANK_LABEL[bank].toLowerCase()} questions with JSON`}
    >
      <div className="grid gap-4">
        <ol className="m-0 grid list-none gap-6 p-0">
          <Step n={1} title="Get the questions as JSON" delay={0} bare>
            <Text variant="muted">
              Tick the topics to edit. Copy the prompt into any AI chat and say what to change (fix the maths or
              wording, options, answers, explanations, marks, topics, tags, suspend or bring back, bookmarks and their
              notes) or which questions to add or delete, or download the file and edit it yourself. Every question
              keeps its answers, stats, bookmarks and plan links. A question written with no `id` is new and joins this
              bank (**Upload** is for loading a whole new pack); `"delete": true` deletes one.
            </Text>
            {topics && topics.length === 0 && (
              <Text variant="hint">
                {
                  'This bank has no questions yet. Add some in step 2: `{ "format": "orbit-question-edit", "questions": [ … ] }` with each question written in full and no `id`.'
                }
              </Text>
            )}
            {topics && topics.length > 1 && (
              <div className="grid max-h-64 gap-1 overflow-auto rounded-[14px] border border-line p-2.5">
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPicked(topics.map((t) => t.id))}>
                    Tick all
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
                    Untick all
                  </Button>
                </div>
                {groups.map((g) => (
                  <div key={g.subject} className="grid gap-1">
                    <Text as="span" variant="small" className="mt-1.5 font-bold">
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
            {topics && topics.length > 0 && ticked.length === 0 ? (
              <Text variant="hint">Tick at least one topic.</Text>
            ) : (
              topics &&
              topics.length > 0 && (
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
                      {exp.data.total > shown
                        ? `${plural(exp.data.total, "question")}; the file holds the first ${shown}. Tick fewer topics to edit the rest.`
                        : `${plural(shown, "question")}.`}
                      {shown > AI_COMFORT
                        ? " AI chats work best with fewer questions at a time: tick a few topics."
                        : ""}
                      {prompt?.attached
                        ? " Too long to paste in one message: download the JSON and attach it in the same chat as the prompt."
                        : ""}
                    </Text>
                  )}
                </>
              )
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
              placeholder='…or paste it here: { "format": "orbit-question-edit", "questions": [ … ] }'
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
            This file matches your questions as they are.
          </Callout>
        )}
        {check?.ok && !check.summary.nothing && <Preview check={check} />}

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
