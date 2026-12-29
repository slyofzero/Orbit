"use client";
// /: the welcome screen. /?start=choose|plan|backup|hub|practise: the first visit's choices, on the same page.

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HomePage } from "@/components/home";
import { FirstVisit } from "@/components/welcome/FirstVisit";

function Welcome() {
  return useSearchParams().get("start") ? <FirstVisit /> : <HomePage />;
}

/** useSearchParams needs a Suspense boundary. */
export default function WelcomePage() {
  return (
    <Suspense fallback={null}>
      <Welcome />
    </Suspense>
  );
}
