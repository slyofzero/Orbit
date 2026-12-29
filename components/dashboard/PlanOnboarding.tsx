"use client";
// Making a new plan with an AI chat: uses the shared AiSteps (copy the prompt, paste the reply or pick a .json file,
// live checks, preview and start-date summary). Imports in one go via `plan.import`.
// Also exports `Step` (used by components/planner/PlanActions.tsx).

import { useEffect, useState, type ReactNode } from "react";
import { IconArrowRight, IconChevronLeft } from "@/components/icons";
import {
  AiSteps,
  Button,
  Callout,
  DatePicker,
  Heading,
  ImportProblems,
  Pill,
  Stat,
  Tabs,
  Text,
  useToast,
} from "@/components/ui";
import { RestorePoints } from "@/components/settings/RestorePoints";
import { RestoreBackup } from "@/components/dashboard/RestoreBackup";
import { LAUNCH_MS } from "@/components/background/LaunchWarp";
import { cx } from "@/components/utils";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatLong, todayIST, type IsoDate } from "@/lib/dates";
import { parsePlanFile, planSummary, type PlanParse } from "@/lib/planFile";
import { planPrompt } from "@/lib/prompts/planPrompt";

/** One numbered step. `bare` drops the card (border, background, padding), e.g. inside a dialog. */
export function Step({
  n,
  title,
  children,
  delay,
  bare = false,
}: {
  n: number;
  title: string;
  children: ReactNode;
  delay: number;
  bare?: boolean;
}) {
  return (
    <li
      className={cx(
        "grid animate-card-in grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2",
        !bare && "rounded-[22px] border border-line bg-sheet/80 p-5",
      )}
      style={{ animationDelay: `${delay}ms`, animationFillMode: "both" }}
    >
      <span className="special-fill animate-flow grid size-10 place-items-center rounded-full font-display text-base font-extrabold">
        {n}
      </span>
      <div className="grid min-w-0 content-start gap-2">
        <Heading level={3}>{title}</Heading>
        {children}
      </div>
    </li>
  );
}

