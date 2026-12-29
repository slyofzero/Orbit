"use client";
// Preview card for "Edit mock tests with JSON" (MockEditDialog): shows what changes per mock test
// and per question before anything is saved.

import { Callout, Checkbox, Disclosure, Pill, Text } from "@/components/ui";
import type { ResultOf } from "@/lib/db/queries";

type Check = ResultOf<"mockEdit.check">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function MockEditPreview({
  check,
  deleteLeftover,
  setDeleteLeftover,
}: {
  check: Extract<Check, { ok: true }>;
  deleteLeftover: boolean;
  setDeleteLeftover: (on: boolean) => void;
}) {
  const s = check.summary;
  const line =
    [
      s.editedTotal ? plural(s.editedTotal, "question changes", "questions change") : "",
      s.unchanged ? `${s.unchanged} unchanged` : "",
      s.added ? plural(s.added, "new question") : "",
      s.reused ? `${s.reused} already in your bank` : "",
      s.merged.length ? `${s.merged.length} merged` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "No question changes";

  return (
    <div className="grid gap-3.5 rounded-[14px] border border-line bg-sheet-2 p-4 shadow-[inset_3px_0_0_var(--green)]">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="green">Ready to apply</Pill>
        <Text as="span" variant="muted">
          {line}
        </Text>
      </div>

      <div className="grid gap-2">
        {s.mocks.map((m, i) => (
          <div
            key={m.id ?? `new-${i}`}
            className="grid gap-1.5 rounded-[11px] border border-line-2 bg-sheet px-3.5 py-2.5"
          >
            <Text as="span" className="min-w-0 font-semibold">
              {m.name}
            </Text>
            <span className="flex flex-wrap gap-1.5">
              <Pill tone="neutral">{plural(m.questions, "question")}</Pill>
              {m.edited > 0 && <Pill tone="accent">{`${m.edited} changed`}</Pill>}
              {m.added > 0 && <Pill tone="green">{`+${m.added} added`}</Pill>}
              {m.dropped > 0 && <Pill tone="red">{`−${m.dropped} taken out`}</Pill>}
            </span>
            {m.changes.length > 0 && <Text variant="small">{m.changes.join(" · ")}</Text>}
          </div>
        ))}
      </div>

      {s.edited.length > 0 && (
        <Disclosure title={`Which fields change (${plural(s.editedTotal, "question")})`}>
          <ul className="m-0 grid max-h-64 gap-1 overflow-auto pl-5">
            {s.edited.map((e) => (
              <li key={e.id}>
                <Text as="span" variant="small">{`\`${e.id}\`: ${e.fields.join(", ")}`}</Text>
              </li>
            ))}
            {s.editedTotal > s.edited.length && (
              <li>
                <Text as="span" variant="hint">{`…and ${s.editedTotal - s.edited.length} more.`}</Text>
              </li>
            )}
          </ul>
        </Disclosure>
      )}

      {s.merged.length > 0 && (
        <Callout
          tone="info"
          title={`${plural(s.merged.length, "repeated question becomes one", "repeated questions become one each")}`}
        >
          <Text variant="small">
            After this edit these copies are word for word the same, so each pair is kept once. The copy on the left
            goes: its mocks use the one on the right, and its past answers, plan links and bookmark move there. The one
            on the right keeps its own explanation, tags and marks.
          </Text>
          <ul className="m-0 mt-1.5 grid max-h-48 gap-1 overflow-auto pl-5">
            {s.merged.map((m) => (
              <li key={m.drop}>
                <Text as="span" variant="small">
                  {`\`${m.drop}\` → \`${m.keep}\`${m.mocks.length ? ` (used in ${m.mocks.map((n) => `"${n}"`).join(", ")})` : ""}`}
                </Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}

      {s.removed > 0 && (
        <Callout
          tone={deleteLeftover ? "caution" : "info"}
          title={
            deleteLeftover
              ? `${plural(s.removed, "mock-only question")} will be deleted`
              : `${plural(s.removed, "mock-only question moves", "mock-only questions move")} to Practice`
          }
        >
          <Text variant="small">
            {deleteLeftover
              ? `${s.removed === 1 ? "It leaves" : "They leave"} every mock test. Any with past answers are kept in your stats (retired, not shown anywhere). Use **Download JSON** first if you might want them back.`
              : `${s.removed === 1 ? "It leaves" : "They leave"} every mock test, so ${s.removed === 1 ? "it moves" : "they move"} to the Practice bank with ${s.removed === 1 ? "its" : "their"} answers and stats.`}
          </Text>
          <div className="mt-2">
            <Checkbox checked={deleteLeftover} onChange={setDeleteLeftover} label="Delete them instead" />
          </div>
        </Callout>
      )}

      {check.warnings.length > 0 && (
        <Callout tone="info" title="Check before you apply">
          <ul className="m-0 grid gap-1 pl-5">
            {check.warnings.map((w) => (
              <li key={w}>
                <Text as="span">{w}</Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}
    </div>
  );
}
