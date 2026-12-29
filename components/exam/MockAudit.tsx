"use client";
// A mock looked through before taking it (/practice/audit?mock=<id>): every section and question in exam
// order on one scrollable page, without answers, so rendering slips show up before a real attempt.
// Nothing is recorded: no attempt, no timer, no stats. Edit opens the editor in place (EditQuestionHost).

import { useEffect, useRef, useState } from "react";
import { SkyHeading } from "@/components/app/SkyHeading";
import { SkyPage } from "@/components/app/SkyPage";
import { AuditCard } from "@/components/exam/AuditCard";
import { MOCKS, mockIntroHref } from "@/components/exam/ExamIntro";
import { EditQuestionHost } from "@/components/manage/EditQuestionHost";
import { useEditQuestion } from "@/components/question/editContext";
import { IconSearch } from "@/components/icons";
import { Button, EmptyState, Loading, Text } from "@/components/ui";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useQuery } from "@/lib/db/client";
import { usePageDetail } from "@/lib/global";

const TOP_LINE = 140;
const SETTLE_MS = 150;
export const mockEditHref = (mockId: string) => `/practice/pack?tab=mock-tests&mock=${encodeURIComponent(mockId)}`;

export function MockAudit({ mockId }: { mockId: string }) {
  return (
    <EditQuestionHost>
      <Audit mockId={mockId} />
    </EditQuestionHost>
  );
}

function Audit({ mockId }: { mockId: string }) {
  const { data } = useQuery("mock.audit", { mockId });
  usePageDetail(data?.mock?.name);
  const edit = useEditQuestion();
  const [current, setCurrent] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const jumping = useRef<number | null>(null);
  const total = data?.items.length ?? 0;

  useEffect(() => {
    if (!total) return;
    let frame = 0;
    const onScroll = () => {
      if (jumping.current !== null) {
        window.clearTimeout(jumping.current);
        jumping.current = window.setTimeout(() => (jumping.current = null), SETTLE_MS);
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let k = 0;
        refs.current.forEach((el, i) => {
          if (el && el.getBoundingClientRect().top <= TOP_LINE) k = i;
        });
        setCurrent(k);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      if (jumping.current !== null) window.clearTimeout(jumping.current);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [total]);

  const jump = (i: number) => {
    setCurrent(i);
    if (jumping.current !== null) window.clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => (jumping.current = null), SETTLE_MS);
    refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useArrowNav(
    current > 0 ? () => jump(current - 1) : undefined,
    current < total - 1 ? () => jump(current + 1) : undefined,
  );

  if (!data) {
    return (
      <SkyPage title="Look through" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
        <Loading label="Loading the mock test…" />
      </SkyPage>
    );
  }
  if (!data.mock) {
    return (
      <SkyPage title="Look through" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
        <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
          <EmptyState
            icon={<IconSearch />}
            title="That mock test isn't here"
            action={<Button href={MOCKS}>Back to Mock tests</Button>}
          >
            It may have been deleted.
          </EmptyState>
        </div>
      </SkyPage>
    );
  }

  const { mock, sections, items } = data;

  return (
    <SkyPage
      title={`Look through ${mock.name}`}
      sub="Nothing here is recorded. No timer runs and the answers stay hidden."
      section="practice"
      at={MOCKS}
      back={{ label: "Done", href: mockIntroHref(mock.id) }}
    >
      {items.length === 0 && (
        <Text className="text-on-sky-2!">This mock test has no questions yet. Add some in the question pack.</Text>
      )}
      <div className="grid gap-3">
        {items.map((x, i) => (
          <div
            key={x.question.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="scroll-mt-24 max-[899px]:scroll-mt-32"
          >
            {(i === 0 || items[i - 1].section !== x.section) && (
              <SkyHeading>{sections[x.section]?.name ?? "Questions"}</SkyHeading>
            )}
            <AuditCard
              question={x.question}
              detail={x.detail}
              number={i + 1}
              onEdit={edit ? () => edit(x.question.id) : undefined}
            />
          </div>
        ))}
      </div>
    </SkyPage>
  );
}
