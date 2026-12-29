"use client";
// /exam?mock=<id>: what a mock test holds and its rules, before it starts (components/exam/ExamIntro.tsx).
// /exam?attempt=<id>: the exam screen of a test in progress (components/exam/ExamScreen.tsx).

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import { ExamIntro, MOCKS } from "@/components/exam/ExamIntro";
import { ExamScreen } from "@/components/exam/ExamScreen";
import { IconCompass } from "@/components/icons";
import { Button, EmptyState } from "@/components/ui";

function Exam() {
  const q = useSearchParams();
  const attempt = q.get("attempt");
  const mock = q.get("mock");
  if (attempt) return <ExamScreen key={attempt} attemptId={attempt} />;
  if (mock) return <ExamIntro key={mock} mockId={mock} />;
  return (
    <SkyPage title="Mock tests" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
      <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
        <EmptyState
          icon={<IconCompass />}
          title="No test chosen"
          action={<Button href={MOCKS}>Back to Mock tests</Button>}
        >
          Pick a test on the Mock tests page to start.
        </EmptyState>
      </div>
    </SkyPage>
  );
}

/** useSearchParams needs a Suspense boundary. */
export default function ExamPage() {
  return (
    <Suspense fallback={null}>
      <Exam />
    </Suspense>
  );
}
