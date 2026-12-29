"use client";
import { useState } from "react";
import { Calculator } from "@/components/calculator";
import { Button, Heading, Text } from "@/components/ui";
import { createCalculator } from "@/lib/calcKeys";

/** Side-by-side preview of both calculator looks, docked in place for /dev/components. */
export function CalculatorDemo() {
  const [examCalc] = useState(() => createCalculator());
  const [rooftopCalc] = useState(() => createCalculator());
  const [showExam, setShowExam] = useState(true);
  const [showRooftop, setShowRooftop] = useState(true);

  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <Heading level={2}>Calculator</Heading>
        <Text variant="muted">
          Both looks share the same key engine (`lib/calcKeys.ts`) and keep their sum when closed and reopened.
        </Text>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="grid min-w-0 gap-2 max-sm:w-full">
          <Text variant="caption">Exam look</Text>
          {showExam ? (
            <Calculator look="exam" docked calculator={examCalc} onClose={() => setShowExam(false)} />
          ) : (
            <Button size="sm" onClick={() => setShowExam(true)}>
              Reopen exam calculator
            </Button>
          )}
        </div>

        <div className="grid min-w-0 gap-2 max-sm:w-full">
          <Text variant="caption">Rooftop look</Text>
          {showRooftop ? (
            <Calculator look="rooftop" docked calculator={rooftopCalc} onClose={() => setShowRooftop(false)} />
          ) : (
            <Button size="sm" onClick={() => setShowRooftop(true)}>
              Reopen rooftop calculator
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
