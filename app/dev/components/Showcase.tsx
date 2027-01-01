"use client";
// Every shared component, live, in one page. Flip the theme in the top bar to check light and dark.
// Sample content is generic on purpose: Orbit is not tied to any one exam.
//
// EVERY component below shows LaTeX at least once, so a component that fails to render maths
// stands out immediately (you would see raw $…$ text).
// Writing maths in JSX: inside an attribute string (label="$\frac{1}{2}$") backslashes and braces
// are literal. As JSX children, put it in a JS string: {"$\\frac{1}{2}$"}. A bare {1} in JSX
// text is a JavaScript expression and the braces disappear.

import { UpgradeDialog } from "@/components/app/UpgradeDialog";
import type { UpgradeState } from "@/lib/db/protocol";
import { OrbitLogo } from "@/components/brand/OrbitLogo";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { QuestionRow } from "@/types/tables";
import { RooftopDemo } from "@/app/dev/components/RooftopDemo";
import { BooksDemo } from "@/app/dev/components/BooksDemo";
import { TodayDemo } from "@/app/dev/components/TodayDemo";
import { CalculatorDemo } from "@/app/dev/components/CalculatorDemo";
import { MomentsDemo } from "@/app/dev/components/MomentsDemo";
import { PagePiecesDemo } from "@/app/dev/components/PagePiecesDemo";
import { PapersDemo } from "@/app/dev/components/PapersDemo";
import { PlacesDemo } from "@/app/dev/components/PlacesDemo";
import { QuestionHouseDemo } from "@/app/dev/components/QuestionHouseDemo";
import { StepsDemo } from "@/app/dev/components/StepsDemo";
import { WallDemo } from "@/app/dev/components/WallDemo";
import {
  Button,
  Callout,
  Card,
  Checkbox,
  CodeEditor,
  DateFilter,
  DatePicker,
  ConfirmDialog,
  YesNoDialog,
  Dialog,
  Dropdown,
  EmptyState,
  Heading,
  IconButton,
  Kbd,
  Loading,
  VideoClip,
  Pill,
  ProgressBar,
  Radio,
  Rich,
  RichEditor,
  Segmented,
  Spinner,
  Stat,
  Slider,
  SoundTile,
  Switch,
  Table,
  Tabs,
  TextArea,
  TextField,
  ThemeToggle,
  RailDock,
  useToast,
  Tooltip,
  HotkeyTip,
  HelpTip,
  HelpDialog,
  CopyButton,
  Divider,
  Text,
  Code,
  Link,
  Disclosure,
  FileInput,
  ImportProblems,
  type Column,
  NavRail,
  StatTile,
  ScrollRow,
  SearchField,
  FilterMenu,
  StatusDot,
  type FilterGroup,
} from "@/components/ui";
import { DockHub, DockPlan, DockPractice, DockProgress, DockToday } from "@/components/dockIcons";
import {
  IconPlus,
  IconSearch,
  IconTrash,
  IconUpload,
  IconArrowRight,
  IconSparkle,
  IconCalendar,
  IconCheck,
  IconCode,
  IconSigma,
} from "@/components/icons";
import { ImageProvider } from "@/components/utils";
import { LaunchWarp } from "@/components/background/LaunchWarp";
import { addDays, todayIST, type DateRange } from "@/lib/dates";
import type { CodeLang } from "@/lib/codeIndent";
import { hashImage, imageRef } from "@/lib/images";
import {
  AnyQuestion,
  CodeQuestion,
  ExamQuestion,
  SkippedQuestion,
  McqQuestion,
  MsqQuestion,
  NatQuestion,
  StrQuestion,
} from "@/components/question";
import type { ExamResponse } from "@/lib/exam";

// ---------------------------------------------------------------------------
// sample data

const base = (over: Partial<QuestionRow> & Pick<QuestionRow, "id" | "type" | "stem">): QuestionRow => ({
  topic_id: "tp_demo",
  pack_id: null,
  pool: "practice",
  marks: 1,
  negative_marks: 0,
  difficulty: "medium",
  explanation: null,
  content_hash: "demo",
  legacy_id: null,
  created_at: 0,
  updated_at: 0,
  retired_at: null,
  suspended_at: null,
  suspend_reason: null,
  suspend_of: null,
  suspended_links: null,
  bookmarked_at: null,
  bookmark_note: null,
  ...over,
});

const Q_MCQ = base({
  id: "q_mcq",
  type: "mcq",
  marks: 1,
  negative_marks: 0.33,
  difficulty: "easy",
  stem: "What is the determinant of the $3 \\times 3$ identity matrix $I_3$?",
  explanation: "The determinant of a diagonal matrix is the product of its diagonal: $1 \\cdot 1 \\cdot 1 = 1$.",
});
const Q_MSQ = base({
  id: "q_msq",
  type: "msq",
  marks: 2,
  negative_marks: 0,
  difficulty: "medium",
  stem: "Which of these functions are continuous at $x = 0$?",
  explanation:
    "$|x|$ and $x^2$ are continuous everywhere. $\\frac{1}{x}$ is undefined at $0$, and $\\lfloor x \\rfloor$ jumps there.",
});
const Q_NAT = base({
  id: "q_nat",
  type: "nat",
  marks: 2,
  negative_marks: 0,
  difficulty: "hard",
  stem: "Evaluate the integral, correct to two decimal places:\n$$\\int_0^1 e^{x}\\,dx$$",
  explanation: "$\\int_0^1 e^x\\,dx = e - 1 \\approx 1.718$.",
});
const Q_STR = base({
  id: "q_str",
  type: "str",
  marks: 1,
  negative_marks: 0,
  difficulty: "easy",
  stem: "List every prime $p$ with $p < 10$, separated by commas (any order).",
  explanation: "The primes below $10$ are $2, 3, 5, 7$. ($1$ is not prime.)",
});
const Q_CODE = base({
  id: "q_code",
  type: "code",
  marks: 2,
  negative_marks: 0,
  difficulty: "medium",
  stem: "Write a function `is_palindrome(s)` that returns `True` when the string reads the same forwards and backwards, ignoring case, in $O(n)$ time.",
  explanation: null,
});

type TopicRow = { topic: string; answered: number; accuracy: number; time: number };
const TOPICS: TopicRow[] = [
  { topic: "Probability $P(\\cdot)$", answered: 42, accuracy: 0.48, time: 31 },
  { topic: "Linear algebra $\\mathbb{R}^n$", answered: 65, accuracy: 0.81, time: 18 },
  { topic: "Calculus $\\int$", answered: 30, accuracy: 0.67, time: 24 },
  { topic: "Algorithms $O(n)$", answered: 51, accuracy: 0.73, time: 40 },
];

const SWATCHES = [
  "--pad",
  "--sheet",
  "--sheet-2",
  "--ink",
  "--gray",
  "--line",
  "--accent",
  "--accent-soft",
  "--hi",
  "--hi-soft",
  "--green",
  "--green-soft",
  "--red",
  "--red-soft",
  "--blue",
  "--blue-soft",
  "--amber",
  "--amber-soft",
  "--hero",
];

// ---------------------------------------------------------------------------
// page

const SECTIONS: [string, string][] = [
  ["colours", "Colours"],
  ["type", "Typography"],
  ["buttons", "Buttons"],
  ["fields", "Text fields"],
  ["pickers", "Date & dropdown"],
  ["editor", "Text editor"],
  ["tips", "Tooltips"],
  ["choices", "Checkboxes & radios"],
  ["nav", "Bottom menu"],
  ["launch", "Launch"],
  ["switches", "Switch & segmented"],
  ["pills", "Pills"],
  ["tabs", "Tabs"],
  ["search", "Search, filter & rows"],
  ["cards", "Cards & stats"],
  ["progress", "Progress"],
  ["tiles", "Stat tiles"],
  ["callouts", "Callouts"],
  ["video", "Video clip"],
  ["table", "Table"],
  ["dialog", "Dialog"],
  ["toast", "Toast"],
  ["dividers", "Dividers"],
  ["empty", "Empty state"],
  ["rich", "Markdown & maths"],
  ["questions", "Questions"],
  ["rooftop", "Rooftop scene"],
  ["books", "Bookshelf & open book"],
  ["today", "Today's moons & lamps"],
  ["house", "Question house & timers"],
  ["calculator", "Calculator"],
  ["papers", "Mocks, covers & hills"],
  ["wall", "Days, clock & wall things"],
  ["pieces", "Page pieces & pictures"],
  ["steps", "AI steps & file problems"],
  ["moments", "Whole-screen moments"],
];

/** In-memory picture store for this page only (the real app will keep pictures in the database). */
function useMemoryImages() {
  const store = useRef(new Map<string, string>());
  const resolve = useCallback((hash: string) => store.current.get(hash), []);
  const add = useCallback(async (file: File) => {
    const hash = await hashImage(await file.arrayBuffer());
    if (!store.current.has(hash)) store.current.set(hash, URL.createObjectURL(file));
    return imageRef(hash);
  }, []);
  return { resolve, add };
}

