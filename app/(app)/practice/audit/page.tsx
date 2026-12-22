"use client";
// /practice/audit?mock=<id>: a mock looked through before taking it, every question with its answer, nothing recorded
// (components/exam/MockAudit.tsx). The mock is in the address, so the page stays static.

import { IconCompass } from "@/components/icons";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Page } from "@/components/app/Page";
import { Button, EmptyState } from "@/components/ui";
import { MockAudit } from "@/components/exam/MockAudit";
import { MOCKS } from "@/components/exam/ExamIntro";

function Audit() {
  const mock = useSearchParams().get("mock");
  if (!mock)
    return (
      <EmptyState
        icon={<IconCompass />}
        title="No mock test chosen"
        action={<Button href={MOCKS}>Back to Mocks</Button>}
      >
        Press Start on a mock on the Mocks tab, then **Look through**.
      </EmptyState>
    );
  return <MockAudit key={mock} mockId={mock} />;
}

/** useSearchParams needs a Suspense boundary. */
export default function AuditPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <Audit />
      </Suspense>
    </Page>
  );
}
