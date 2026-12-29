"use client";
// Question pack → Mock tests: cream sheets (no cord across), reorder dialog, Edit with JSON,
// Upload a mock test, Delete all mock tests, inline Add a mock test, and MockDetail when one is opened.

import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MockDetail } from "@/components/manage/MockDetail";
import { MockEditDialog } from "@/components/manage/MockEditDialog";
import { PackMockSheet } from "@/components/manage/PackMockSheet";
import { PackUpload } from "@/components/manage/PackUpload";
import type { Overview } from "@/components/manage/QuestionsPanel";
import type { Celebration } from "@/components/practice/ImportCelebration";
import { IconChevronDown, IconCode, IconList, IconTrash, IconUpload } from "@/components/icons";
import {
  Button,
  ConfirmDialog,
  CopyButton,
  Dialog,
  Heading,
  IconButton,
  Loading,
  Rich,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { pushQuery } from "@/components/utils/useTab";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { useMutation, useQuery } from "@/lib/db/client";
import { DELETE_MOCKS_PHRASE } from "@/lib/manage";
import { questionsPrompt } from "@/lib/prompts/questionsPrompt";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function MocksPanel({ overview, onLoaded }: { overview: Overview; onLoaded: (c: Celebration) => void }) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const sp = useSearchParams();
  const pathname = usePathname();
  const open = sp.get("mock");
  const { data: mocks } = useQuery("manage.mocks");
  const add = useMutation("manage.addMock");
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("180");
  const [err, setErr] = useState("");
  const [wiping, setWiping] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const move = useMutation("manage.moveMock");
  const wipe = useMutation("manage.emptyBank");
  const [shown, setShown] = useState(open);
  const [slide, setSlide] = useState<"open" | "back" | null>(null);

  if (shown !== open) {
    setShown(open);
    setSlide(open ? "open" : "back");
  }
  const anim = slide === "open" ? "animate-mock-open" : slide === "back" ? "animate-mock-back" : undefined;

  const wipeAll = async () => {
    const r = await wipe.run({ bank: "mock" });
    if (!r) return false;
    toast(
      `Deleted ${plural(r.mocks, "mock test")} and ${plural(r.questions, "mock question")}.`,
      "neutral",
      await undoChange(),
    );
    return true;
  };

  const go = (id: string | null) => {
    const p = new URLSearchParams(sp.toString());
    if (id) p.set("mock", id);
    else p.delete("mock");
    pushQuery(pathname, p);
  };

  const addIt = async () => {
    const r = await add.run({ name, minutes });
    if (!r) return;
    if (!r.ok) return setErr(r.error);
    toast(`Added the mock test "${name.trim()}". Open it to add sections and questions.`, "success");
    setName("");
    setErr("");
  };

  if (open) {
    return (
      <div key={open} className={anim}>
        <MockDetail overview={overview} mockId={open} onBack={() => go(null)} />
      </div>
    );
  }

  if (!mocks) return <Loading label="Loading mock tests…" />;

  return (
    <div key="list" className={anim}>
      <div className="flex flex-wrap items-center gap-3">
        <Text className="min-w-0 flex-[1_1_280px] text-on-sky-2!">
          Each mock test has its own questions, and can use practice questions too.
        </Text>
        <div className="flex flex-wrap items-center gap-2">
          {mocks.length > 1 && (
            <Button variant="soft" size="sm" icon={<IconList />} onClick={() => setOrdering(true)}>
              Reorder
            </Button>
          )}
          {mocks.length > 0 && (
            <Button variant="soft" size="sm" icon={<IconCode />} onClick={() => setEditing(true)}>
              Edit with JSON
            </Button>
          )}
          <Button variant="soft" size="sm" icon={<IconUpload />} onClick={() => setUploading(true)}>
            Upload a mock test
          </Button>
          {mocks.length > 0 && (
            <Button variant="soft" size="sm" icon={<IconTrash />} onClick={() => setWiping(true)}>
              Delete all mock tests
            </Button>
          )}
        </div>
      </div>

      {mocks.length === 0 ? (
        <div className="my-4 rounded-[12px] bg-sheet p-6 text-center">
          <Text variant="muted">No mock tests yet.</Text>
        </div>
      ) : (
        <div className="my-4 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-5 gap-y-[30px] pt-4">
          {mocks.map((m) => (
            <PackMockSheet key={m.id} mock={m} onOpen={() => go(m.id)} />
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-2.5">
        <Heading level={3} className="inline-flex items-center gap-2 text-on-sky!">
          <span
            aria-hidden="true"
            className="size-[18px] shrink-0 bg-accent"
            style={{ clipPath: "polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)" }}
          />
          Add a mock test
        </Heading>
        <div className="flex flex-wrap items-center gap-2.5">
          <TextField
            className="min-w-[180px] flex-[1_1_240px]"
            aria-label="Mock test name"
            placeholder="Name, e.g. Mock test 3"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void addIt();
            }}
          />
          <TextField
            className="w-[110px]"
            aria-label="Minutes"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
          <Button variant="primary" loading={add.pending} onClick={addIt}>
            Add mock test
          </Button>
        </div>
        {err && (
          <Text variant="error" className="text-on-sky!">
            {err}
          </Text>
        )}
      </div>

      {editing && (
        <MockEditDialog onClose={() => setEditing(false)} initial={mocks.length === 1 ? [mocks[0].id] : []} />
      )}

      <Dialog
        open={ordering}
        onClose={() => setOrdering(false)}
        title="Reorder mock tests"
        footer={
          <Button variant="primary" onClick={() => setOrdering(false)}>
            Done
          </Button>
        }
      >
        <div className="grid gap-3">
          <Text variant="small">Move a mock up or down. Every mock list (here and in Practice) shows this order.</Text>
          <ol className="m-0 grid list-none gap-1.5 p-0">
            {mocks.map((m, i) => (
              <li key={m.id} className="flex items-center gap-3 rounded-md border border-line glass-card px-3 py-2">
                <span className="w-6 shrink-0 text-right text-sm text-gray tabular-nums">
                  <Rich text={String(i + 1)} />
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  <Rich text={m.name} />
                </span>
                <IconButton
                  size="sm"
                  label={`Move ${m.name} up`}
                  disabled={i === 0 || move.pending}
                  onClick={() => void move.run({ id: m.id, dir: -1 })}
                >
                  <IconChevronDown className="rotate-180" />
                </IconButton>
                <IconButton
                  size="sm"
                  label={`Move ${m.name} down`}
                  disabled={i === mocks.length - 1 || move.pending}
                  onClick={() => void move.run({ id: m.id, dir: 1 })}
                >
                  <IconChevronDown />
                </IconButton>
              </li>
            ))}
          </ol>
        </div>
      </Dialog>

      <ConfirmDialog
        open={wiping}
        onClose={() => setWiping(false)}
        title="Delete all mock tests?"
        phrase={DELETE_MOCKS_PHRASE}
        heading="This deletes every mock test."
        warning={`It deletes **every mock test** (${mocks.length}) and their mock-only questions. Practice questions they used stay in Practice. Your past mock results and answers stay in your stats. You can roll it back under **Settings → Data → Restore points**.`}
        keepLabel="Keep them"
        confirmLabel="Delete all mock tests"
        pending={wipe.pending}
        onConfirm={wipeAll}
      />

      <Dialog open={uploading} onClose={() => setUploading(false)} title="Upload a mock test" size="wide">
        <div className="grid gap-4">
          <Text variant="small" block>
            A mock test comes as a question file: its mock-only questions plus the test (name, minutes, sections). Copy
            the prompt into any AI chat, answer its questions, then drop or paste the JSON it gives back. Each file is
            loaded as its own pack (listed in **Upload**). A mock runs in full screen unless the file says
            `"full_screen": false`.
          </Text>
          <div>
            <CopyButton
              variant="primary"
              text={() => questionsPrompt("mocks")}
              label="Copy AI prompt: mock test"
              copiedLabel="Copied. Paste it into your AI chat"
            />
          </div>
          <PackUpload
            title="Drop your mock test file(s) here"
            hint={{
              noMocks: "This file holds **no mock test**: its questions still load, but no new card appears here.",
            }}
            onLoaded={(c) => {
              setUploading(false);
              onLoaded(c);
            }}
          />
        </div>
      </Dialog>
    </div>
  );
}