export function Showcase() {
  const images = useMemoryImages();
  return (
    <ImageProvider resolve={images.resolve} add={images.add}>
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-8 max-[860px]:grid-cols-1">
        <nav
          className="sticky top-[76px] grid gap-0.5 text-sm max-[860px]:static max-[860px]:flex max-[860px]:flex-wrap max-[860px]:gap-1"
          aria-label="Sections"
        >
          {SECTIONS.map(([id, label]) => (
            <Link key={id} href={`#${id}`} variant="nav" className="flex! px-2.5! py-[5px]! font-semibold!">
              {label}
            </Link>
          ))}
        </nav>
        <div className="grid min-w-0 gap-10">
          <Heading level={1}>Components</Heading>
          <Callout tone="info" title="Every component here shows maths at least once">
            {
              "If you ever see raw text like $\\frac{a}{b}$ instead of a rendered formula, that component is not rendering markdown + LaTeX."
            }
          </Callout>
          <Callout tone="special" title="Special style $\star$">
            {
              "Most components also come in a **special** version: the accent colour, for things worth celebrating. Use it sparingly, $\\le 2$ per screen."
            }
          </Callout>
          <Colours />
          <Typography />
          <Buttons />
          <Fields />
          <Pickers />
          <EditorDemo onAddImage={images.add} />
          <Tips />
          <Choices />
          <NavDemo />
          <LaunchDemo />
          <Switches />
          <Pills />
          <TabsDemo />
          <SearchDemo />
          <Cards />
          <ProgressDemo />
          <TilesDemo />
          <Callouts />
          <VideoDemo />
          <TableDemo />
          <DialogDemo />
          <ToastDemo />
          <DividerDemo />
          <EmptyDemo />
          <RichDemo />
          <Questions />
          <RooftopDemo />
          <BooksDemo />
          <TodayDemo />
          <Section
            id="house"
            title="Question house & timers"
            path="components/question/QuestionHouse.tsx · components/practice/QuestionTimer.tsx"
            note="One window per question, 20 at a time. Looking through the groups never moves the open question."
          >
            <QuestionHouseDemo />
          </Section>
          <div id="calculator" className="min-w-0 scroll-mt-20">
            <CalculatorDemo />
          </div>
          <div id="papers" className="min-w-0 scroll-mt-20">
            <PapersDemo />
            <PlacesDemo />
          </div>
          <div id="wall" className="min-w-0 scroll-mt-20">
            <WallDemo />
          </div>
          <div id="pieces" className="min-w-0 scroll-mt-20">
            <PagePiecesDemo />
          </div>
          <div id="steps" className="min-w-0 scroll-mt-20">
            <StepsDemo />
          </div>
          <div id="moments" className="min-w-0 scroll-mt-20">
            <MomentsDemo />
          </div>
        </div>
      </div>
    </ImageProvider>
  );
}

function Section({
  id,
  title,
  path,
  note,
  children,
}: {
  id: string;
  title: string;
  path: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="grid min-w-0 scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-3.5">
      <header className="grid gap-1 border-b-2 border-ink pb-2">
        <Heading level={2}>{title}</Heading>
        <Code>{path}</Code>
        {note && (
          <Text variant="muted" className="text-sm">
            {note}
          </Text>
        )}
      </header>
      {children}
    </section>
  );
}

const Demo = ({ children, caption }: { children: ReactNode; caption?: string }) => (
  <div className="grid gap-4 rounded-lg border border-line bg-sheet p-5">
    {caption && (
      <Text variant="caption" as="span">
        {caption}
      </Text>
    )}
    {children}
  </div>
);

// ---------------------------------------------------------------------------

