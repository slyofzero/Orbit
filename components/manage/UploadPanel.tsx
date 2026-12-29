"use client";
// Question pack → Upload: installed packs as PackCrate cards (rename, export, remove),
// then "What should the AI write?" (4 kinds) and AiSteps to copy the prompt, see an example,
// paste or drop JSON, preview, and load. Files are checked the moment they land.

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { PackCrate } from "@/components/hub/PackCrate";
import type { Celebration } from "@/components/practice/ImportCelebration";
import { sha256 } from "@/components/practice/PracticeOnboarding";
import {
  IconBox,
  IconClock,
  IconCode,
  IconList,
  IconPencil,
  IconSparkle,
  IconTrash,
  IconUpload,
} from "@/components/icons";
import {
  AiSteps,
  Button,
  Callout,
  Heading,
  ImportProblems,
  Pill,
  StatTile,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { formatDate, todayIST } from "@/lib/dates";
import { downloadText } from "@/lib/download";
import { fileNameOf } from "@/lib/manage";
import { questionsPrompt } from "@/lib/prompts/questionsPrompt";
import {
  LIMITS,
  bankRefErrors,
  parseQuestionFile,
  questionSummary,
  type QuestionFile,
  type QuestionParse,
} from "@/lib/questionFile";

type Pack = ResultOf<"manage.packs">[number];

type PromptKind = "pack" | "topics" | "programming" | "mocks";

const CRATE_COLOURS = ["pond", "brick", "leaf-dark", "plum"] as const;

const PROMPT_KINDS: { value: PromptKind; title: string; about: string; icon: ReactNode }[] = [
  { value: "pack", title: "Whole pack", about: "Everything, with mocks", icon: <IconBox className="size-5" /> },
  {
    value: "topics",
    title: "Topic questions",
    about: "Only the topics you name",
    icon: <IconList className="size-5" />,
  },
  {
    value: "programming",
    title: "Programming",
    about: "With starter code",
    icon: <IconCode className="size-5" />,
  },
  { value: "mocks", title: "Mock test", about: "One full timed test", icon: <IconClock className="size-5" /> },
];

const EXAMPLE_PACK = {
  format: "orbit-questions",
  name: "Vectors starter",
  questions: [
    {
      subject: "Linear algebra",
      topic: "Vector spaces",
      type: "mcq",
      difficulty: "easy",
      marks: 1,
      text: "What is the dimension of $\\mathbb{R}^3$?",
      options: ["$1$", "$2$", "$3$", "$9$"],
      answer: "C",
      explanation: "Three basis vectors span it.",
    },
    {
      subject: "Linear algebra",
      topic: "Vector spaces",
      type: "nat",
      difficulty: "easy",
      marks: 1,
      text: "What is the length of $(3, 4)$?",
      answer: 5,
      explanation: "$\\sqrt{9 + 16} = 5$.",
    },
  ],
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function checkText(text: string): Promise<QuestionParse> {
  const parse = parseQuestionFile(text);
  if (!parse.file?.bankRefs.length) return parse;
  const missing = await dbCall("pack.missing", { ids: parse.file.bankRefs.map((b) => b.id) });
  const errors = bankRefErrors(parse.file, new Set(missing));
  return errors.length ? { file: null, errors, warnings: parse.warnings } : parse;
}

function PackPreview({ file, warnings }: { file: QuestionFile; warnings: string[] }) {
  const sum = questionSummary(file);
  const counts = (
    [
      [sum.practice, "practice questions"],
      [sum.programming, "programming questions"],
      [sum.mockQuestions, "mock-only questions"],
      [sum.topics, "topics"],
      [sum.mocks, "mock tests"],
    ] as [number, string][]
  ).filter(([n]) => n > 0);

  return (
    <div className="grid gap-3 rounded-[12px] border border-line bg-sheet p-4 text-ink">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="green">Ready to load</Pill>
        <Text as="span" className="font-semibold">
          {file.name}
        </Text>
      </div>
      {counts.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
          {counts.map(([n, label]) => (
            <StatTile key={label} value={n} label={label} tone="accent" />
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="grid gap-1 border-t border-line pt-2.5">
          {warnings.map((w) => (
            <Text key={w} variant="small">
              {w}
            </Text>
          ))}
        </div>
      )}
    </div>
  );
}

export function UploadPanel({ onLoaded }: { onLoaded: (c: Celebration) => void }) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const { data: packs } = useQuery("manage.packs");
  const rename = useMutation("manage.renamePack");
  const remove = useMutation("manage.removePack");
  const imp = useMutation("pack.import");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const [kind, setKind] = useState<PromptKind>("pack");
  const [raw, setRaw] = useState("");
  const [checked, setChecked] = useState<{ hash: string; parse: QuestionParse } | null>(null);
  const [done, setDone] = useState<string[] | null>(null);

  useEffect(() => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setChecked(null);
      return;
    }
    let live = true;
    Promise.all([sha256(trimmed), checkText(trimmed)]).then(([hash, parse]) => {
      if (!live) return;
      setChecked({ hash, parse });
      setDone(null);
    });
    return () => {
      live = false;
    };
  }, [raw]);

  const exportPack = async (p: Pack) => {
    try {
      const r = await dbCall("manage.export", { packId: p.id });
      if (!r) return toast("That pack is gone.", "error");
      downloadText(fileNameOf(p.name), JSON.stringify(r.file, null, 2));
      toast(`Exported ${plural(r.questions, "question")} to ${fileNameOf(p.name)}.`, "success");
    } catch (e) {
      toast(`Export failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    }
  };

  const loadPack = async () => {
    if (!checked?.parse.file) return;
    const r = await imp.run({ text: raw.trim(), fileName: null, fileHash: checked.hash });
    if (!r) return;
    if (!r.ok) {
      setDone([r.errors[0]]);
      return;
    }
    setRaw("");
    setChecked(null);
    setDone([
      `${r.name}: ${plural(r.total, "new question")}${r.mocks ? `, ${plural(r.mocks, "mock test")}` : ""}.`,
      ...r.warnings,
    ]);
    if (r.total || r.mocks) onLoaded({ questions: r.total, mocks: r.mocks });
  };

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <Heading level={2} className="inline-flex items-center gap-2 text-lg text-on-sky!">
          <IconSparkle className="size-4 text-accent" />
          Your packs
        </Heading>

        {!packs || packs.length === 0 ? (
          <div className="rounded-[14px] bg-sheet-2 p-5 text-ink">
            <Text variant="muted">None loaded yet. Practice and mocks stay empty until you upload a pack.</Text>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-[14px] min-[860px]:grid-cols-2">
            {packs.map((p, i) => (
              <div
                key={p.id}
                className="rounded-[14px] bg-sheet-2 px-[18px] py-3.5 text-ink shadow-[0_4px_0_var(--line)]"
              >
                <PackCrate name={p.name} count={p.questions} colour={CRATE_COLOURS[i % CRATE_COLOURS.length]}>
                  <div className="w-full text-sm text-gray">
                    {`Loaded ${formatDate(todayIST(p.imported_at))}${p.mocks ? ` · ${plural(p.mocks, "mock test")}` : ""}`}
                  </div>

                  {renaming?.id === p.id ? (
                    <form
                      className="flex w-full flex-wrap items-center gap-2 pt-1"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const r = await rename.run({ id: p.id, name: renaming.name });
                        if (r && !r.ok) return toast(r.error, "error");
                        if (r) toast(`The pack is now called "${renaming.name.trim()}".`, "success");
                        setRenaming(null);
                      }}
                    >
                      <TextField
                        autoFocus
                        aria-label="Pack name"
                        maxLength={LIMITS.name}
                        className="min-w-[140px] flex-1"
                        value={renaming.name}
                        onChange={(e) => setRenaming({ id: p.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setRenaming(null);
                        }}
                      />
                      <Button size="sm" variant="primary" type="submit" disabled={!renaming.name.trim()}>
                        Save
                      </Button>
                      <Button size="sm" variant="soft" onClick={() => setRenaming(null)}>
                        Cancel
                      </Button>
                    </form>
                  ) : ask === p.id ? (
                    <div className="flex w-full flex-wrap items-center gap-2 pt-1">
                      <Text as="span" variant="small">
                        {`Remove with ${plural(p.questions, "question")}?`}
                      </Text>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={remove.pending}
                        onClick={async () => {
                          const r = await remove.run({ id: p.id });
                          setAsk(null);
                          if (r) {
                            toast(
                              `Removed "${p.name}": ${plural(r.questions, "question")}, ${plural(r.mocks, "mock")}.`,
                              "neutral",
                              await undoChange(),
                            );
                          }
                        }}
                      >
                        Yes, remove
                      </Button>
                      <Button size="sm" variant="soft" onClick={() => setAsk(null)}>
                        No
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button
                        size="sm"
                        variant="soft"
                        icon={<IconPencil />}
                        className="bg-sheet!"
                        onClick={() => setRenaming({ id: p.id, name: p.name })}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="soft"
                        icon={<IconUpload />}
                        className="bg-sheet!"
                        onClick={() => void exportPack(p)}
                      >
                        Export
                      </Button>
                      <Button
                        size="sm"
                        variant="soft"
                        icon={<IconTrash />}
                        className="bg-sheet!"
                        onClick={() => setAsk(p.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </PackCrate>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div>
          <Heading level={2} className="inline-flex items-center gap-2 text-lg text-on-sky!">
            <IconSparkle className="size-4 text-accent" />
            Add questions
          </Heading>
          <Text className="mt-1 text-on-sky-2!">What should the AI write?</Text>
        </div>

        <div
          role="radiogroup"
          aria-label="What should the AI write"
          className="grid grid-cols-1 gap-2.5 min-[560px]:grid-cols-2 min-[960px]:grid-cols-4"
        >
          {PROMPT_KINDS.map((item) => {
            const on = kind === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(item.value)}
                className={cx(
                  "flex min-h-[64px] cursor-pointer items-center gap-3 rounded-[13px] border-2 px-[13px] py-2.5 text-left leading-tight transition-colors duration-150 focus-visible:outline-none max-[900px]:gap-[9px] max-[900px]:p-2",
                  on
                    ? "border-[color-mix(in_srgb,var(--indigo)_60%,#fff)] bg-indigo text-[#fff8ea]"
                    : "border-line bg-sheet-2 text-ink hover:border-gray focus-visible:border-gray",
                )}
              >
                <span
                  className={cx(
                    "grid size-[42px] shrink-0 place-items-center rounded-[11px] max-[900px]:size-9",
                    on ? "bg-[#fff8ea] text-indigo" : "bg-line text-ink",
                  )}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span
                    className={cx(
                      "block truncate font-body text-base font-semibold leading-tight",
                      on ? "text-[#fff8ea]" : "text-ink",
                    )}
                  >
                    {item.title}
                  </span>
                  <span className={cx("block truncate text-sm leading-tight", on ? "text-[#fff8eadd]" : "text-gray")}>
                    {item.about}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="pt-1 text-on-sky"
          style={
            {
              "--ink": "var(--on-sky)",
              "--gray": "var(--on-sky-2)",
            } as CSSProperties
          }
        >
          <AiSteps
            giveTitle="Get a question file"
            giveText="Paste the prompt into any AI chat and answer its questions. You can also use a file you already have."
            prompt={() => questionsPrompt(kind)}
            file={{
              label: "See an example file",
              onDownload: () => downloadText("example-pack.json", JSON.stringify(EXAMPLE_PACK, null, 2)),
            }}
            pasteTitle="Upload or paste it"
            pasteText="Files are checked the moment they land. Nothing is saved until you press Load this pack."
            value={raw}
            onChange={setRaw}
            placeholder='{ "format": "orbit-questions", "name": "My pack", "questions": [ … ] }'
            result={
              <div className="grid gap-3 pt-1">
                {checked && !checked.parse.file && (
                  <ImportProblems kind="questions" fileName="Pasted JSON" errors={checked.parse.errors} />
                )}
                {checked?.parse.file && <PackPreview file={checked.parse.file} warnings={checked.parse.warnings} />}
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    loading={imp.pending}
                    disabled={!checked?.parse.file}
                    onClick={() => void loadPack()}
                  >
                    Load this pack
                  </Button>
                  {raw && (
                    <Button variant="soft" size="sm" onClick={() => setRaw("")}>
                      Clear
                    </Button>
                  )}
                </div>
                {done && (
                  <Callout tone="info" title="Loaded">
                    <ul className="m-0 grid gap-1 pl-5">
                      {done.map((line) => (
                        <li key={line}>
                          <Text as="span">{line}</Text>
                        </li>
                      ))}
                    </ul>
                  </Callout>
                )}
              </div>
            }
          />
        </div>
      </section>
    </div>
  );
}
