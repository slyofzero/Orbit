"use client";
// /courses/teach/c/work: which assignments wait for marks, and where every student stands.

import { Button, Card, EmptyState, Heading, Link, Pill, Text, type PillTone } from "@/components/ui";
import { NavWork } from "@/components/navIcons";
import { CoursePage, useParam } from "@/components/courses/bits";
import { useCourseQuery } from "@/components/courses/CoursesProvider";
import { FeedbackButton } from "@/components/courses/Feedback";
import { OpenFiles } from "@/components/courses/OpenFiles";
import { dueText, fmtScore } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { todayIST } from "@/lib/dates";
import type { WorkState } from "@/lib/courses/logic";

export const STATE: Record<WorkState, { text: string; tone: PillTone }> = {
  missing: { text: "Nothing yet", tone: "neutral" },
  "to-mark": { text: "To mark", tone: "amber" },
  marked: { text: "Ready to return", tone: "blue" },
  changed: { text: "Changed, return again", tone: "blue" },
  returned: { text: "Returned", tone: "green" },
};

export function WorkPage() {
  const id = useParam("course");
  const { data, error } = useCourseQuery("work", { course: id });
  const online = !!data?.course.online_at;
  const cells = data?.students.flatMap((s) => Object.values(s.cells)) ?? [];
  const unsent = cells.filter((c) => c.state === "returned" && !c.sent).length;
  const returned = cells.some((c) => c.state === "returned");
  return (
    <CoursePage
      course={data?.course}
      error={error}
      title="Handed-in work"
      actions={
        !online &&
        returned && <FeedbackButton course={id} label="Save all feedback files" variant={unsent ? "primary" : "soft"} />
      }
      sub={
        !online && unsent
          ? `${plural(unsent, "returned assignment hasn't", "returned assignments haven't")} left this browser. Save the feedback files and send them.`
          : undefined
      }
    >
      {data && (
        <div className="grid gap-5">
          {!online && (
            <OpenFiles
              multiple
              title="Drop hand-in files here"
              description="As many at once as you like. Opening one twice changes nothing."
            />
          )}
          {!data.assignments.length ? (
            <EmptyState
              icon={<NavWork />}
              title="No assignment is shared yet"
              action={
                <Button variant="soft" href={to.content(id)}>
                  Go to Content
                </Button>
              }
            >
              Work shows up here once students have something to hand in.
            </EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5">
                {data.assignments.map((a) => (
                  <Card key={a.id} className="grid content-start gap-2">
                    <Heading level={3}>{a.name}</Heading>
                    <Text variant="hint">
                      {`${dueText(a.on_date, todayIST())} · ${a.handedIn} of ${data.students.length} handed in`}
                    </Text>
                    <span className="flex min-h-7 flex-wrap gap-1.5">
                      {a.toMark > 0 && <Pill tone="amber">{`${a.toMark} to mark`}</Pill>}
                      {a.toReturn > 0 && <Pill tone="blue">{`${a.toReturn} to return`}</Pill>}
                      {a.returned > 0 && <Pill tone="green">{`${a.returned} returned`}</Pill>}
                    </span>
                    <div>
                      <Button
                        size="sm"
                        variant={a.toMark || a.toReturn ? "primary" : "soft"}
                        disabled={!a.handedIn}
                        {...(a.handedIn ? { href: to.marking(id, a.id) } : {})}
                      >
                        {a.toMark ? "Mark" : a.toReturn ? "Look and return" : "Open"}
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
              {data.students.length ? (
                <Card title="Student by student">
                  <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Every student's work">
                    <ul className="m-0 min-w-fit list-none p-0">
                      {data.students.map((s) => (
                        <li
                          key={s.id}
                          className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-2 py-3 first:border-t-0"
                        >
                          <Text className="min-w-[150px] flex-[0_1_200px] font-bold">{s.name}</Text>
                          <span className="flex flex-1 flex-wrap gap-x-6 gap-y-2">
                            {data.assignments.map((a) => {
                              const c = s.cells[a.id];
                              const st = STATE[c.state];
                              return (
                                <span key={a.id} className="grid min-w-[150px] gap-1">
                                  {c.submission ? (
                                    <Link href={to.marking(id, a.id, s.id)} variant="subtle" className="text-[0.85rem]">
                                      {a.name}
                                    </Link>
                                  ) : (
                                    <Text as="span" variant="hint">
                                      {a.name}
                                    </Text>
                                  )}
                                  <span className="flex flex-wrap items-center gap-1.5">
                                    <Pill tone={st.tone}>{st.text}</Pill>
                                    {c.late && <Pill tone="red">Late</Pill>}
                                    {c.total !== null && !c.waiting && a.max > 0 && (
                                      <span className="text-[0.85rem] font-bold tabular-nums">
                                        {`${fmtScore(c.total)} / ${fmtScore(a.max)}`}
                                      </span>
                                    )}
                                  </span>
                                </span>
                              );
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </Card>
              ) : (
                <EmptyState icon={<NavWork />} title="Nobody has handed anything in yet">
                  {online
                    ? "Finished work arrives here by itself."
                    : "Ask your students for their hand-in files, then drop them above."}
                </EmptyState>
              )}
            </>
          )}
        </div>
      )}
    </CoursePage>
  );
}
