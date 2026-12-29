"use client";
// /focus: the rooftop Focus room (components/focus/FocusPage.tsx). Works with or without a plan.

import { Suspense } from "react";
import { FocusPage } from "@/components/focus/FocusPage";

export default function Focus() {
  return (
    <Suspense fallback={null}>
      <FocusPage />
    </Suspense>
  );
}
