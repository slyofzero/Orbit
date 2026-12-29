"use client";
// Before a mock (/exam?mock=<id>): what the test holds, sections, how it works, legend,
// full-screen rule, and "I have read…". Look through opens /practice/audit?mock=<id>. Starting creates
// the attempt (`mock.start`) and opens /exam?attempt=<id>.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SkyHeading } from "@/components/app/SkyHeading";
import { SkyPage } from "@/components/app/SkyPage";
import { enterFullScreen, exitFullScreen } from "@/components/exam/fullScreen";
import { IconSearch } from "@/components/icons";
import { Button, Callout, Checkbox, EmptyState, Loading, Rich, Text } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { usePageDetail } from "@/lib/global";

export const MOCKS = "/practice/mocks";
export const mockIntroHref = (mockId: string) => `/exam?mock=${encodeURIComponent(mockId)}`;
export const mockAuditHref = (mockId: string) => `/practice/audit?mock=${encodeURIComponent(mockId)}`;

const num = (n: number) => String(Math.round(n * 100) / 100);
const duration = (minutes: number) => (minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);

const LEGEND = [
  { label: "Not visited", cls: "rounded-[3px] border border-[#9aa6b5] bg-white" },
  { label: "Not answered", cls: "rounded-[3px_3px_17px_17px] bg-[#b8391f]" },
  { label: "Answered", cls: "rounded-[17px_17px_3px_3px] bg-[#23803c]" },
  { label: "Marked for review", cls: "rounded-full bg-[#6a3fa0]" },
  { label: "Answered and marked", cls: "rounded-full bg-[#6a3fa0]", dot: true },
];

const SECTION_ROW =
  "grid min-h-[42px] grid-cols-[45.8fr_31.6fr_21.6fr] items-center gap-0 px-3 py-2 max-[899px]:grid-cols-[2fr_1fr_1fr]";

export function ExamIntro({ mockId }: { mockId: string }) {
  const router = useRouter();
  const { data } = useQuery("mock.intro", { mockId });
  usePageDetail(data?.mock?.name);
  const start = useMutation("mock.start");
  const [agree, setAgree] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!data) {
    return (
      <SkyPage title="Mock test" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
        <Loading label="Loading the mock test…" />
      </SkyPage>
    );
  }
  if (!data.mock) {
    return (
      <SkyPage title="Mock test" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
        <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
          <EmptyState
            icon={<IconSearch />}
            title="That mock isn't here"
            action={<Button href={MOCKS}>Back to Mock tests</Button>}
          >
            It may have been removed. Pick another one on the Mock tests page.
          </EmptyState>
        </div>
      </SkyPage>
    );
  }

  const mock = data.mock;
  const begin = async () => {
    setProblem(null);
    if (mock.full_screen) {
      const err = await enterFullScreen();
      if (err) return setProblem(err);
    }
    const id = await start.run({ mockId: mock.id });
    if (!id) return exitFullScreen();
    router.replace(`/exam?attempt=${encodeURIComponent(id)}`);
  };

  return (
    <SkyPage
      title={mock.name}
      sub={`${data.questions} question${data.questions === 1 ? "" : "s"}, ${num(data.marks)} marks, ${duration(mock.minutes)}`}
      section="practice"
      at={MOCKS}
      back={{ label: "Mock tests", href: MOCKS }}
    >
      <div>
        {data.open && (
          <Callout tone="warn" title="Another test is in progress">
            {`**${data.open.name}** hasn't been finished. Finish it or quit it first.`}
            <div className="mt-2.5">
              <Button variant="primary" href={`/exam?attempt=${encodeURIComponent(data.open.id)}`}>
                Go to that test
              </Button>
            </div>
          </Callout>
        )}

        {mock.instructions && <Rich text={mock.instructions} block className="text-base leading-[1.6] text-on-sky" />}

        {data.sections.length > 0 && (
          <div role="table" aria-label="Sections" className="mt-3 text-sm">
            <div role="row" className={`${SECTION_ROW} text-gray`}>
              <span role="columnheader">Section</span>
              <span role="columnheader">Questions</span>
              <span role="columnheader">Marks</span>
            </div>
            {data.sections.map((section) => (
              <div
                key={section.name}
                role="row"
                className={`${SECTION_ROW} mb-1.5 rounded-[11px] bg-sheet-2 text-ink shadow-[inset_5px_0_0_#77496c]`}
              >
                <span role="cell" className="break-words">
                  <Rich text={section.name} />
                </span>
                <span role="cell">{section.questions}</span>
                <span role="cell">{num(section.marks)}</span>
              </div>
            ))}
          </div>
        )}

        <section>
          <SkyHeading>How it works</SkyHeading>
          <ul className="grid list-disc gap-1.5 pl-5 font-body text-base leading-[1.5] text-on-sky">
            <li>
              The timer counts down and never pauses, not even if you leave the page. At zero, the test is submitted for
              you.
            </li>
            <li>
              Your answer is saved only with <strong>Save and next</strong> or <strong>Mark for review and next</strong>
              .
            </li>
            <li>Answered and marked questions are still marked.</li>
            {mock.full_screen && (
              <li>
                It runs in full screen. Leave it twice (Escape, another tab or another window) and the test fails.
              </li>
            )}
          </ul>
          {data.code > 0 && (
            <Text variant="small" className="text-on-sky-2!">
              {`${data.code} code question${data.code === 1 ? " is" : "s are"} in this test. Code can't be marked automatically, so ${data.code === 1 ? "it is" : "they are"} left out of the score; you'll see your code in the review.`}
            </Text>
          )}
        </section>

        <ul
          className="my-3 grid list-none grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2 p-0"
          aria-label="Palette legend"
        >
          {LEGEND.map((item) => (
            <li key={item.label} className="flex items-center gap-2 font-body text-sm text-on-sky">
              <span className={`relative inline-block h-[34px] w-[38px] shrink-0 ${item.cls}`} aria-hidden="true">
                {item.dot && (
                  <span className="absolute right-0 bottom-0 size-4 rounded-full border-2 border-white bg-[#23a34a]" />
                )}
              </span>
              <span>{item.label}</span>
            </li>
          ))}
        </ul>

        {problem && (
          <Callout tone="warn" title="Couldn't start">
            {problem}
          </Callout>
        )}

        <div className="text-on-sky [&_label]:text-on-sky">
          <Checkbox
            checked={agree}
            onChange={setAgree}
            label={
              mock.full_screen
                ? "I have read the instructions and the full-screen rule."
                : "I have read the instructions."
            }
          />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={!agree || !!data.open || data.questions === 0}
            loading={start.pending}
            onClick={begin}
          >
            {mock.full_screen ? "Start in full screen" : "Start"}
          </Button>
          {data.can_look && (
            <Button variant="soft" href={mockAuditHref(mock.id)}>
              Look through it first
            </Button>
          )}
        </div>
      </div>
    </SkyPage>
  );
}