function Colours() {
  return (
    <Section
      id="colours"
      title="Colours"
      path="styles/site.css"
      note="Theme variables. Always use these; never hard-code a colour. Count: $19$ swatches."
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2.5">
        {SWATCHES.map((v) => (
          <div key={v} className="overflow-hidden rounded-md border border-line bg-sheet text-sm">
            <div className="h-11 border-b border-line" style={{ background: `var(${v})` }} />
            <span className="block px-2 py-1.5 font-mono">{v}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Typography() {
  return (
    <Section
      id="type"
      title="Typography"
      path="styles/site.css · components/ui/Heading.tsx"
      note="Laila for headings and numbers, Hind for reading, Kalam for handwriting. Five sizes: 14, 16, 20, 28, 40."
    >
      <Demo caption="Heading component, levels $1$–$3$">
        <Heading level={1}>{"Heading one: $e^{i\\pi} + 1 = 0$"}</Heading>
        <Heading level={2}>{"Heading two: $\\sum_{k=1}^{n} k$"}</Heading>
        <Heading level={3}>{"Heading three: $\\sqrt{2}$"}</Heading>
      </Demo>
      <Demo caption="Text component · components/ui/Text.tsx: one style per job">
        <Text>
          {
            "**body**: set for long reading sessions, e.g. $\\sin^2\\theta + \\cos^2\\theta = 1$. Inline `code` looks like this."
          }
        </Text>
        <Text variant="muted">{"**muted**: quieter supporting text, e.g. $n = 42$ questions."}</Text>
        <Text variant="small">{"**small**: fine print, e.g. updated $3$ min ago."}</Text>
        <Text variant="hint">{"**hint**: help under a field, e.g. $x \\in \\mathbb{R}$."}</Text>
        <Text variant="caption">{"caption: a label above a group, $\\S 1$"}</Text>
        <Text variant="error">{"**error**: what went wrong, e.g. $h > 24$ is not a valid number of hours."}</Text>
        <Text block>
          {
            "**block**: full markdown in one go.\n\n- a list with $\\alpha$\n- and $\\beta$\n\n| id | name | score |\n|---|---|---:|\n| 1 | **Ada** | $9.5$ |\n| 2 | Alan | $8$ |"
          }
        </Text>
      </Demo>
      <Demo caption="Inline code and links · Text.tsx, Link.tsx">
        <Text>
          Inline code shows exactly what was typed, no maths: <Code>{"$x^2$ stays $x^2$"}</Code> (with{" "}
          <Code>{"nowrap"}</Code> it stays on one line, for ids in tables: <Code nowrap>{"q_8521ad374292"}</Code>)
        </Text>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="https://katex.org">{"inline link (external, new tab) $\\nearrow$"}</Link>
          <Link href="/dev" variant="subtle">
            {"subtle link $\\to$ /dev"}
          </Link>
          <Link href="#type" variant="nav" active>
            {"nav link (active) $\\bullet$"}
          </Link>
          <Link href="#buttons" variant="nav">
            {"nav link $\\circ$"}
          </Link>
        </div>
      </Demo>
      <Demo caption="Special headings">
        <Heading level={1} special>
          {"You finished the plan! $100\\%$"}
        </Heading>
        <Heading level={2} special>
          {"New personal best: $\\frac{46}{50}$"}
        </Heading>
        <Heading level={3} special>
          {"Streak: $30$ days"}
        </Heading>
      </Demo>
    </Section>
  );
}

/** Loading: what a page or panel shows while its data loads. Replay remounts it, so the 250 ms wait before it
 *  fades in can be seen. */
function LoadingDemo() {
  const [run, setRun] = useState(0);
  const [screen, setScreen] = useState(false);
  return (
    <Demo caption="Loading · components/ui/Loading.tsx: a page changes at once and shows this until its data arrives; invisible for $250$ ms so a quick load never flashes it. A glass of chai that fills and empties (still under reduced motion). size page (default) shows it in the middle of the screen">
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setRun((n) => n + 1)}>
            {"Replay $\\circlearrowright$"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={screen}
            onClick={() => {
              setScreen(true);
              setTimeout(() => setScreen(false), 4000);
            }}
          >
            {"Show size page for $4$ s"}
          </Button>
        </div>
        {screen && <Loading label="Loading your planner $\ldots$" className="hidden" />}
        <div key={run} className="grid gap-3 min-[900px]:grid-cols-[2fr_1fr]">
          <Card title="size panel: the same, in place">
            <Loading size="panel" label="Loading your planner $\ldots$" className="min-h-[220px]" />
          </Card>
          <Card title="size inline: inside a card">
            <Loading size="inline" label="Loading questions $\ldots$" />
          </Card>
        </div>
      </div>
    </Demo>
  );
}

function Buttons() {
  const [loading, setLoading] = useState(false);
  return (
    <Section
      id="buttons"
      title="Buttons"
      path="components/ui/Button.tsx"
      note="One primary button per screen. Danger is only for destructive actions."
    >
      <Demo caption='shape="box": a rectangle with softly rounded corners (Settings)'>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="subtle" shape="box">
            Export
          </Button>
          <Button variant="primary" shape="box">
            Save changes
          </Button>
          <Button variant="danger" shape="box">
            Yes, delete everything
          </Button>
        </div>
      </Demo>
      <Demo caption="Variants">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">{"Primary $\\alpha$"}</Button>
          <Button variant="soft">{"Soft $\\gamma$"}</Button>
          <Button variant="primary" href="/dev">
            {"Link, button look $\\to$"}
          </Button>
          <Button variant="ghost">{"Ghost $\\delta$"}</Button>
          <Button variant="danger" icon={<IconTrash />}>
            {"Delete $\\varnothing$"}
          </Button>
          <Button variant="special" icon={<IconSparkle />}>
            {"Special $\\star$"}
          </Button>
        </div>
      </Demo>
      <Demo caption="Sizes, icons, states">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" size="sm">
            {"Small $x$"}
          </Button>
          <Button variant="primary" size="md">
            {"Medium $x^2$"}
          </Button>
          <Button variant="primary" size="lg">
            {"Large $x^3$"}
          </Button>
          <Button variant="soft" icon={<IconUpload />}>
            {"Import pack $\\uparrow$"}
          </Button>
          <Button variant="secondary" iconAfter={<IconArrowRight />}>
            {"Next $n+1$"}
          </Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            {loading ? "Saving $\\ldots$" : "Click to load $\\circlearrowright$"}
          </Button>
          <Button variant="primary" disabled>
            {"Disabled $\\times$"}
          </Button>
        </div>
      </Demo>
      <Demo caption="Icon buttons and spinners (no visible text: $\varnothing$)">
        <div className="flex flex-wrap items-center gap-3">
          <IconButton label="Add">
            <IconPlus />
          </IconButton>
          <IconButton label="Search">
            <IconSearch />
          </IconButton>
          <IconButton label="Delete" disabled>
            <IconTrash />
          </IconButton>
          <IconButton label="Add (small)" size="sm">
            <IconPlus />
          </IconButton>
          <IconButton label="Search (ghost)" variant="ghost">
            <IconSearch />
          </IconButton>
          <IconButton label="Add (small ghost, used in toolbars)" size="sm" variant="ghost">
            <IconPlus />
          </IconButton>
          <Spinner label="Loading" />
          <Spinner label="Loading" special />
          <Button variant="special" loading>
            {"Building your plan $\\ldots$"}
          </Button>
        </div>
      </Demo>
      <LoadingDemo />
      <Demo caption="Copy buttons · components/ui/CopyButton.tsx: the icon turns into ✓ once copied; tone contrast inverts the colours">
        <div className="flex flex-wrap items-center gap-3">
          <Code>{"E = mc^2"}</Code>
          <CopyButton text="E = mc^2" />
          <CopyButton text="$\int_0^1 x\,dx = \tfrac{1}{2}$" label="Copy $\LaTeX$" copiedLabel="Copied $\checkmark$" />
          <CopyButton text={() => "A long AI prompt, built only when clicked."} label="Copy prompt" variant="primary" />
          <CopyButton text="small" label="Copy" size="sm" variant="ghost" />
          <CopyButton text="icon, contrast" tone="contrast" hint="Copy (contrast)" />
          <CopyButton text="Inverted for contrast" label="Copy · contrast" tone="contrast" />
        </div>
      </Demo>
      <Demo caption="Import problems · components/ui/ImportProblems.tsx: what a refused plan / question / progress file shows; the button copies how to fix it">
        <div className="grid gap-3">
          <ImportProblems
            kind="plan"
            errors={[
              'days[0].date "2026-02-30" is not a real date (use YYYY-MM-DD).',
              'days[2].kind "party" must be one of: study, light, mock, crunch, buffer, exam, taper.',
            ]}
          />
          <ImportProblems kind="backup" fileName="progress.json" errors={["This isn't a backup file."]} />
        </div>
      </Demo>
    </Section>
  );
}

function Fields() {
  const [name, setName] = useState("");
  const [diff, setDiff] = useState<string | null>("medium");
  const [files, setFiles] = useState<File[]>([]);
  const [pic, setPic] = useState<File[]>([]);
  const [boxPick, setBoxPick] = useState<string | null>("prob");
  return (
    <Section id="fields" title="Text fields" path="components/ui/Field.tsx · FileInput.tsx">
      <Demo>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <TextField
            label="Profile name $\mathcal{P}$"
            placeholder="e.g. Asha"
            value={name}
            onChange={(e) => setName(e.target.value)}
            hint="Shown at the top of the planner, e.g. $\text{Hi, Asha}$."
          />
          <TextField
            label="Search $\mathcal{Q}$"
            placeholder="Search questions…"
            help="Matches question text, e.g. $\int$ or **eigen**."
          />
          <TextField
            label="Hours per day $h$"
            inputMode="decimal"
            defaultValue="abc"
            error="That is not a number. Type something like $4$ or $5.5$."
          />
          <TextField label="Disabled $\bot$" value="Can't edit this" disabled readOnly />
          <Dropdown
            label="Difficulty $d$"
            value={diff}
            onChange={setDiff}
            hint="Lists always use **Dropdown**: the browser's own list can't be styled or show maths."
            options={[
              { value: "easy", label: "Easy $\\checkmark$" },
              { value: "medium", label: "Medium $\\sim$" },
              { value: "hard", label: "Hard $\\times$" },
            ]}
          />
        </div>
        <TextArea
          label="Note for this day $\Delta$"
          placeholder="Anything to remember…"
          hint="Maths like $x^2$ is allowed."
        />
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="shape box (Settings) $\square$" shape="box" placeholder="Optional" />
          <Dropdown
            label="Dropdown shape box"
            shape="box"
            value={boxPick}
            onChange={setBoxPick}
            options={[
              { value: "prob", label: "3 AM (default)" },
              { value: "la", label: "Never", description: "Only past days lock" },
            ]}
          />
          <Button variant="subtle" shape="box">
            Same height
          </Button>
        </div>
        <TextArea
          label="TextArea shape box $\square$"
          shape="box"
          rows={3}
          placeholder="Smaller type, placeholder too"
        />
        <CodeDemo />
        <FileInput
          label="Question packs $\mathcal{P}$ (several files)"
          accept="application/json,.json"
          multiple
          files={files}
          onChange={setFiles}
          title="Drop your question packs here"
          description="JSON files · several are merged into one pack $\cup$"
          help="A pack file exported from Orbit or made with an AI chat."
          hint="Drag files onto the box (watch it light up) or press **Browse**."
        />
        <FileInput
          label="Profile picture (one file) $\pi$"
          accept="image/*"
          files={pic}
          onChange={setPic}
          title="Drop a picture here"
          description="PNG, JPG or WebP · shows a preview once chosen"
        />
      </Demo>
    </Section>
  );
}

/** One sample program per language, so switching the language shows its highlighting at once. */
const SAMPLES: Record<CodeLang, string> = {
  python:
    'def binary_search(xs, target):\n    """Return the index of target in sorted xs, or -1."""\n    lo, hi = 0, len(xs) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if xs[mid] == target:\n            return mid\n        elif xs[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1  # not found\n',
  c: '#include <stdio.h>\n\nint gcd(int a, int b) {\n    while (b != 0) {\n        int t = b;\n        b = a % b;\n        a = t;\n    }\n    return a;\n}\n\nint main(void) {\n    printf("%d\\n", gcd(48, 18)); // 6\n    return 0;\n}\n',
  cpp: "#include <vector>\n#include <algorithm>\n\nint maxSubarray(const std::vector<int>& a) {\n    int best = a[0], cur = 0;\n    for (int x : a) {\n        cur = std::max(x, cur + x);\n        best = std::max(best, cur);\n    }\n    return best; // Kadane, O(n)\n}\n",
  java: "public class Fib {\n    static long fib(int n) {\n        long a = 0, b = 1;\n        for (int i = 0; i < n; i++) {\n            long t = a + b;\n            a = b;\n            b = t;\n        }\n        return a;\n    }\n}\n",
  javascript:
    'function debounce(fn, ms) {\n  let timer = null;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), ms);\n  };\n}\n\nconst save = debounce(() => console.log("saved"), 500);\n',
  sql: "SELECT t.name,\n  COUNT(*) AS answered,\n  AVG(a.correct) AS accuracy\nFROM answers a\nJOIN topics t ON t.id = a.topic_id\nWHERE a.answered_at >= '2026-11-01'\nGROUP BY t.name\nORDER BY accuracy DESC;\n",
  text: "Plain text: no highlighting.\n  Indentation still works,\n    and so do the guides.\n",
};

function CodeDemo() {
  const [lang, setLang] = useState<CodeLang>("python");
  const [code, setCode] = useState<Record<CodeLang, string>>(SAMPLES);
  return (
    <CodeEditor
      label="Code editor $\lambda$"
      language={lang}
      onLanguageChange={setLang}
      value={code[lang]}
      onChange={(v) => setCode((c) => ({ ...c, [lang]: v }))}
      rows={12}
      help="Pick the language above the editor. Highlighting and indent size follow it."
      hint="Enter keeps the indent (one more after **:** or **{**), Tab / Shift+Tab indent and outdent, Backspace removes a whole level. Ctrl+Z undoes any of these."
    />
  );
}

function Pickers() {
  const today = todayIST();
  const [exam, setExam] = useState<string | null>(addDays(today, 90));
  const [start, setStart] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>("la");
  const [type, setType] = useState<string | null>(null);
  const [range, setRange] = useState<DateRange | null>(null);
  return (
    <Section
      id="pickers"
      title="Date picker & dropdown"
      path="components/ui/DatePicker.tsx · Dropdown.tsx"
      note="Custom replacements for the browser's date and select fields. Both work with the keyboard and close on Esc or a click outside."
    >
      <Demo>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <DatePicker
            label="Exam date $t_0$"
            value={exam}
            onChange={setExam}
            min={today}
            help="Countdown $= t_0 - \text{today}$. The plan ends on this day."
            hint="Only dates $\ge$ today. Arrow keys move, PageUp/PageDown change month."
          />
          <DatePicker
            label="Plan start (optional) $t_s$"
            value={start}
            onChange={setStart}
            clearable
            placeholder="Not set: $\varnothing$"
          />
          <DateFilter
            label="Date filter (typed or picked)"
            value={range}
            onChange={setRange}
            hint={
              range
                ? `${range.unit}: ${range.from} to ${range.to}`
                : "Type 23 Nov, today, saturday, this week, November or next month; pick from the list. The calendar is the fallback."
            }
          />
          <Dropdown
            label="Topic $\tau$"
            value={topic}
            onChange={setTopic}
            searchable
            options={[
              { value: "prob", label: "Probability $P(A)$", description: "$42$ questions" },
              { value: "la", label: "Linear algebra $A\\mathbf{x} = \\mathbf{b}$", description: "$65$ questions" },
              { value: "calc", label: "Calculus $\\frac{dy}{dx}$", description: "$30$ questions" },
              { value: "algo", label: "Algorithms $O(n \\log n)$", description: "$51$ questions" },
              { value: "db", label: "Databases $\\bowtie$", description: "No questions yet: $0$", disabled: true },
              { value: "ml", label: "Machine learning $\\nabla L$", description: "$48$ questions" },
              { value: "stats", label: "Statistics $\\bar{x}$", description: "$37$ questions" },
            ]}
            hint="Searchable: start typing to filter ($n \to$ fewer)."
          />
          <Dropdown
            label="Question type $\kappa$"
            value={type}
            onChange={setType}
            placeholder="Any type: $\forall$"
            options={[
              { value: "mcq", label: "Single choice $\\{a\\}$", icon: <IconCheck /> },
              { value: "nat", label: "Numerical $\\mathbb{R}$", icon: <IconSigma /> },
              { value: "code", label: "Code $\\lambda$", icon: <IconCode /> },
              { value: "date", label: "Dated $t$", icon: <IconCalendar /> },
            ]}
            hint="Type a letter to jump to it."
          />
        </div>
      </Demo>
    </Section>
  );
}

function EditorDemo({ onAddImage }: { onAddImage: (f: File) => Promise<string> }) {
  const [text, setText] = useState(
    "## Bayes' theorem\nFor events $A$ and $B$ with $P(B) > 0$:\n$$P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}$$\n" +
      "- **Prior**: $P(A)$\n- *Likelihood*: $P(B \\mid A)$\n- ++Posterior++: what we want\n\n> Tip: draw a tree diagram first.\n\n" +
      "Read more on [Wikipedia](https://en.wikipedia.org/wiki/Bayes%27_theorem).",
  );
  return (
    <Section
      id="editor"
      title="Text editor"
      path="components/ui/RichEditor.tsx · lib/markdown.ts · lib/editing.ts"
      note="Markdown + LaTeX. Bold, italic, underline, strikethrough, headings, lists, quotes, links, pictures (upload, paste or web address), maths with live preview, code. Ctrl+Z undoes any toolbar action."
    >
      <RichEditor
        label="Notes for this topic $\mathcal{N}$"
        value={text}
        onChange={setText}
        onAddImage={onAddImage}
        help="Write $\LaTeX$ between dollar signs."
        hint="Markdown and $\LaTeX$ are supported."
        placeholder="Write notes… use the toolbar or markdown."
      />
    </Section>
  );
}

function Tips() {
  const [match, setMatch] = useState<string | null>("set");
  return (
    <Section
      id="tips"
      title="Tooltips"
      path="components/ui/Tooltip.tsx · Disclosure.tsx"
      note="HelpTip: a ? beside any text, shown on hover, keyboard focus or tap (Esc or a tap elsewhere closes it). HelpDialog: the big version, opens a dialog. Tooltip: wraps any button or link. All support markdown and maths."
    >
      <Demo caption="? beside text">
        <Heading level={2}>
          {"Topic strength"}
          <HelpTip>{"Accuracy weighted by **recency** and **difficulty**: $s = \\frac{W_r + K p}{W + K}$."}</HelpTip>
        </Heading>
        <Text>
          {"Negative marking"}
          <HelpTip>
            {
              "A wrong answer takes marks away, e.g. $-\\frac{1}{3}$ of the question's marks. Leaving it blank costs nothing."
            }
          </HelpTip>
          {" is shown on every question card. Skipped questions"}
          <HelpTip placement="right">
            {"Shown, but left unanswered: $\\text{skipped} = \\text{visited} - \\text{correct} - \\text{incorrect}$."}
          </HelpTip>
          {" are counted separately."}
        </Text>
      </Demo>
      <Demo caption="Big help: HelpDialog opens a dialog instead of a bubble (e.g. Formatting help in the text editor)">
        <div className="flex flex-wrap items-center gap-3">
          <Text as="span">{"How topic strength is worked out"}</Text>
          <HelpDialog title="How topic strength works $s$">
            <Text block>
              {
                "Every answer gets a weight $w = \\text{recency} \\times \\text{difficulty}$.\n\n$$\\text{recency} = 0.5^{\\,\\text{age}/14}$$\n\nThen strength is smoothed towards your average $p$:\n\n$$s = \\frac{W_{\\text{right}} + 5p}{W + 5}$$"
              }
            </Text>
            <Table
              caption="Difficulty weights"
              rowKey={(r) => r.d}
              rows={[
                { d: "Easy", r: "$0.8$", w: "$1.3$" },
                { d: "Medium", r: "$1.0$", w: "$1.0$" },
                { d: "Hard", r: "$1.3$", w: "$0.8$" },
              ]}
              columns={[
                { key: "d", header: "Difficulty", cell: (x) => x.d },
                { key: "r", header: "Right", cell: (x) => x.r, align: "right" },
                { key: "w", header: "Wrong", cell: (x) => x.w, align: "right" },
              ]}
            />
          </HelpDialog>
          <HelpDialog title="Keyboard shortcuts $\hookleftarrow$" label="Keyboard shortcuts">
            <Text>
              Press <Kbd>Esc</Kbd> to close any dialog and <Kbd>Enter</Kbd> to check an answer.
            </Text>
          </HelpDialog>
          <HelpDialog special title="What's new $\star$" label="What's new (special)">
            <Text block>{"- **Warm** gradient $\\Delta T > 0$\n- Copy buttons\n- Dividers"}</Text>
          </HelpDialog>
        </div>
      </Demo>
      <Demo caption="? on field labels: the help prop">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <TextField
            label="Recency half-life $h$ (days)"
            defaultValue="14"
            inputMode="numeric"
            help="An answer's weight is $0.5^{\,\text{age}/h}$: after $h$ days it counts **half** as much."
          />
          <Dropdown
            label="Answer matching"
            value={match}
            onChange={setMatch}
            help="How a typed answer $a$ is compared with the accepted set $S$: $a \in S$?"
            options={[
              { value: "exact", label: "Whole answer" },
              { value: "list", label: "List, in order" },
              { value: "set", label: "List, any order" },
            ]}
          />
        </div>
      </Demo>
      <Demo caption="Disclosure: show / hide extra content in place">
        <Disclosure title="Advanced options $\theta$">
          <Text>
            {"Hidden until opened. Good for settings most people never touch, e.g. the smoothing constant $K = 5$."}
          </Text>
        </Disclosure>
        <Disclosure title="Open by default $\checkmark$" defaultOpen>
          <Text variant="muted">{"Starts open; click the title to close it."}</Text>
        </Disclosure>
      </Demo>
      <Demo caption="Tooltip on buttons, four placements">
        <div className="flex flex-wrap items-center gap-3">
          <Tooltip content="Shown above: $\uparrow$">
            <Button variant="soft">{"Top $\\uparrow$"}</Button>
          </Tooltip>
          <Tooltip content="Shown below: $\downarrow$" placement="bottom">
            <Button variant="soft">{"Bottom $\\downarrow$"}</Button>
          </Tooltip>
          <Tooltip content="Shown on the left: $\leftarrow$" placement="left">
            <Button variant="soft">{"Left $\\leftarrow$"}</Button>
          </Tooltip>
          <Tooltip content="Shown on the right: $\rightarrow$" placement="right">
            <Button variant="soft">{"Right $\\rightarrow$"}</Button>
          </Tooltip>
          <HotkeyTip label="Settings" keys="Ctrl+,">
            <Button variant="soft">HotkeyTip: a name and its shortcut</Button>
          </HotkeyTip>
          <Tooltip content="Delete this question: $q \to \varnothing$">
            <IconButton label="Delete">
              <IconTrash />
            </IconButton>
          </Tooltip>
        </div>
      </Demo>
    </Section>
  );
}

function Choices() {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  const [t1, setT1] = useState(true);
  const [t2, setT2] = useState(false);
  return (
    <Section id="choices" title="Checkboxes & radios" path="components/ui/Choice.tsx">
      <Demo>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <div className="grid gap-2.5">
            <Text variant="caption" as="span">
              {"Checkboxes $\\checkmark$"}
            </Text>
            <Checkbox
              checked={a}
              onChange={setA}
              label="Show explanations $\because$"
              description="Right after you check an answer, e.g. why $\det I = 1$."
            />
            <Checkbox checked={b} onChange={setB} label="Shuffle options $\sigma \in S_n$" />
            <Checkbox checked={false} onChange={() => {}} label="Disabled $\bot$" disabled />
          </div>
          <div className="grid content-start">
            <Text variant="caption" as="span">
              {"Task (agenda): ticking throws confetti $\\star$"}
            </Text>
            <Checkbox variant="task" checked={t1} onChange={setT1} burst={14} label="Revise eigenvalues $\lambda$" />
            <Checkbox
              variant="task"
              checked={t2}
              onChange={setT2}
              burst={70}
              label="Solve $5$ problems (finishes the day)"
            />
          </div>
          <RadioRowDemo />
        </div>
      </Demo>
    </Section>
  );
}

/** Radio on its own: v1's question editor, one radio beside each option row (which option is right). */
function RadioRowDemo() {
  const [right, setRight] = useState(1);
  return (
    <div className="grid gap-2">
      <Text variant="caption">{"Radio (one per row): which option is right? $\\checkmark$"}</Text>
      {["$x = 1$", "$x = 2$", "$x = -2$"].map((o, i) => (
        <div key={o} className="flex items-center gap-2">
          <Radio
            name="demo-right"
            checked={right === i}
            onChange={() => setRight(i)}
            label={`Option ${String.fromCharCode(65 + i)} is right`}
          />
          <b className="w-[18px]">{String.fromCharCode(65 + i)}</b>
          <Text as="span">{o}</Text>
        </div>
      ))}
    </div>
  );
}

const LAUNCH_SPEEDS = [
  { value: "800", label: "0.8 s" },
  { value: "1500", label: "1.5 s (default)" },
  { value: "4000", label: "4 s" },
  { value: "forever", label: "Stays $\\infty$" },
];

function LaunchDemo() {
  const [speed, setSpeed] = useState("1500");
  const [launching, setLaunching] = useState(false);
  const forever = speed === "forever";
  useEffect(() => {
    if (!launching || !forever) return;
    const stop = () => setLaunching(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stop();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", stop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", stop);
    };
  }, [launching, forever]);
  return (
    <Section
      id="launch"
      title="Launch"
      path="components/background/LaunchWarp.tsx"
      note="LaunchWarp plays after a plan is imported."
    >
      <Demo caption="LaunchWarp: `duration` scales every part; Infinity keeps it on screen (Esc or a click closes it here)">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Launch duration" value={speed} onChange={setSpeed} segments={LAUNCH_SPEEDS} />
          <Button variant="special" onClick={() => setLaunching(true)}>
            {"Play the launch $\\to$"}
          </Button>
        </div>
        {launching && (
          <LaunchWarp
            title="Demo plan $\\star$"
            duration={forever ? Infinity : Number(speed)}
            onDone={() => setLaunching(false)}
          />
        )}
      </Demo>
    </Section>
  );
}

function NavDemo() {
  return (
    <Section
      id="nav"
      title="Bottom menu"
      path="components/ui/NavRail.tsx · RailDock.tsx"
      note="The main menu at the bottom of the window, with the corner buttons beside it (top right on phones). Hover a button or Tab to it to see its name."
    >
      <Demo>
        {/* the transform keeps the menu's fixed parts inside this frame */}
        <div className="relative h-[260px] translate-x-0 overflow-hidden rounded-lg bg-sky-2">
          <NavRail
            brand={{ title: "Orbit", href: "/dev/components", logo: <OrbitLogo font={20} shuffle /> }}
            items={[
              { href: "/dev/components", label: "Today", icon: <DockToday /> },
              { href: "/dev/plan", label: "Plan", icon: <DockPlan /> },
              { href: "/dev/practice", label: "Practice $\\pi$", icon: <DockPractice /> },
              { href: "/dev/progress", label: "Progress", icon: <DockProgress /> },
              { href: "/dev/hub", label: "Hub", icon: <DockHub /> },
            ]}
            footer={
              <RailDock
                onSettings={() => {}}
                sound={{ playing: false, onToggle: () => {}, volume: 50, onVolume: () => {} }}
              />
            }
          />
        </div>
      </Demo>
    </Section>
  );
}

function Switches() {
  const [on, setOn] = useState(true);
  const [size, setSize] = useState(75);
  const [view, setView] = useState<"day" | "week" | "month">("week");
  return (
    <Section
      id="switches"
      title="Switch & segmented"
      path="components/ui/Switch.tsx · Slider.tsx · SoundTile.tsx · Segmented.tsx · ThemeToggle.tsx · RailDock.tsx · SoundButton.tsx"
      note="Switch and Slider apply at once. Segmented picks one of a few options. The theme toggle saves to orbit.theme. The dock is the Settings gear and the sound button (hover it for the volume), in the corner beside the bottom menu."
    >
      <Demo>
        <div className="flex flex-wrap items-center gap-3">
          <Switch checked={on} onChange={setOn} label="Sound effects $\sim$" />
          <Switch checked={false} onChange={() => {}} label="Disabled $\bot$" disabled />
        </div>
        <Slider
          label="Picture size"
          value={size}
          onChange={setSize}
          min={10}
          max={100}
          step={5}
          unit="%"
          className="max-w-[320px]"
        />
        <div className="grid max-w-[560px] grid-cols-2 gap-2">
          <SoundTile name="Light rain" about="A click plays or stops it" playing={on} onClick={() => setOn(!on)} />
          <SoundTile name="Nebula $\alpha$" about="Still loading" playing loading onClick={() => {}} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Calendar view"
            value={view}
            onChange={setView}
            segments={[
              { value: "day", label: "Day $d$" },
              { value: "week", label: "Week $7d$" },
              { value: "month", label: "Month $\\approx 30d$" },
            ]}
          />
          <ThemeToggle />
          <ThemeToggle compact />
          <ThemeToggle compact onCosmic={() => {}} />
          <RailDock onSettings={() => {}} />
          <RailDock
            onSettings={() => {}}
            sound={{ playing: on, onToggle: () => setOn(!on), volume: size, onVolume: setSize }}
          />
          <div className="w-[76px]">
            <RailDock rail onSettings={() => {}} />
          </div>
        </div>
      </Demo>
    </Section>
  );
}

function Pills() {
  return (
    <Section id="pills" title="Pills" path="components/ui/Pill.tsx" note="Status, difficulty, counts and tags.">
      <Demo>
        <div className="flex flex-wrap items-center gap-3">
          <Pill>{"Neutral $n$"}</Pill>
          <Pill tone="accent">{"Accent $a$"}</Pill>
          <Pill tone="green">{"Easy $\\checkmark$"}</Pill>
          <Pill tone="amber">{"Medium $\\sim$"}</Pill>
          <Pill tone="red">{"Hard $\\times$"}</Pill>
          <Pill tone="blue">{"Single choice $\\{a\\}$"}</Pill>
          <Pill tone="ink">{"Q$_{12}$"}</Pill>
          <Pill tone="special">{"Personal best $\\star$"}</Pill>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Text variant="caption" as="span">
            Day kinds
          </Text>
          <Pill tone="blue">study</Pill>
          <Pill tone="green">light</Pill>
          <Pill tone="amber">short day</Pill>
          <Pill tone="accent-solid">{"mock $M_1$"}</Pill>
          <Pill tone="red-solid">exam</Pill>
          <Pill tone="hi">taper</Pill>
          <Pill>buffer</Pill>
        </div>
        <Text>
          Keys stay literal: press <Kbd>Esc</Kbd> to close a dialog, $\hookleftarrow$ <Kbd>Enter</Kbd> to check an
          answer.
        </Text>
      </Demo>
    </Section>
  );
}

function TabsDemo() {
  const [tab, setTab] = useState<"overview" | "topics" | "mistakes">("overview");
  const [folder, setFolder] = useState<"questions" | "mocks" | "topics" | "upload">("questions");
  const tabs = [
    { value: "overview" as const, label: "Overview $\\Sigma$" },
    { value: "topics" as const, label: "Topics $\\tau$", count: 24 },
    { value: "mistakes" as const, label: "Mistakes $\\times$", count: 7 },
  ];
  return (
    <Section
      id="tabs"
      title="Tabs"
      path="components/ui/Tabs.tsx"
      note="Arrow keys stay with the page; Tab reaches each one."
    >
      <Demo>
        <Tabs label="Stats sections" value={tab} onChange={setTab} tabs={tabs} />
        <Text variant="hint">{`Showing: $\\texttt{${tab}}$`}</Text>
      </Demo>
      <Demo caption='shape="folder": paper tabs on a coloured header, for the top of a page or a big pop-up. The open tab colours the header'>
        <div className="overflow-hidden rounded-[12px]">
          <Tabs
            label="Pack sections (folder)"
            shape="folder"
            value={folder}
            onChange={setFolder}
            tabs={[
              { value: "questions", label: "Questions", count: 60, icon: <IconSearch />, colour: "pond" },
              { value: "mocks", label: "Mock tests", icon: <IconCalendar />, colour: "brick" },
              { value: "topics", label: "Topics $\\tau$", icon: <IconSigma />, colour: "leaf" },
              { value: "upload", label: "Upload", icon: <IconUpload />, colour: "indigo" },
            ]}
          />
        </div>
      </Demo>
      <Demo caption='shape="side": a column beside a panel (Settings); wraps into a row on narrow screens'>
        <div className="w-48">
          <Tabs label="Stats sections (side)" shape="side" value={tab} onChange={setTab} tabs={tabs} />
        </div>
      </Demo>
    </Section>
  );
}

const FILTER_GROUPS: FilterGroup[] = [
  {
    key: "difficulty",
    label: "Difficulty",
    choices: [
      { value: "difficulty:easy", label: "Easy", count: 12 },
      { value: "difficulty:medium", label: "Medium", count: 30 },
      { value: "difficulty:hard", label: "Hard", count: 9 },
    ],
  },
  {
    key: "subject",
    label: "Subject",
    choices: [
      { value: "subject:la", label: "Linear algebra $A$", count: 21 },
      { value: "subject:prob", label: "Probability $P(E)$", count: 18 },
    ],
  },
  {
    key: "topic",
    label: "Topic",
    choices: Array.from({ length: 27 }, (_, i) => ({
      value: `topic:t${i}`,
      label: i === 0 ? "Eigenvalues $\\lambda$" : `Topic number ${i + 1}`,
      count: 1 + ((i * 7) % 9),
    })),
  },
];

function SearchDemo() {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>(["difficulty:hard"]);
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<string | null>("eig");
  return (
    <Section
      id="search"
      title="Search, filter & rows"
      path="components/ui/SearchField.tsx · FilterMenu.tsx · ScrollRow.tsx · StatusDot.tsx"
      note="The pieces of a topic list: a search box, a Filter pop-up, a shelf, and the dot that shows a state."
    >
      <Demo caption="SearchField + Filter, side by side in a toolbar">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField label="Find a topic" placeholder="Find a topic" value={q} onChange={setQ} />
          <FilterMenu groups={FILTER_GROUPS} picked={picked} onChange={setPicked} />
        </div>
        <Text variant="hint">{`Searching for “${q}”; chosen: ${picked.length ? picked.join(", ") : "none"}`}</Text>
      </Demo>
      <Demo caption="ScrollRow: a titled shelf that scrolls sideways, with arrows on the side that has more">
        <ScrollRow
          title="Mock tests"
          action={
            <Button variant="ghost" size="sm">
              See all
            </Button>
          }
        >
          {Array.from({ length: 12 }, (_, i) => (
            <Card key={i} className="w-[190px]" onClick={() => {}} label={`Open Mock ${i + 1}`}>
              {`Mock ${i + 1}`}
            </Card>
          ))}
        </ScrollRow>
      </Demo>
      <Demo caption="StatusDot: a small coloured dot; its label is read aloud and shown on hover">
        <div className="flex flex-wrap items-center gap-4">
          <StatusDot tone="green" label="Right" />
          <StatusDot tone="amber" label="Opened" />
          <StatusDot tone="red" label="Wrong" />
        </div>
      </Demo>
      <Demo caption="Disclosure: controlled (open / onOpenChange) with a flush body, as a subject section">
        <Disclosure
          open={open}
          onOpenChange={setOpen}
          bodyClassName="grid gap-1.5 p-2.5 pt-0 sm:grid-cols-2"
          title={
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex-1">Linear algebra $A$</span>
              <Text as="span" variant="hint" className="font-normal">
                1/3 started
              </Text>
            </span>
          }
        >
          <Text>Matrices $M$</Text>
          <Text>SVD</Text>
        </Disclosure>
        <Text variant="hint">{`The page owns the state: it is ${open ? "open" : "shut"}.`}</Text>
      </Demo>
      <Demo caption="Dropdown with groups (options with the same group sit under one heading)">
        <div className="max-w-xs">
          <Dropdown
            label="Topic test $T$"
            value={topic}
            onChange={setTopic}
            searchable
            options={[
              { value: "eig", label: "Eigenvalues", group: "Linear algebra" },
              { value: "svd", label: "SVD", group: "Linear algebra" },
              { value: "bayes", label: "Bayes' rule $P(A\\mid B)$", group: "Probability" },
              { value: "dist", label: "Distributions", group: "Probability" },
            ]}
          />
        </div>
      </Demo>
    </Section>
  );
}

function Cards() {
  const toast = useToast();
  return (
    <Section
      id="cards"
      title="Cards & stats"
      path="components/ui/Card.tsx · Progress.tsx"
      note="Hero is the one dark panel: use at most one per screen."
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <Card
          title="Today: $\frac{1}{4}$ done"
          subtitle="Tuesday · $4$ tasks"
          actions={
            <Button size="sm" variant="soft">
              {"Open $\\nearrow$"}
            </Button>
          }
        >
          {"Cards hold one idea each, e.g. $\\nabla f = 0$."}
        </Card>
        <Card hero title="$12$ days to go" subtitle="Keep the streak alive: $s_{n+1} = s_n + 1$.">
          <Stat value="$86\%$" label="Plan done $\frac{78}{91}$" />
        </Card>
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Stat value="$1{,}248$" label="Questions answered $\sum q$" hint="$+64$ this week" trend="up" />
            <Stat value="$71\%$" label="Accuracy $\frac{r}{n}$" hint="$-3\%$ this week" trend="down" />
          </div>
        </Card>
        <Card special title="Milestone reached $\star$" subtitle="$500$ questions answered">
          {"Special cards take the accent colour and a sparkle. $\\infty$ effort."}
        </Card>
        <Card
          title="Clickable card"
          subtitle="`onClick`: the whole card is one button"
          label="Open the clickable card demo"
          onClick={() => toast("Card clicked.")}
        >
          {"Hover or Tab to it: it changes colour. Then Enter or Space."}
        </Card>
      </div>
    </Section>
  );
}

function ProgressDemo() {
  return (
    <Section id="progress" title="Progress" path="components/ui/Progress.tsx">
      <Demo>
        <ProgressBar label="Today's questions $q_t$" value={7} max={12} />
        <ProgressBar label="Probability accuracy $P(\checkmark)$" value={48} max={100} tone="red" />
        <ProgressBar label="Linear algebra accuracy $\|A\|$" value={81} max={100} tone="green" />
        <ProgressBar label="Coverage $\frac{|T|}{|Q|}$" value={30} max={40} tone="amber" />
        <ProgressBar label="Plan complete (special) $\star$" value={88} max={91} tone="special" />
        <ProgressBar
          label="Segments: two stretches side by side (warm + gold) $q + b$"
          segments={[
            { value: 6, max: 10, tone: "warm" },
            { value: 1, max: 3, tone: "gold" },
          ]}
        />
      </Demo>
    </Section>
  );
}

function TilesDemo() {
  return (
    <Section id="tiles" title="Stat tiles" path="components/ui/StatTile.tsx">
      <Demo>
        <div className="grid max-w-[560px] grid-cols-3 gap-2.5">
          <StatTile tone="accent" value="26" label="of $277$ plan tasks" />
          <StatTile tone="green" value="140" label="questions, $72\%$ right" />
          <StatTile tone="amber" value="2" label="mocks taken" />
        </div>
      </Demo>
    </Section>
  );
}

function Callouts() {
  return (
    <Section
      id="callouts"
      title="Callouts"
      path="components/ui/Callout.tsx"
      note="Caution is for anything the user must NOT do."
    >
      <Demo>
        <Callout tone="info" title="Tip $\to$">
          {"Answers save automatically, every $\\Delta t$."}
        </Callout>
        <Callout tone="success" title="Pack imported $\checkmark$">
          {"$412$ questions across $18$ topics."}
        </Callout>
        <Callout tone="warn" title="$3$ questions skipped">
          {"They had no correct option marked: $|C| = 0$."}
        </Callout>
        <Callout tone="caution" title="Do not clear your browser's site data.">
          {"That deletes everything Orbit has saved: $D \\to \\varnothing$. Back up first."}
        </Callout>
        <Callout tone="special" title="$7$-day streak!">
          {"You practised every day this week: $\\forall d \\in W$."}
        </Callout>
      </Demo>
      <Demo caption="compact: one slim line among settings rows (Settings → Data)">
        <Callout tone="caution" compact>
          Do NOT clear this site's data in your browser without exporting first.
        </Callout>
      </Demo>
    </Section>
  );
}

function VideoDemo() {
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [goTo, setGoTo] = useState<{ part: number; key: number } | null>(null);
  const parts = [
    { from: 30, to: 60, optional: true, note: "A warm-up you can skip." },
    { from: 60, to: 180, optional: false, note: null },
    { from: 240, to: null, optional: false, note: "To the end of the video." },
  ];
  return (
    <Section
      id="video"
      title="Video clip"
      path="components/ui/VideoClip.tsx · lib/video.ts"
      note="A YouTube video in Orbit's own player with only the picture showing (no YouTube title, logo or suggestions): its own title on top, and every part to watch marked on the progress bar, main parts yellow, optional parts pink. At a part's end the video keeps playing and buttons just above the progress bar offer Previous, Replay, an optional part and Next. Previous / Next part buttons; speed (a slider), loop the part, captions and their size (50% to 200%), volume, fullscreen, ±10 s; keys K J L, arrows, M, F, C, < >, 0–9, P, Shift+N / Shift+P once the player has focus."
    >
      <Demo caption="defaults: what Settings → Videos sets (changing them reaches a player that is open). An optional part from $0{:}30$ comes first, so it starts there; main parts $1{:}00$ to $3{:}00$ and $4{:}00$ to the end. The buttons under it jump to a part (`goTo`).">
        <div className="flex flex-wrap items-center gap-3">
          <Slider
            label="Default speed"
            min={0.25}
            max={2}
            step={0.25}
            unit="×"
            value={speed}
            onChange={setSpeed}
            className="w-[13rem]"
          />
          <Switch checked={captions} onChange={setCaptions} label="Captions on at start" />
          <Switch checked={fullscreen} onChange={setFullscreen} label="Full screen on play" />
        </div>
        <div className="max-w-[640px]">
          <VideoClip
            videoId="PFDu9oVAE-g"
            url="https://www.youtube.com/watch?v=PFDu9oVAE-g"
            title="Eigenvectors and eigenvalues, the whole idea"
            parts={parts}
            goTo={goTo}
            autoPlay={false}
            defaults={{ rate: speed, captionSize: 0, captions, fullscreen }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {parts.map((p, i) => (
            <Button key={i} size="sm" variant="ghost" onClick={() => setGoTo({ part: i, key: Date.now() })}>
              {`Go to part ${i + 1}${p.optional ? " (optional)" : ""}`}
            </Button>
          ))}
        </div>
      </Demo>
    </Section>
  );
}

function TableDemo() {
  const toast = useToast();
  const cols: Column<TopicRow>[] = [
    { key: "topic", header: "Topic $\\tau$", cell: (r) => r.topic, sortValue: (r) => r.topic },
    {
      key: "answered",
      header: "Answered $n$",
      cell: (r) => `$${r.answered}$`,
      align: "right",
      sortValue: (r) => r.answered,
    },
    {
      key: "accuracy",
      header: "Accuracy $\\frac{r}{n}$",
      align: "right",
      sortValue: (r) => r.accuracy,
      cell: (r) => (
        <Pill
          tone={r.accuracy >= 0.75 ? "green" : r.accuracy >= 0.6 ? "amber" : "red"}
        >{`$${Math.round(r.accuracy * 100)}\\%$`}</Pill>
      ),
    },
    {
      key: "time",
      header: "Avg time $\\bar{t}$",
      cell: (r) => `$${r.time}\\,\\text{s}$`,
      align: "right",
      sortValue: (r) => r.time,
    },
  ];
  const specialCols = cols.map((c) => (c.key === "accuracy" ? { ...c, special: true } : c));
  return (
    <Section
      id="table"
      title="Table"
      path="components/ui/Table.tsx"
      note="Each row is a strip; on phones each row becomes a card. Click a header to sort."
    >
      <Table caption="Topics" columns={cols} rows={TOPICS} rowKey={(r) => r.topic} />
      <Text variant="caption" as="span">
        {"Special: a row (best topic) and a column (accuracy $\\frac{r}{n}$)"}
      </Text>
      <Table
        caption="Topics, highlighted"
        columns={specialCols}
        rows={TOPICS}
        rowKey={(r) => r.topic}
        specialRow={(r) => r.topic.startsWith("Linear algebra")}
      />
      <Text variant="caption" as="span">
        Clickable rows (rowHref): a row opens its address in a new tab
      </Text>
      <Table caption="Topics, clickable" columns={cols} rows={TOPICS} rowKey={(r) => r.topic} rowHref={() => "/dev"} />
      <Text variant="caption" as="span">
        Clickable rows (onRowClick): a row runs a function, e.g. opens a dialog about it (here a toast)
      </Text>
      <Table
        caption="Topics, click handler"
        columns={cols}
        rows={TOPICS}
        rowKey={(r) => r.topic}
        onRowClick={(r) => toast(`Clicked **${r.topic}**`)}
      />
      <Text variant="caption" as="span">
        Grouped rows (groupBy): a heavier line where the group changes, here strong ($\ge 70\%$) and the rest
      </Text>
      <Table
        caption="Topics, grouped"
        columns={cols}
        rows={[...TOPICS].sort((a, b) => b.accuracy - a.accuracy)}
        rowKey={(r) => r.topic}
        groupBy={(r) => (r.accuracy >= 0.7 ? "strong" : "rest")}
      />
      <Text variant="caption" as="span">
        {"Tinted rows (rowTone): green or red per row, here accuracy $\\ge 75\\%$ and $< 60\\%$"}
      </Text>
      <Table
        caption="Topics, tinted"
        columns={cols}
        rows={TOPICS}
        rowKey={(r) => r.topic}
        rowTone={(r) => (r.accuracy >= 0.75 ? "green" : r.accuracy < 0.6 ? "red" : null)}
      />
      <Table
        caption="Empty"
        columns={cols}
        rows={[]}
        rowKey={(r) => r.topic}
        empty="No answers yet: $n = 0$. Start practising to see your topics here."
      />
    </Section>
  );
}

function DialogDemo() {
  const [open, setOpen] = useState(false);
  const [party, setParty] = useState(false);
  const [warn, setWarn] = useState(false);
  const [xl, setXl] = useState(false);
  const [sure, setSure] = useState(false);
  const [yesNo, setYesNo] = useState(false);
  const [wide, setWide] = useState(false);
  const [upgrade, setUpgrade] = useState<UpgradeState | null>(null);
  const demoUpgrade = (phase: UpgradeState["phase"], done = 0): UpgradeState => ({
    phase,
    steps: [
      "Copying your plan, questions, answers and settings",
      "Checking that nothing is missing",
      "Moving your restore points",
    ],
    step: done < 0.3 ? 0 : done < 0.5 ? 1 : 2,
    done,
    detail: done < 0.5 ? null : `${Math.min(20, Math.ceil((done - 0.5) * 40))} of 20`,
    moved: phase === "done" ? { questions: 5813, answers: 960, points: 19, skipped: 1, oldDeleted: true } : null,
  });
  const playUpgrade = async () => {
    for (let i = 0; i <= 50; i++) {
      setUpgrade(demoUpgrade("running", i / 50));
      await new Promise((r) => setTimeout(r, 80));
    }
    setUpgrade(demoUpgrade("done"));
  };
  return (
    <Section
      id="dialog"
      title="Dialog"
      path="components/ui/Dialog.tsx"
      note="Closes on Esc, on the × button, and on a click outside. The page behind is dimmed. On phones it opens as a sheet from the bottom."
    >
      <Demo>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="danger" icon={<IconTrash />} onClick={() => setOpen(true)}>
            {"Reset stats $\\to 0$"}
          </Button>
          <Button variant="special" icon={<IconSparkle />} onClick={() => setParty(true)}>
            {"Special dialog $\\star$"}
          </Button>
          <Button variant="soft" onClick={() => setWarn(true)}>
            {"Warning that shakes (shake) $\\triangle$"}
          </Button>
          <Button variant="soft" onClick={() => setWide(true)}>
            {'Wide form (size="wide") $\\leftrightarrow$'}
          </Button>
          <Button variant="danger" onClick={() => setSure(true)}>
            ConfirmDialog (type to confirm)
          </Button>
          <Button variant="danger" onClick={() => setYesNo(true)}>
            YesNoDialog (one thing)
          </Button>
          <Button variant="soft" onClick={() => setXl(true)}>
            {'Sidebar and panel (size="xl")'}
          </Button>
          <Button variant="soft" onClick={() => setUpgrade(demoUpgrade("ask"))}>
            Can't be closed (locked)
          </Button>
          <Button variant="soft" onClick={() => setUpgrade(demoUpgrade("failed"))}>
            Moving saved data failed
          </Button>
          <Button variant="soft" onClick={() => setUpgrade(demoUpgrade("deleted"))}>
            Old database deleted
          </Button>
        </div>
        <Dialog
          size="wide"
          open={wide}
          onClose={() => setWide(false)}
          title="Edit a question $q_1$"
          footer={
            <Button variant="primary" onClick={() => setWide(false)}>
              Save changes
            </Button>
          }
        >
          {"A long form gets **760px** instead of $520$px, e.g. the question editor (Question pack)."}
          <TextField label="Question $x^2$" defaultValue="Solve x^2 = 4." />
        </Dialog>
        <YesNoDialog open={yesNo} onClose={() => setYesNo(false)} title="Delete this song $\\flat$?" onYes={() => {}}>
          {"**Demo song** will go. Nothing really does: this is the demo."}
        </YesNoDialog>
        <ConfirmDialog
          open={sure}
          onClose={() => setSure(false)}
          title="Delete the demo?"
          phrase="delete demo"
          heading="This deletes the demo $d$."
          warning="Nothing really goes: this is the **demo**. Type the phrase to switch the red button on."
          confirmLabel="Delete demo"
          onConfirm={async () => true}
        />
        <UpgradeDialog
          state={upgrade}
          error="This is only a demo."
          rescue={upgrade?.phase === "failed" ? new File(["{}"], "demo.json") : null}
          onStart={playUpgrade}
          onDone={() => setUpgrade(null)}
          onRetry={() => setUpgrade(null)}
        />
        <Dialog size="xl" open={xl} onClose={() => setXl(false)} title="Settings">
          {'**960px**: room for a column of groups beside a panel, e.g. Settings (Tabs `shape="side"`).'}
        </Dialog>
        <Dialog
          shake
          open={warn}
          onClose={() => setWarn(false)}
          title="You left full screen"
          footer={
            <Button variant="primary" onClick={() => setWarn(false)}>
              Return to full screen
            </Button>
          }
        >
          <Callout tone="caution" title="this is warning $1$ of $1$.">
            {"**If you leave full screen again, the test ends and is marked failed.**"}
          </Callout>
        </Dialog>
        <Dialog
          special
          open={party}
          onClose={() => setParty(false)}
          title="Plan complete! $\frac{91}{91}$"
          footer={
            <Button variant="special" onClick={() => setParty(false)}>
              {"Thanks! $\\heartsuit$"}
            </Button>
          }
        >
          {"You finished every day of your plan: $\\sum_{d=1}^{91} 1 = 91$ days of work."}
          <ProgressBar label="Days done $d$" value={91} max={91} tone="special" />
        </Dialog>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Reset all stats? $S \to \varnothing$"
          footer={
            <>
              <Button variant="soft" onClick={() => setOpen(false)}>
                {"Keep my stats $S$"}
              </Button>
              <Button variant="danger" onClick={() => setOpen(false)}>
                {"Reset stats $\\varnothing$"}
              </Button>
            </>
          }
        >
          {"Your plan, questions and ticks stay. Every answer and every mock result ($\\forall a \\in A$) is deleted."}
          <Callout tone="caution" title="This cannot be undone: $f^{-1}$ does not exist.">
            {"Back up first if you might want them later."}
          </Callout>
        </Dialog>
      </Demo>
    </Section>
  );
}

function ToastDemo() {
  const toast = useToast();
  const [over, setOver] = useState(false);
  return (
    <Section
      id="toast"
      title="Toast"
      path="components/ui/Toast.tsx"
      note="Short feedback in the bottom-right corner that never moves the layout. Each slides in, then slides out to the right; toasts above it glide down into the gap. At most $3$ on screen. Each stays $5$ s unless it asks for longer, and never leaves while the pointer is over it. Error toasts have **Copy**. Toasts are above everything, open dialogs included."
    >
      <Demo>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            onClick={() => {
              toast("First of three: $n = 1$");
              setTimeout(() => toast("Second: $n = 2$", "success"), 350);
              setTimeout(() => toast("Third: $n = 3$", "special"), 700);
            }}
          >
            {"Show $3$ in a row"}
          </Button>
          <Button variant="soft" onClick={() => toast("Warm special: $\\Delta T > 0$", "warm")}>
            {"Warm $\\Delta T$"}
          </Button>
          <Button variant="soft" onClick={() => toast("Prompt copied $\\to$ clipboard")}>
            {"Neutral $n$"}
          </Button>
          <Button variant="soft" onClick={() => toast("Plan saved $\\checkmark$", "success")}>
            {"Success $\\checkmark$"}
          </Button>
          <Button
            variant="soft"
            onClick={() => toast("Could not save: storage is full ($100\\%$). Back up and free some space.", "error")}
          >
            {"Error $\\times$"}
          </Button>
          <Button
            variant="soft"
            onClick={() =>
              toast("Removed Quiz $2$", "neutral", {
                label: "Undo",
                onClick: () => toast("Quiz $2$ is back", "success"),
              })
            }
          >
            {"With Undo $\\circlearrowleft$"}
          </Button>
          <Button
            variant="soft"
            onClick={() =>
              toast(
                "Now: **Watch: eigenvalues** · Linear algebra, until 14:25",
                "neutral",
                { label: "Open", onClick: () => toast("Opened", "success"), whole: true },
                20_000,
              )
            }
          >
            {"Clickable, stays $20$ s"}
          </Button>
          <Button variant="special" onClick={() => toast("New personal best: $\\frac{46}{50} = 92\\%$!", "special")}>
            {"Special $\\star$"}
          </Button>
          <Button variant="secondary" onClick={() => setOver(true)}>
            Over a dialog
          </Button>
        </div>
      </Demo>
      <Dialog open={over} onClose={() => setOver(false)} title="Toasts above a dialog">
        <Text>Toasts show above this dialog, and their buttons (Copy, Dismiss) still work.</Text>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="danger"
            onClick={() => toast('Couldn\'t save: SQLITE_CONSTRAINT: UNIQUE failed on "topics.name"', "error")}
          >
            Error toast
          </Button>
          <Button variant="soft" onClick={() => toast("Saved $\\checkmark$", "success")}>
            Success toast
          </Button>
        </div>
      </Dialog>
    </Section>
  );
}

function DividerDemo() {
  return (
    <Section
      id="dividers"
      title="Dividers"
      path="components/ui/Divider.tsx"
      note="Horizontal lines between sections, with or without a label."
    >
      <Demo caption="Plain, with a label, and with the label at the start">
        <Divider />
        <Divider label="Week $2$" />
        <Divider label="Aligned to the start: $t_0$" align="start" />
      </Demo>
    </Section>
  );
}

function EmptyDemo() {
  return (
    <Section
      id="empty"
      title="Empty state"
      path="components/ui/EmptyState.tsx"
      note="Say why it is empty and offer the next step."
    >
      <EmptyState
        title="No question pack yet: $|Q| = 0$"
        action={
          <Button variant="primary" icon={<IconUpload />}>
            {"Import a pack $\\uparrow$"}
          </Button>
        }
      >
        {
          "Import a question pack to start practising. You can make one with any AI chat, maths like $\\frac{a}{b}$ included."
        }
      </EmptyState>
    </Section>
  );
}

function RichDemo() {
  const toast = useToast();
  const [space, setSpace] = useState<"r" | "c" | "b">("r");
  const [dist, setDist] = useState<string | null>("n");
  const [chk, setChk] = useState(false);
  return (
    <Section
      id="rich"
      title="Markdown & maths"
      path="components/ui/Rich.tsx · lib/markdown.ts"
      note="What every piece of text renders through. Raw HTML is shown as text, never run."
    >
      <Demo>
        <Rich
          block
          text={
            "### Quadratic formula\nThe roots of $ax^2 + bx + c = 0$ are:\n$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$\n" +
            "**Bold**, *italic*, ++underlined++, ~~struck~~ and `inline code`.\n\n1. Numbered\n2. List\n\n> A quote with maths: $e^{i\\pi} + 1 = 0$\n\n" +
            '```python\nprint("code block")\n```\n\nA price of \\$5 stays plain text, and <b>tags</b> stay as text.'
          }
        />
      </Demo>
      <Demo caption="Mixed: every component renders its text as markdown + maths, automatically">
        <Heading level={3}>{"Accuracy on $P(A \\mid B)$ questions, **this week**"}</Heading>
        <div className="flex flex-wrap items-center gap-3">
          <Pill tone="red">{"**Hard** · $O(n \\log n)$"}</Pill>
          <Button variant="soft">{"Solve $x^2 = 4$"}</Button>
          <Button variant="soft" onClick={() => toast("Saved *notes* for $\\int_0^1 x\\,dx$", "success")}>
            {"Toast with maths $\\int$"}
          </Button>
          <Tooltip content="Tooltip with **bold** and $\sqrt{2}$">
            <Button variant="ghost">{"Hover me $\\sqrt{2}$"}</Button>
          </Tooltip>
        </div>
        <Tabs
          label="Spaces"
          value={space}
          onChange={setSpace}
          tabs={[
            { value: "r", label: "$\\mathbb{R}^n$" },
            { value: "c", label: "$\\mathbb{C}^n$" },
            { value: "b", label: "**Bold** tab" },
          ]}
        />
        <Table
          caption="Formulas"
          rowKey={(r) => r.name}
          rows={[
            { name: "Mean", f: "$\\bar{x} = \\frac{1}{n}\\sum x_i$", note: "*average*" },
            { name: "Variance", f: "$\\sigma^2 = E[(X-\\mu)^2]$", note: "spread, **squared**" },
          ]}
          columns={[
            { key: "n", header: "**Name**", cell: (r) => r.name },
            { key: "f", header: "Formula $f$", cell: (r) => r.f },
            { key: "x", header: "Note", cell: (r) => r.note },
          ]}
        />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <Dropdown
            label="Pick a distribution $X$"
            value={dist}
            onChange={setDist}
            options={[
              { value: "n", label: "Normal $\\mathcal{N}(\\mu, \\sigma^2)$", description: "Bell curve" },
              { value: "b", label: "Binomial $B(n, p)$", description: "$n$ trials, success chance $p$" },
            ]}
          />
          <Checkbox
            checked={chk}
            onChange={setChk}
            label="Show $\LaTeX$ source"
            description="Turns *every* formula back into text."
          />
        </div>
      </Demo>
    </Section>
  );
}

/** A mock: ExamQuestion in exam mode (no Check) and review mode (locked). */
function ExamDemo() {
  const [resp, setResp] = useState<ExamResponse>({ choice: null, typed: null });
  const [skipShown, setSkipShown] = useState(false);
  const mcq = { question_id: Q_MCQ.id, options: ["$0$", "$1$", "$3$", "$-1$"], correct: 1 };
  return (
    <div className="grid gap-4">
      <Text variant="caption" as="span">
        ExamQuestion, exam mode: pick freely, nothing is checked
      </Text>
      <ExamQuestion number={5} question={Q_MCQ} detail={mcq} response={resp} onChange={setResp} />
      <Text variant="caption" as="span">
        SkippedQuestion: left unanswered in a submitted day&apos;s practice, with Show answer
      </Text>
      <SkippedQuestion number={5} question={Q_MCQ} detail={mcq} shown={skipShown} onShow={() => setSkipShown(true)} />
      <Text variant="caption" as="span">
        ExamQuestion, review mode: locked, with the answer and marks
      </Text>
      <ExamQuestion
        number={5}
        question={{ ...Q_MCQ, id: "q_mcq_review" }}
        detail={{ ...mcq, question_id: "q_mcq_review" }}
        response={{ choice: [2], typed: null }}
        review={{ verdict: "incorrect", marks: -Q_MCQ.negative_marks }}
      />
      <ExamQuestion
        number={6}
        question={{ ...Q_NAT, id: "q_nat_review" }}
        detail={{ question_id: "q_nat_review", value: 1.72, tolerance: 0.01 }}
        response={{ choice: null, typed: "1.72" }}
        review={{ verdict: "correct", marks: Q_NAT.marks }}
      />
    </div>
  );
}

/** AnyQuestion picks the component from the question's type. */
function AnyQuestionDemo() {
  return (
    <div className="grid gap-4">
      <Text variant="caption" as="span">
        AnyQuestion (here a number question, chosen by its type)
      </Text>
      <AnyQuestion number={7} question={Q_NAT} detail={{ question_id: Q_NAT.id, value: 1.72, tolerance: 0.01 }} />
      <Text variant="caption" as="span">
        A suspended question: the answer and explanation are open, nothing to fill in
      </Text>
      <AnyQuestion
        number={5}
        question={{ ...Q_NAT, suspended_at: 1, suspend_reason: "out_of_syllabus" }}
        detail={{ question_id: Q_NAT.id, value: 1.72, tolerance: 0.01 }}
      />
    </div>
  );
}

function Questions() {
  return (
    <Section
      id="questions"
      title="Questions"
      path="components/question/*"
      note="One component per question type, all sharing QuestionFrame. Try answering them: the verdict and explanation have maths too. Try again shows only when `onRetry` is given (questions 1–5 here); the practice screens leave it out, so a question can't be redone straight away."
    >
      <McqQuestion
        number={1}
        onRetry={() => {}}
        question={Q_MCQ}
        detail={{ question_id: Q_MCQ.id, options: ["$0$", "$1$", "$3$", "$-1$"], correct: 1 }}
      />
      <MsqQuestion
        number={2}
        onRetry={() => {}}
        question={Q_MSQ}
        detail={{
          question_id: Q_MSQ.id,
          options: ["$|x|$", "$\\frac{1}{x}$", "$x^2$", "$\\lfloor x \\rfloor$"],
          correct: [0, 2],
        }}
      />
      <NatQuestion
        number={3}
        onRetry={() => {}}
        question={Q_NAT}
        detail={{ question_id: Q_NAT.id, value: 1.72, tolerance: 0.01 }}
      />
      <StrQuestion
        number={4}
        onRetry={() => {}}
        question={Q_STR}
        detail={{ question_id: Q_STR.id, match: "set", case_sensitive: false, accepted: ["2, 3, 5, 7"] }}
      />
      <CodeQuestion
        number={5}
        onRetry={() => {}}
        question={Q_CODE}
        detail={{ question_id: Q_CODE.id, starter: "def is_palindrome(s):\n  # your code here\n  pass\n" }}
      />
      <Text variant="caption" as="span">
        {
          "Code question, split: the statement beside the editor on wide screens (the Programming screen) $\\leftrightarrow$"
        }
      </Text>
      <CodeQuestion
        split
        rows={14}
        number={5}
        question={{ ...Q_CODE, id: "q_code_split" }}
        detail={{ question_id: "q_code_split", starter: "def is_palindrome(s):\n  # your code here\n  pass\n" }}
      />
      <Text variant="caption" as="span">
        {"Special question (e.g. question of the day $\\star$)"}
      </Text>
      <McqQuestion
        special
        number={6}
        question={{ ...Q_MCQ, id: "q_mcq2" }}
        detail={{ question_id: "q_mcq2", options: ["$0$", "$1$", "$3$", "$-1$"], correct: 1 }}
      />
      <AnyQuestionDemo />
      <ExamDemo />
    </Section>
  );
}
