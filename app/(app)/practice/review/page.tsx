"use client";
// /practice/review?attempt=<id>: the review of a mock attempt (components/exam/AttemptReview.tsx).
// The attempt is in the address, so the page stays static.

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import { IconCompass } from "@/components/icons";
import { Button, EmptyState } from "@/components/ui";
import { AttemptReview } from "@/components/exam/AttemptReview";
import { MOCKS } from "@/components/exam/ExamIntro";

function Review() {
  const attempt = useSearchParams().get("attempt");
  if (!attempt) {
    return (
      <SkyPage
        title="Review"
        section="practice"
        at={MOCKS}
        back={{ label: "Mock tests", href: `${MOCKS}?mocks=history` }}
      >
        <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
          <EmptyState
            icon={<IconCompass />}
            title="No attempt chosen"
            action={<Button href={`${MOCKS}?mocks=history`}>Back to Mock tests</Button>}
          >
            Pick one in the history on the Mock tests page.
          </EmptyState>
        </div>
      </SkyPage>
    );
  }
  return <AttemptReview key={attempt} attemptId={attempt} />;
}

/** useSearchParams needs a Suspense boundary. */
export default function ReviewPage() {
  return (
    <Suspense fallback={null}>
      <Review />
    </Suspense>
  );
}
