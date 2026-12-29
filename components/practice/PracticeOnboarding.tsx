"use client";
// What a Practice section shows until its kind of question is loaded: a SkyPage with a friendly drawn empty object
// (an empty shelf board, an unlit old computer, or an empty cord), one line saying what to do, "Pick from the Hub"
// and "Add your own" (which opens AiSteps with the whole-pack prompt, checks and import).
// Also exports `sha256` (used by HubPage, PackUpload and UploadPanel).

import { useEffect, useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { AiSteps, Button, Callout, Heading, ImportProblems, Link, Pill, Stat, Text, useToast } from "@/components/ui";
import type { Celebration } from "@/components/practice/ImportCelebration";
import { useMutation } from "@/lib/db/client";
import type { PracticeTab } from "@/lib/practice";
import { questionsPrompt } from "@/lib/prompts/questionsPrompt";
import { parseQuestionFile, questionSummary, type QuestionParse } from "@/lib/questionFile";

type Copy = {
  pageTitle: string;
  emptyTitle: string;
  line: string;
  has: (s: ReturnType<typeof questionSummary>) => number;
  hasNone: string;
};

const COPY: Record<PracticeTab, Copy> = {
  topics: {
    pageTitle: "Practice",
    emptyTitle: "The shelf is empty",
    line: "Pick a question pack from the Hub, or add your own.",
    has: (s) => s.practice,
    hasNone: "practice questions",
  },
  programming: {
    pageTitle: "Programming",
    emptyTitle: "No problems on the screen yet",
    line: "Pick a programming pack from the Hub, or add your own.",
    has: (s) => s.programming,
    hasNone: "programming questions",
  },
  mocks: {
    pageTitle: "Mock tests",
    emptyTitle: "Nothing on the line yet",
    line: "Pick a mock test from the Hub, or add your own.",
    has: (s) => s.mocks + s.mockQuestions,
    hasNone: "mock tests",
  },
};

const TAB_LINK: Record<PracticeTab, string> = {
  topics: "/practice",
  programming: "/practice/programming",
  mocks: "/practice/mocks",
};
const TAB_NAME: Record<PracticeTab, string> = { topics: "Topics", programming: "Programming", mocks: "Mocks" };

/** SHA-256 of a file's text, in hex (finds the same file dropped twice). */
export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Friendly drawn empty object for each Practice section. */
function EmptyDrawing({ kind }: { kind: PracticeTab }) {
  if (kind === "topics") {
    return (
      <svg viewBox="0 0 220 110" className="h-[110px] w-[220px] overflow-visible" aria-hidden="true">
        <rect x={24} y={76} width={172} height={14} rx={4} fill="var(--wood-light)" />
        <rect x={24} y={88} width={172} height={8} rx={3} fill="var(--wood-dark)" />
        <rect x={44} y={96} width={10} height={10} rx={2} fill="var(--wood-dark)" />
        <rect x={166} y={96} width={10} height={10} rx={2} fill="var(--wood-dark)" />
        <path d="M56 76V46h12v30z" fill="var(--wood)" opacity={0.45} />
        <path d="M72 76V52h10v24z" fill="var(--wood)" opacity={0.35} />
        <circle cx={158} cy={66} r={10} fill="var(--leaf)" opacity={0.5} />
        <path d="M158 76v-6" stroke="var(--wood-dark)" strokeWidth={3} strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "programming") {
    return (
      <svg viewBox="0 0 220 120" className="h-[120px] w-[220px] overflow-visible" aria-hidden="true">
        <rect x={54} y={18} width={112} height={74} rx={10} fill="var(--wall)" />
        <rect x={66} y={30} width={88} height={50} rx={6} fill="var(--wall-dark)" />
        <path d="M78 48h26M78 58h18" stroke="var(--cream)" strokeWidth={3} strokeLinecap="round" opacity={0.4} />
        <rect x={92} y={92} width={36} height={10} rx={2} fill="var(--wood-dark)" />
        <rect x={68} y={100} width={84} height={8} rx={4} fill="var(--wood)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 240 100" className="h-[100px] w-[240px] overflow-visible" aria-hidden="true">
      <path
        d="M10 34Q120 76 230 34"
        fill="none"
        stroke="var(--cream)"
        strokeWidth={3.5}
        strokeLinecap="round"
        opacity={0.75}
      />
      <rect x={74} y={40} width={10} height={24} rx={3} fill="var(--brick)" opacity={0.85} />
      <rect x={156} y={40} width={10} height={24} rx={3} fill="var(--brick)" opacity={0.85} />
    </svg>
  );
}

/** `kind` is the section that has nothing to show. `embedded` skips the SkyPage frame (used inside FirstVisit). */
export function PracticeOnboarding({
  kind,
  onLoaded,
  embedded = false,
}: {
  kind: PracticeTab;
  onLoaded?: (loaded: Celebration) => void;
  embedded?: boolean;
}) {
  const c = COPY[kind];
  const [showSteps, setShowSteps] = useState(embedded);
  const [text, setText] = useState("");
  const [check, setCheck] = useState<QuestionParse | null>(null);
  const [done, setDone] = useState<{
    added: number;
    mocks: number;
    tabs: PracticeTab[];
    warnings: string[];
    failed: string[];
  } | null>(null);
  const imp = useMutation("pack.import");
  const addCode = useMutation("dev.addSampleCode");
  const addMock = useMutation("dev.addSampleMock");
  const toast = useToast();
  const [samplePending, setSamplePending] = useState(false);

  useEffect(() => {
    if (!text.trim()) {
      setCheck(null);
      return;
    }
    setCheck(parseQuestionFile(text));
    setDone(null);
  }, [text]);

  const loadSamplePack = async (): Promise<Celebration | undefined> => {
    const { default: pack } = await import("@/samples/questions/sample-full-pack.json");
    const json = JSON.stringify(pack, null, 2);
    const r = await imp.run({ text: json, fileName: "sample-full-pack.json", fileHash: await sha256(json) });
    if (!r) return;
    if (!r.ok) {
      toast(r.errors[0], "error");
      return;
    }
    return { questions: r.total, mocks: r.mocks };
  };

  const sample: { label: string; go: () => Promise<Celebration | undefined> } = {
    topics: { label: "the full sample pack (32 practice, 7 programming, 2 mocks)", go: loadSamplePack },
    programming: {
      label: "one sample programming question",
      go: async () => ((await addCode.run()) ? { questions: 1, mocks: 0 } : undefined),
    },
    mocks: {
      label: "one sample mock",
      go: async () => ((await addMock.run()) ? { questions: 3, mocks: 1 } : undefined),
    },
  }[kind];

  const parsedFile = check?.file ?? null;
  const sum = parsedFile ? questionSummary(parsedFile) : null;
  const totalQuestions = sum ? sum.practice + sum.programming + sum.mockQuestions : 0;
  const fillsTab = sum ? c.has(sum) > 0 : false;

  const savePack = async () => {
    if (!parsedFile) return;
    const r = await imp.run({ text, fileName: "pasted-pack.json", fileHash: await sha256(text) });
    if (!r) return;
    if (!r.ok) {
      setDone({ added: 0, mocks: 0, tabs: [], warnings: [], failed: r.errors });
      return;
    }
    const tabs: PracticeTab[] = [];
    if (r.practice) tabs.push("topics");
    if (r.programming) tabs.push("programming");
    if (r.mocks || r.mockQuestions) tabs.push("mocks");
    setText("");
    setDone({ added: r.total, mocks: r.mocks, tabs, warnings: r.warnings, failed: [] });
    if (r.total || r.mocks) onLoaded?.({ questions: r.total, mocks: r.mocks });
  };

  const stats: [number, string][] = sum
    ? (
        [
          [sum.practice, "practice questions"],
          [sum.programming, "programming questions"],
          [sum.mockQuestions, "mock questions"],
          [sum.mocks, "mock tests"],
          [sum.topics, "topics"],
        ] as [number, string][]
      ).filter(([n]) => n > 0)
    : [];

  const stepsContent = (
    <div className="grid gap-5 rounded-[20px] bg-sheet p-6 shadow-[0_6px_0_var(--wood-dark)]">
      <AiSteps
        giveTitle="Ask an AI to write them"
        giveText="Paste this into any AI chat. It asks what you are studying, then writes your whole pack (practice questions, programming questions and mock tests) in one file."
        prompt={() => questionsPrompt("pack")}
        pasteTitle="Paste its reply back"
        pasteText="It is checked the moment it lands. Nothing is saved until you press Load these questions."
        value={text}
        onChange={setText}
        result={
          <div className="mt-2 grid gap-4">
            {check && !parsedFile && <ImportProblems kind="questions" errors={check.errors} />}

            {parsedFile && sum && (
              <div className="grid gap-4 rounded-[18px] bg-sheet-2 p-4">
                <div>
                  <Heading level={3}>{`Ready to load: ${parsedFile.name}`}</Heading>
                  <Text variant="muted">
                    {`${totalQuestions} question${totalQuestions === 1 ? "" : "s"}${sum.mocks ? ` · ${sum.mocks} mock test${sum.mocks === 1 ? "" : "s"}` : ""} · ${sum.subjects} subject${sum.subjects === 1 ? "" : "s"}`}
                  </Text>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-4">
                  {stats.map(([n, label]) => (
                    <Stat key={label} value={n} label={label} />
                  ))}
                </div>
                {!fillsTab && (
                  <Callout tone="warn" title={`There are no ${c.hasNone} in here`}>
                    It will still be loaded, and shows up in the tab it belongs to. This tab stays empty until you load{" "}
                    {c.hasNone}.
                  </Callout>
                )}
                {check && check.warnings.length > 0 && (
                  <Callout tone="info" title="Good to know">
                    <ul className="m-0 grid gap-1 pl-5">
                      {check.warnings.map((w) => (
                        <li key={w}>
                          <Text as="span">{w}</Text>
                        </li>
                      ))}
                    </ul>
                  </Callout>
                )}
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="primary" size="lg" loading={imp.pending} onClick={savePack}>
                    Load these questions
                  </Button>
                  <Button variant="ghost" onClick={() => setText("")}>
                    Clear
                  </Button>
                </div>
              </div>
            )}

            {done && (
              <Callout
                tone={done.failed.length && !done.added && !done.mocks ? "warn" : "success"}
                title={
                  done.added || done.mocks
                    ? `Loaded ${done.added} question${done.added === 1 ? "" : "s"}${done.mocks ? ` and ${done.mocks} mock test${done.mocks === 1 ? "" : "s"}` : ""}`
                    : "Nothing new was loaded"
                }
              >
                <ul className="m-0 grid gap-1 pl-5">
                  {done.tabs.length > 0 && (
                    <li>
                      <Text as="span">Open: </Text>
                      {done.tabs.map((t, i) => (
                        <span key={t}>
                          {i > 0 && ", "}
                          <Link href={TAB_LINK[t]}>{TAB_NAME[t]}</Link>
                        </span>
                      ))}
                    </li>
                  )}
                  {[...done.failed, ...done.warnings].map((m) => (
                    <li key={m}>
                      <Text as="span">{m}</Text>
                    </li>
                  ))}
                </ul>
              </Callout>
            )}
          </div>
        }
      />

      {process.env.NODE_ENV === "development" && (
        <div className="flex flex-wrap items-center gap-2.5 min-[900px]:pl-[60px]">
          <Pill tone="amber">DEV</Pill>
          <Button
            size="sm"
            variant="ghost"
            loading={samplePending}
            onClick={async () => {
              setSamplePending(true);
              try {
                const loaded = await sample.go();
                if (loaded) onLoaded?.(loaded);
              } finally {
                setSamplePending(false);
              }
            }}
          >
            {`Skip all this: add ${sample.label}`}
          </Button>
        </div>
      )}
    </div>
  );

  if (embedded) return stepsContent;

  return (
    <SkyPage title={c.pageTitle} section="practice">
      <div className="mx-auto grid max-w-[820px] gap-8 pt-6">
        <div className="grid justify-items-center gap-3 text-center">
          <EmptyDrawing kind={kind} />
          <Heading level={2} className="text-on-sky!">
            {c.emptyTitle}
          </Heading>
          <Text className="text-on-sky-2!">{c.line}</Text>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Button variant="primary" size="lg" href="/hub">
              Pick from the Hub
            </Button>
            <Button variant="soft" size="lg" onClick={() => setShowSteps((open) => !open)}>
              {showSteps ? "Hide steps" : "Add your own"}
            </Button>
          </div>
        </div>

        {showSteps && stepsContent}
      </div>
    </SkyPage>
  );
}
