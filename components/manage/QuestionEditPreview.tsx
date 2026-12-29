"use client";
// Preview card for "Edit questions with JSON" (QuestionEditDialog): shows what the uploaded/pasted file
// will add, change, suspend, restore, bookmark, merge or delete before anything is saved.

import { Callout, Code, Disclosure, Pill, Text } from "@/components/ui";
import type { ResultOf } from "@/lib/db/queries";

type Check = ResultOf<"questionEdit.check">;
type Summary = Extract<Check, { ok: true }>["summary"];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const GROUPS: { key: keyof Summary["groups"]; label: string; count: (s: Summary) => number }[] = [
  { key: "changed", label: "Changed", count: (s) => s.changed },
  { key: "suspended", label: "Suspended", count: (s) => s.suspended },
  { key: "restored", label: "Brought back", count: (s) => s.restored },
  { key: "bookmarked", label: "Bookmarked", count: (s) => s.bookmarked },
  { key: "unbookmarked", label: "Bookmark removed", count: (s) => s.unbookmarked },
  { key: "deleted", label: "Deleted", count: (s) => s.deleted },
];

export function QuestionEditPreview({ check }: { check: Extract<Check, { ok: true }> }) {
  const s = check.summary;
  const line = [
    s.added ? `${s.added} added` : "",
    s.changed ? `${s.changed} changed` : "",
    s.unchanged ? `${s.unchanged} unchanged` : "",
    s.merged.length ? `${s.merged.length} merged` : "",
    s.suspended ? `${s.suspended} suspended` : "",
    s.restored ? `${s.restored} brought back` : "",
    s.bookmarked ? `${s.bookmarked} bookmarked` : "",
    s.unbookmarked ? `${s.unbookmarked} bookmark${s.unbookmarked === 1 ? "" : "s"} removed` : "",
    s.deleted ? `${s.deleted} deleted` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid gap-3.5 rounded-[14px] border border-line bg-sheet-2 p-4 shadow-[inset_3px_0_0_var(--green)]">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="green">Ready to apply</Pill>
        <Text as="span" variant="muted">
          {line}
        </Text>
      </div>

      {s.addedList.length > 0 && (
        <Disclosure title={`Added (${s.added})`} defaultOpen>
          <ul className="m-0 grid max-h-48 gap-1 overflow-auto pl-5">
            {s.addedList.map((a) => (
              <li key={a.where}>
                <Text as="span" variant="small">{`\`${a.where}\` ${a.label}`}</Text>
              </li>
            ))}
            {s.added > s.addedList.length && (
              <li className="list-none">
                <Text as="span" variant="hint">{`…and ${s.added - s.addedList.length} more.`}</Text>
              </li>
            )}
          </ul>
        </Disclosure>
      )}

      {GROUPS.map(({ key, label, count }) =>
        s.groups[key].length ? (
          <Disclosure key={key} title={`${label} (${count(s)})`} defaultOpen>
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-auto">
              {s.groups[key].map((id) => (
                <Code key={id}>{id}</Code>
              ))}
              {count(s) > s.groups[key].length && (
                <Text as="span" variant="hint">{`…and ${count(s) - s.groups[key].length} more.`}</Text>
              )}
            </div>
          </Disclosure>
        ) : null,
      )}

      {s.merged.length > 0 && (
        <Callout
          tone="info"
          title={`${plural(s.merged.length, "repeated question becomes one", "repeated questions become one each")}`}
        >
          <Text variant="small">
            After this edit these copies are word for word the same, so each pair is kept once. The copy on the left
            goes: its past answers, plan links, bookmark and mock slots move to the one on the right, which keeps its
            own explanation, tags and marks.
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