/** Downloads a small example plan JSON so the user can see the expected shape. */
function downloadExamplePlan(startDate: IsoDate) {
  const example = {
    format: "orbit-plan",
    version: 1,
    name: "Example study plan",
    starts_on: startDate,
    ends_on: startDate,
    milestones: [{ name: "First check-in", date: startDate }],
    days: [
      {
        date: startDate,
        tasks: [{ title: "Read the first chapter", minutes: 30 }],
      },
    ],
  };
  const blob = new Blob([JSON.stringify(example, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "example-orbit-plan.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

/** `embedded`: renders only the AiSteps, preview card and launch button (inside FirstVisit). */
export function PlanOnboarding({
  onLaunched,
  onBack,
  onSkip,
  embedded = false,
}: {
  onLaunched?: (name: string) => void;
  onBack?: () => void;
  onSkip?: () => void;
  embedded?: boolean;
}) {
  const toast = useToast();
  const [today, setToday] = useState<IsoDate | null>(null);
  const [startDate, setStartDate] = useState<IsoDate>("2026-01-01");
  useEffect(() => {
    const current = todayIST();
    setToday(current);
    setStartDate(current);
  }, []);
  const [mode, setMode] = useState<"plan" | "progress">("plan");
  const [text, setText] = useState("");
  const [check, setCheck] = useState<PlanParse | null>(null);
  const launch = useMutation("plan.import");
  const points = useQuery("restore.list").data;
  const hasPoints = !!points && (points.points.length > 0 || !!points.latest);
  const sample = useMutation("dev.samplePlan");

  useEffect(() => {
    if (!text.trim()) {
      setCheck(null);
      return;
    }
    setCheck(parsePlanFile(text));
  }, [text]);

  const plan = check?.plan ?? null;
  const sum = plan ? planSummary(plan) : null;

  const go = async () => {
    const r = await launch.run({ text });
    if (!r) return;
    if (!r.ok) return setCheck({ plan: null, errors: r.errors, warnings: r.warnings });
    onLaunched?.(r.name);
    setTimeout(
      () => toast(`**${r.name}** is launched: ${r.days} days, ${r.tasks} tasks. Have a good first day!`, "special"),
      LAUNCH_MS,
    );
  };

  const result = (
    <div className="mt-2 grid gap-4">
      {check && !plan && <ImportProblems kind="plan" errors={check.errors} />}

      {plan && sum && (
        <div className="grid gap-4 rounded-[18px] bg-sheet p-5 shadow-[0_5px_0_var(--wood-dark)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Heading level={3}>{`Ready to use: ${plan.name}`}</Heading>
              <Text variant="muted">{`${formatLong(plan.starts_on)} → ${formatLong(plan.ends_on)}`}</Text>
            </div>
            <div className="min-w-[180px]">
              <DatePicker label="Plan start" value={plan.starts_on} onChange={() => {}} />
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-4">
            <Stat value={sum.span} label="days in all" />
            <Stat value={sum.days} label="planned days" />
            <Stat value={sum.tasks} label="tasks" />
            <Stat value={sum.milestones} label="milestones" />
          </div>
          {plan.milestones.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {plan.milestones.map((m) => (
                <Pill key={m.name + m.date} tone="amber">{`${m.name} · ${formatLong(m.date)}`}</Pill>
              ))}
            </div>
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
            <Button variant="primary" size="lg" loading={launch.pending} onClick={go}>
              Use this plan
            </Button>
            <Button variant="ghost" onClick={() => setText("")}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  const steps = (
    <div className="grid gap-5">
      <AiSteps
        giveTitle="Ask an AI to write it"
        giveText="Paste it into any AI chat. It asks about your goal, your dates and your free time, then writes the whole plan."
        prompt={() => planPrompt(startDate)}
        file={{
          label: "See an example file",
          onDownload: () => downloadExamplePlan(startDate),
        }}
        pasteTitle="Paste its reply back"
        pasteText="It is checked the moment it lands. Nothing is saved until you press Use this plan."
        value={text}
        onChange={setText}
        result={result}
      >
        <div className="max-w-[220px]">
          <DatePicker label="First day" value={startDate} onChange={(next) => next && setStartDate(next)} />
        </div>
      </AiSteps>

      {!plan && (
        <div className="flex flex-wrap items-center gap-3 min-[900px]:pl-[60px]">
          <Button variant="primary" size="lg" disabled>
            Use this plan
          </Button>
        </div>
      )}

      {process.env.NODE_ENV === "development" && (
        <div className="flex flex-wrap items-center gap-2.5 min-[900px]:pl-[60px]">
          <Pill tone="amber">DEV</Pill>
          <Button
            size="sm"
            variant="ghost"
            loading={sample.pending}
            onClick={async () => {
              if (await sample.run({ today: today ?? todayIST() })) onLaunched?.("Sample plan");
            }}
          >
            Skip all this: load the sample plan
          </Button>
        </div>
      )}
    </div>
  );

  if (embedded) return steps;

  return (
    <section className="grid max-w-[860px] gap-7 py-6">
      <div className="grid justify-items-start gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" icon={<IconChevronLeft />} onClick={onBack}>
            Back
          </Button>
        )}
        <Heading level={1} className="text-on-sky!">
          Make a new plan
        </Heading>
        <Text className="max-w-[60ch] text-on-sky-2!">
          Orbit turns your plan into a day-by-day countdown: tasks to tick, questions to practise and a sky that fills
          up.
        </Text>
        {onSkip && (
          <Button variant="soft" size="sm" icon={<IconArrowRight />} onClick={onSkip}>
            Skip for now
          </Button>
        )}
      </div>

      <Tabs
        label="How to start"
        shape="sky"
        value={mode}
        onChange={setMode}
        tabs={[
          { value: "plan", label: "New plan" },
          { value: "progress", label: "Import progress" },
        ]}
      />

      {mode === "progress" ? (
        <div className="grid gap-4">
          <RestoreBackup />
          {hasPoints && (
            <section className="rounded-[22px] bg-sheet p-5">
              <Heading level={3}>Or roll back to a restore point</Heading>
              <RestorePoints />
            </section>
          )}
        </div>
      ) : (
        steps
      )}
    </section>
  );
}
