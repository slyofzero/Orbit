"use client";
// /practice/audit?mock=<id>: a mock looked through before taking it, every question without answers, nothing recorded
// (components/exam/MockAudit.tsx). The mock is in the address, so the page stays static.

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import { IconCompass } from "@/components/icons";
import { Button, EmptyState } from "@/components/ui";
import { MockAudit } from "@/components/exam/MockAudit";
import { MOCKS } from "@/components/exam/ExamIntro";

function Audit() {
  const mock = useSearchParams().get("mock");
  if (!mock) {
    return (
      <SkyPage title="Look through" section="practice" at={MOCKS} back={{ label: "Mock tests", href: MOCKS }}>
        <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
          <EmptyState
            icon={<IconCompass />}
            title="No mock test chosen"
            action={<Button href={MOCKS}>Back to Mock tests</Button>}
          >
            Open a mock test on the Mock tests page, then press **Look through it first**.
          </EmptyState>
        </div>
      </SkyPage>
    );
  }
  return <MockAudit key={mock} mockId={mock} />;
}

/** useSearchParams needs a Suspense boundary. */
export default function AuditPage() {
  return (
    <Suspense fallback={null}>
      <Audit />
    </Suspense>
  );
}
