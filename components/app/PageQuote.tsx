"use client";
// The slim quote banner of the dashboard, Planner and Practice headers. Which quote: components/utils/useQuote.ts.

import { QuoteBanner } from "@/components/ui";
import { useQuote } from "@/components/utils/useQuote";

export function PageQuote({ className }: { className?: string }) {
  const { quote, next } = useQuote();
  if (!quote) return null;
  return (
    <div className={className}>
      <QuoteBanner size="sm" quote={quote} onNext={next} />
    </div>
  );
}
