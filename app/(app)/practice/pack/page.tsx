"use client";
// /practice/pack?tab=questions|mock-tests|topics|upload: the Question pack screen (components/manage/ManagePack.tsx).
// The section is in the address (useTab), so Back goes to the previous one.

import { Suspense } from "react";
import { ManagePack } from "@/components/manage/ManagePack";

/** useSearchParams (the tab) needs a Suspense boundary. */
export default function ManagePage() {
  return (
    <Suspense fallback={null}>
      <ManagePack />
    </Suspense>
  );
}
