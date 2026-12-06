"use client";
// A date's Mistake log, under its "Practise these questions" (dashboard agenda and planner): the day's questions that
// are still wrong, and those of earlier days set to come back on it. "Revisit" picks the later date this
// day's own mistakes show up on again (3 days later unless changed); an earlier day's date is changed in that day's
// log. A question on several days has one date: each of those logs shows it and can change it. Shows nothing when there
// are none. Rules: docs/PLANS.md §2b.

import { Button, Dropdown, Text } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatLong, type IsoDate } from "@/lib/dates";
import { REVISIT_OFF, revisitOptions, revisitSplit } from "@/lib/mistakes";

const HELP =
  "On the date you pick, these questions show up in that day's Mistake log. A question leaves the log once you get it right. If a question is on several days, its date changes on all of them. Revisiting doesn't change a day's progress or your streak.";

export function MistakeLog({ date, today }: { date: IsoDate; today: IsoDate }) {
  const { data: groups } = useQuery("mistakes.day", { date });
  const { run: setRevisit } = useMutation("mistakes.revisit");
  if (!groups?.length) return null;
  const own = groups.find((g) => g.on_date === date); // the only ones whose Revisit is set here
  const same = own?.revisits.length === 1 ? own.revisits[0] : null; // null: they come back on different dates
  return (
    <div className="mt-3 rounded-[16px] border border-line bg-sheet-2 px-4 py-3.5">
      <Text as="div" className="font-bold">
        Mistake log
      </Text>
      <div className="mt-1.5 grid gap-1">
        {groups.map((g) => (
          <Text key={g.day_id} variant="small">
            {g === own
              ? `**${g.wrong}** still wrong from this day`
              : `**${g.wrong}** to revisit from ${formatLong(g.on_date)}`}
          </Text>
        ))}
      </div>
      {own && (
        <div className="mt-2.5 max-w-[260px]">
          <Dropdown
            label="Revisit this day's mistakes"
            help={HELP}
            size="sm"
            options={revisitOptions(own.on_date, today, same?.on ?? null)}
            value={same ? (same.on ?? REVISIT_OFF) : null}
            placeholder="Different dates"
            hint={same ? undefined : revisitSplit(own.revisits)}
            onChange={(v) => void setRevisit({ dayId: own.day_id, on: v === REVISIT_OFF ? null : v })}
          />
        </div>
      )}
      <Button variant="soft" className="mt-3" href={`/practice/day?date=${date}&mistakes=1`}>
        Practise mistakes
      </Button>
    </div>
  );
}
