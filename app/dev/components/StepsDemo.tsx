"use client";
import { useState } from "react";
import { AiSteps } from "@/components/ui/AiSteps";
import { Callout } from "@/components/ui/Callout";
import { Card, Heading, Text } from "@/components/ui";
import { ImportProblems } from "@/components/ui/ImportProblems";

const THREE_PROBLEMS = [
  'The "format" field should be "orbit-plan", but this file says "orbit-notes". Is it from another prompt?',
  "days[2].date: expected YYYY-MM-DD in IST, got 2026/13/45.",
  "days[4].tasks[0].title: cannot be empty. Provide a short, clear description for the task.",
];

const FORTY_PROBLEMS = Array.from({ length: 40 }, (_, index) => {
  if (index === 0) {
    return "questions[0].explanation: A very long unbreakable token to verify wrapping on narrow screens: supercalifragilisticexpialidocious_abcdefghijklmnopqrstuvwxyz_0123456789_0123456789_0123456789.";
  }
  return `questions[${index}].answer: Missing or invalid answer field for item #${index + 1} with formula $x_${index + 1}^2 + y_${index + 1}^2 = r^2$.`;
});

const SAMPLE_PROMPT = [
  "You are preparing a study plan JSON file for Orbit.",
  "Reply with ONLY valid JSON from the first { to the last }.",
  "",
  "Requirements:",
  "- Use dates formatted as YYYY-MM-DD.",
  "- Include concise titles and measurable daily targets.",
  "- Long line check: https://example.com/very/long/path/that/should/wrap/cleanly/inside/the/peek/box/without/causing/horizontal/overflow/on/narrow/screens",
].join("\n");

export function StepsDemo() {
  const [emptyValue, setEmptyValue] = useState("");
  const [goodValue, setGoodValue] = useState('{ "format": "orbit-plan", "days": [ { "date": "2026-12-29" } ] }');
  const [badThreeValue, setBadThreeValue] = useState('{ "format": "orbit-notes", "days": [] }');
  const [badFortyValue, setBadFortyValue] = useState('{ "format": "orbit-questions", "questions": [] }');
  const [downloadedCount, setDownloadedCount] = useState(0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={2}>AI steps & import problems</Heading>
        <Text variant="small" className="text-gray">
          Downloads triggered: {downloadedCount}
        </Text>
      </div>

      <Card
        title="Empty state & lazy prompt peek"
        subtitle="Open 'Peek at the prompt' to build and inspect the prompt text, or drop a file into Step 2."
      >
        <AiSteps
          giveText="Copy the prompt into any AI chat and include your own syllabus notes, e.g. $\sum_{i=1}^n x_i$."
          prompt={() => SAMPLE_PROMPT}
          file={{
            label: "Download JSON",
            onDownload: () => setDownloadedCount((count) => count + 1),
          }}
          hint="Tip: keep the structure unchanged when editing by hand."
          pasteText="Paste the AI chat reply below. Nothing is saved until you press Apply changes."
          value={emptyValue}
          onChange={setEmptyValue}
        />
      </Card>

      <Card
        title="Good reply with result line"
        subtitle="Shows a success callout in the live result area under Step 2."
      >
        <AiSteps
          giveText="Send the instructions and your topic list to any AI chat."
          prompt={() => SAMPLE_PROMPT}
          pasteText="It is checked the moment it lands. Nothing is saved until you press Apply changes."
          value={goodValue}
          onChange={setGoodValue}
          result={
            <Callout tone="success" title="Ready to apply">
              1 day checked with no problems found.
            </Callout>
          }
        />
      </Card>

      <Card title="Bad reply with 3 problems" subtitle="Compact ImportProblems list inside the live result area.">
        <AiSteps
          giveText="Ask the AI chat to return a valid JSON file matching the prompt."
          prompt={() => SAMPLE_PROMPT}
          pasteText="Fix every reported issue in the same chat and paste the updated reply back."
          value={badThreeValue}
          onChange={setBadThreeValue}
          result={<ImportProblems kind="plan" errors={THREE_PROBLEMS} fileName="study-plan.json" />}
        />
      </Card>

      <Card
        title="Bad reply with 40 problems"
        subtitle="Scrolls inside roughly 240px and wraps very long lines without pushing the copy button away."
      >
        <AiSteps
          giveText="Paste the prompt into your AI chat to generate or repair a question file."
          prompt={() => SAMPLE_PROMPT}
          pasteText="When there are many issues, the list scrolls in place."
          value={badFortyValue}
          onChange={setBadFortyValue}
          result={<ImportProblems kind="questions" errors={FORTY_PROBLEMS} fileName="topic-questions.json" />}
        />
      </Card>
    </div>
  );
}
