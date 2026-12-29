"use client";
// The first visit (/?start=choose|plan|backup|hub|practise): open sky above with "Let's set up your rooftop",
// four drawn choices standing on the rolling hills, and the picked choice's steps underneath in the green field.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLaunch } from "@/components/app/Launch";
import { RooftopLogo } from "@/components/brand/RooftopLogo";
import { PlanOnboarding } from "@/components/dashboard/PlanOnboarding";
import { RestoreBackup } from "@/components/dashboard/RestoreBackup";
import { PracticeOnboarding } from "@/components/practice/PracticeOnboarding";
import { RestorePoints } from "@/components/settings/RestorePoints";
import { Button, Heading, Link, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { FirstVisitHills, StartChoiceArt, type StartChoiceKey } from "@/components/welcome/FirstVisitArt";
import { useMutation, useQuery } from "@/lib/db/client";
import { useTheme } from "@/lib/global";

const CHOICES: { key: StartChoiceKey; title: string; line: string }[] = [
  {
    key: "plan",
    title: "Make a new plan",
    line: "Tell an AI chat about your exam and paste back the plan it writes.",
  },
  {
    key: "backup",
    title: "Bring my backup",
    line: "You used Orbit before and have a file saved from it.",
  },
  {
    key: "hub",
    title: "Pick a ready-made plan",
    line: "Choose one from the Hub, by exam and pace.",
  },
  {
    key: "practise",
    title: "Just practise",
    line: "Start with questions. You can add a plan any day.",
  },
];

function parseStart(raw: string | null): StartChoiceKey | null {
  if (raw === "plan" || raw === "backup" || raw === "hub" || raw === "practise") return raw;
  return null;
}

export function FirstVisit() {
  const router = useRouter();
  const params = useSearchParams();
  const { start } = useLaunch();
  const { isDark } = useTheme();
  const hasPlan = useQuery("setup.status").data?.hasPlan === true;
  const points = useQuery("restore.list").data;
  const hasPoints = !!points && (points.points.length > 0 || !!points.latest);
  const setSetting = useMutation("settings.set");

  const [width, setWidth] = useState(1440);
  const headingRef = useRef<HTMLDivElement>(null);
  const active = parseStart(params.get("start"));

  useEffect(() => {
    if (hasPlan) router.replace("/today");
  }, [hasPlan, router]);

  useEffect(() => {
    const sync = () => setWidth(Math.max(360, window.innerWidth));
    sync();
    window.addEventListener("resize", sync, { passive: true });
    return () => window.removeEventListener("resize", sync);
  }, []);

  const openWithoutPlan = async (target: "/hub" | "/practice" | "/today") => {
    await setSetting.run({ key: "setup_skipped", value: "1" });
    router.push(target);
  };

  const selectChoice = (key: StartChoiceKey) => {
    if (key === "hub") {
      void openWithoutPlan("/hub");
      return;
    }
    router.replace(`/?start=${key}`, { scroll: false });
    window.requestAnimationFrame(() => {
      headingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const fieldStyle = (
    isDark ? { "--fv-earth": "#241c40", "--fv-turf": "#6b5a96" } : { "--fv-earth": "#f3f0cf", "--fv-turf": "#7ea06a" }
  ) as CSSProperties;

  const activeInfo = CHOICES.find((choice) => choice.key === active);

  return (
    <div style={fieldStyle} className="relative flex min-h-screen w-full flex-col overflow-x-clip">
      {/* Subtle brand link at top left */}
      <div className="fixed top-3.5 left-4 z-30 text-on-sky">
        <Link href="/" variant="subtle" className="text-on-sky hover:text-on-sky hover:no-underline hover:opacity-85">
          <RooftopLogo />
        </Link>
      </div>

      {/* Sky header */}
      <header className="mx-auto w-[min(760px,calc(100%-48px))] pt-[clamp(84px,15vh,140px)] text-center max-[899px]:mx-[18px] max-[899px]:w-auto max-[899px]:pt-[78px] max-[899px]:text-left">
        <Heading level={1} className="text-[40px]! leading-[1.15]! text-on-sky! max-[899px]:text-[28px]!">
          Let&apos;s set up your rooftop
        </Heading>
        <Text className="mt-2.5 text-[16px] text-on-sky-2!">
          Orbit turns a plan into one day at a time: tasks to tick, questions to practise, and a sky that fills up. It
          works for any exam. How would you like to start?
        </Text>
      </header>

      {/* Four drawn choices standing on the hills */}
      <div className="relative z-10 mx-auto mt-auto grid w-[min(1040px,calc(100%-200px))] grid-cols-4 gap-5 pt-10 max-[899px]:order-2 max-[899px]:mx-0 max-[899px]:-mt-px max-[899px]:w-full max-[899px]:grid-cols-1 max-[899px]:gap-1 max-[899px]:bg-[var(--fv-earth)] max-[899px]:px-[18px] max-[899px]:pt-2.5">
        {CHOICES.map((choice) => {
          const isCurrent = active === choice.key;
          return (
            <button
              key={choice.key}
              type="button"
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => selectChoice(choice.key)}
              className="group relative grid cursor-pointer justify-items-center rounded-[14px] p-0 text-center focus-visible:outline-none max-[899px]:grid-cols-[78px_minmax(0,1fr)] max-[899px]:items-center max-[899px]:justify-items-start max-[899px]:gap-4 max-[899px]:py-2 max-[899px]:text-left"
            >
              <span
                className={cx(
                  "block w-[min(150px,100%)] origin-bottom transition-transform duration-200 max-[899px]:w-[78px]",
                  isCurrent
                    ? "scale-110 [filter:drop-shadow(0_0_16px_#ffc95e99)]"
                    : "group-hover:scale-[1.07] group-focus-visible:scale-[1.07]",
                )}
              >
                <StartChoiceArt kind={choice.key} />
              </span>
              <span className="block min-h-[136px] pt-[34px] max-[899px]:min-h-0 max-[899px]:pt-0">
                <span
                  className={cx(
                    "block font-display text-lg leading-tight font-semibold text-ink underline-offset-[6px]",
                    isCurrent
                      ? "underline decoration-[var(--glow)] decoration-[3px]"
                      : "group-hover:underline group-hover:decoration-[var(--glow)] group-hover:decoration-[3px] group-focus-visible:underline group-focus-visible:decoration-[var(--glow)] group-focus-visible:decoration-[3px]",
                  )}
                >
                  {choice.title}
                </span>
                <span className="mt-1.5 block text-sm leading-snug text-gray">{choice.line}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Rolling hill divider */}
      <div className="pointer-events-none relative -mt-[168px] w-full shrink-0 max-[899px]:order-1 max-[899px]:mt-12">
        <FirstVisitHills width={width} />
      </div>

      {/* Green / indigo ground below the ridge */}
      <div
        className={cx(
          "relative -mt-px w-full bg-[var(--fv-earth)] px-6 text-ink max-[899px]:order-3 max-[899px]:px-[18px]",
          active
            ? "min-h-[calc(100vh-40px)] flex-1 pt-[112px] pb-28 max-[899px]:pt-4 max-[899px]:pb-12"
            : "h-[148px] shrink-0 pt-0 pb-0 max-[899px]:h-16",
        )}
      >
        {active && activeInfo && (
          <section
            ref={headingRef}
            aria-label={activeInfo.title}
            className="mx-auto mt-6 w-[min(860px,100%)] scroll-mt-10"
          >
            <Heading level={2} className="mb-4 text-[28px]! leading-[1.12]! text-ink">
              {activeInfo.title}
            </Heading>

            {active === "plan" && (
              <PlanOnboarding
                embedded
                onLaunched={(name) => {
                  start(name);
                  router.push("/today");
                }}
              />
            )}

            {active === "backup" && (
              <div className="grid gap-4">
                <RestoreBackup />
                {hasPoints && (
                  <section className="rounded-[22px] bg-sheet p-5">
                    <Heading level={3}>Or roll back to a restore point</Heading>
                    <RestorePoints />
                  </section>
                )}
              </div>
            )}

            {active === "hub" && (
              <div className="grid justify-items-start gap-4">
                <Text variant="muted">
                  Ready-made plans for different exams and paces. You can change anything after you pick one.
                </Text>
                <Button variant="primary" size="lg" onClick={() => void openWithoutPlan("/hub")}>
                  Open the Hub
                </Button>
              </div>
            )}

            {active === "practise" && (
              <div className="grid gap-5">
                <Text variant="muted">
                  Add your own questions right here, pick a pack from the Hub, or open the shelf empty and add them
                  later.
                </Text>
                <div className="flex flex-wrap gap-3">
                  <Button variant="primary" size="lg" onClick={() => void openWithoutPlan("/hub")}>
                    Pick from the Hub
                  </Button>
                  <Button variant="soft" size="lg" onClick={() => void openWithoutPlan("/practice")}>
                    Start empty
                  </Button>
                </div>
                <PracticeOnboarding kind="topics" embedded onLoaded={() => void openWithoutPlan("/practice")} />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
