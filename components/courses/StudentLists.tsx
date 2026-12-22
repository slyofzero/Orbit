"use client";
// A course's lists as a student sees them: This week, Readings and Assignments.

import { useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  Dropdown,
  EmptyState,
  Heading,
  Link,
  Pill,
  Text,
  WeekDays,
  type DayMark,
} from "@/components/ui";
import { IconArrowRight, IconCheck } from "@/components/icons";
import { NavAssignments, NavReadings } from "@/components/navIcons";
import { CoursePage, KindIcon, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { HandinButton } from "@/components/courses/Handin";
import { OpenFileButton } from "@/components/courses/OpenFiles";
import { dueText, fmtScore, hostOf, mondayOf, nearest, sizeText, standing, weeksOf } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { addDays, formatLong, formatRange, formatShort, todayIST, type IsoDate } from "@/lib/dates";
import { playerTime } from "@/lib/video";
import type { CourseView, ItemView } from "@/lib/courses/logic";

/** The day picked in a course's lists: kept while Orbit is open, so coming back from a reading lands on its day. */
const pickedDays = new Map<string, IsoDate>();
function usePickedDay(key: string, start: IsoDate) {
  const [day, setDay] = useState(pickedDays.get(key) ?? start);
  return [
    day,
    (d: IsoDate) => {
      pickedDays.set(key, d);
      setDay(d);
    },
  ] as const;
}

const readings = (v: CourseView) => v.items.filter((i) => i.kind !== "assignment");
const assignments = (v: CourseView) => v.items.filter((i) => i.kind === "assignment");
const standingOf = (v: CourseView, i: ItemView) =>
  standing({
    item: i,
    questions: i.questions,
    submission: i.submission,
    returned: i.returned,
    ticked: i.ticked,
    online: !!v.course.online_at,
    today: todayIST(),
  });
const isDone = (i: ItemView) => i.ticked || !!i.submission?.submitted_at;

const marksOf = (items: readonly ItemView[], today: IsoDate) => {
  const out = new Map<IsoDate, DayMark>();
  for (const i of items) {
    if (!i.on_date) continue;
    const m = out.get(i.on_date) ?? { total: 0, done: 0 };
    m.total++;
    if (isDone(i)) m.done++;
    out.set(i.on_date, m);
  }
  for (const [d, m] of out) m.late = d < today && m.done < m.total;
  return out;
};

function ReadingRow({ v, i }: { v: CourseView; i: ItemView }) {
  const tick = useCourseAction("tick");
  const look = v.course.role === "teach";
  const facts = [
    i.kind === "video" && (i.from_sec || i.to_sec)
      ? `Watch ${playerTime(i.from_sec ?? 0)} to ${i.to_sec ? playerTime(i.to_sec) : "the end"}`
      : "",
    i.kind === "link" && i.url ? hostOf(i.url) : "",
    i.kind === "pdf" && i.file_size ? sizeText(i.file_size) : "",
    i.posts ? plural(i.posts, "post", "posts") : "",
    i.gone_at ? "Taken out by the instructor. Your notes are still here" : "",
  ].filter(Boolean);
  return (
    <li className="flex items-center gap-3 border-t border-line-2 py-3 first:border-t-0">
      <Checkbox
        checked={i.ticked}
        disabled={look}
        label={<span className="sr-only">{`${i.name}: done`}</span>}
        onChange={(done) => void tick.run({ item: i.id, done })}
      />
      <KindIcon kind={i.kind} />
      <div className="min-w-0 flex-1">
        <Link href={to.reading(v.course.id, i.id)} variant="subtle" className="font-bold">
          {i.name}
        </Link>
        {facts.length > 0 && <Text variant="hint">{facts.join(" · ")}</Text>}
      </div>
    </li>
  );
}

export function AssignmentRow({ v, i }: { v: CourseView; i: ItemView }) {
  const s = standingOf(v, i);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-2 py-3 first:border-t-0">
      <KindIcon kind="assignment" />
      <div className="min-w-[170px] flex-1">
        <Link href={to.assignment(v.course.id, i.id)} variant="subtle" className="font-bold">
          {i.name}
        </Link>
        <Text variant="hint">
          {[
            dueText(i.on_date, todayIST()),
            i.questions ? plural(i.questions, "question", "questions") : "",
            i.gone_at ? "Taken out by the instructor" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </div>
      {i.score !== null && i.questions > 0 && (
        <Text as="span" className="font-bold tabular-nums">{`${fmtScore(i.score)} / ${fmtScore(i.max)}`}</Text>
      )}
      <Pill tone={s.tone}>{s.text}</Pill>
    </li>
  );
}

const List = ({ children }: { children: React.ReactNode }) => <ul className="m-0 list-none p-0">{children}</ul>;

function useStudent() {
  const course = useParam("course");
  const q = useCourseQuery("student", { course });
  return { course, v: q.data, error: q.error };
}

/** /courses/c?course=…: what this week asks for, and nothing else. */
export function WeekPage() {
  const { course, v, error } = useStudent();
  const today = todayIST();
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const week = v ? readings(v).filter((i) => i.on_date && i.on_date >= monday && i.on_date <= sunday) : [];
  const days = [...new Set(week.map((i) => i.on_date!))].sort();
  const ahead = v
    ? assignments(v)
        .filter((i) => !isDone(i) && !i.gone_at)
        .sort((a, b) => ((a.on_date ?? "9") < (b.on_date ?? "9") ? -1 : 1))
    : [];
  const next = ahead.find((i) => !i.on_date || i.on_date >= today);
  const missed = ahead.filter((i) => i.on_date && i.on_date < today);
  const later = v && !week.length ? nearest(readings(v), today) : null;
  const anytime = v ? readings(v).filter((i) => !i.on_date && !isDone(i) && !i.gone_at).length : 0;
  const done = week.filter(isDone).length;
  return (
    <CoursePage
      course={v?.course}
      error={error}
      title="This week"
      sub={formatRange({ from: monday, to: sunday, unit: "week" })}
    >
      {v && (
        <div className="grid items-start gap-5 min-[1000px]:grid-cols-[1.4fr_1fr]">
          <Card
            title="Readings"
            subtitle={week.length ? `${done} of ${week.length} done` : undefined}
            actions={
              <Button size="sm" variant="ghost" href={to.readings(course)}>
                All readings
              </Button>
            }
          >
            {week.length ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                {days.map((d) => (
                  <section key={d}>
                    <Text variant="caption" as="span">
                      {d === today ? "Today" : formatShort(d)}
                    </Text>
                    <List>
                      {week
                        .filter((i) => i.on_date === d)
                        .map((i) => (
                          <ReadingRow key={i.id} v={v} i={i} />
                        ))}
                    </List>
                  </section>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<NavReadings />}
                title={anytime && !later ? "Nothing with a day this week" : "Nothing to read this week"}
                action={
                  later && (
                    <Button variant="soft" iconAfter={<IconArrowRight />} href={to.reading(course, later.id)}>
                      {`Go to ${later.name}`}
                    </Button>
                  )
                }
              >
                {later
                  ? `${later.on_date! > today ? "The next one is" : "The last one was"} for ${formatLong(later.on_date!)}.`
                  : anytime
                    ? `${plural(anytime, "reading has", "readings have")} no day set: read ${anytime === 1 ? "it" : "them"} when you like, under All readings.`
                    : "Readings with a day show up here in their week."}
              </EmptyState>
            )}
          </Card>
          <div className="grid gap-5">
            <Card
              title="Next assignment"
              actions={
                <Button size="sm" variant="ghost" href={to.assignments(course)}>
                  All assignments
                </Button>
              }
            >
              {next ? (
                <div className="grid justify-items-start gap-3">
                  <Heading level={3}>{next.name}</Heading>
                  <span className="flex flex-wrap gap-1.5">
                    <Pill tone={next.on_date && next.on_date <= addDays(today, 1) ? "amber" : "blue"}>
                      {dueText(next.on_date, today)}
                    </Pill>
                    {next.questions > 0 && <Pill>{plural(next.questions, "question", "questions")}</Pill>}
                  </span>
                  <Button variant="primary" href={to.assignment(course, next.id)}>
                    {next.submission ? "Keep going" : "Open it"}
                  </Button>
                </div>
              ) : (
                <EmptyState icon={<IconCheck />} title="Nothing waiting for you" />
              )}
            </Card>
            {missed.length > 0 && (
              <Card
                title="Past their date"
                subtitle="You can still finish them. Your instructor sees that they are late."
              >
                <List>
                  {missed.slice(0, 5).map((i) => (
                    <AssignmentRow key={i.id} v={v} i={i} />
                  ))}
                </List>
              </Card>
            )}
          </div>
        </div>
      )}
    </CoursePage>
  );
}

function JumpTo({
  items,
  day,
  onPick,
  what,
}: {
  items: ItemView[];
  day: IsoDate;
  onPick: (d: IsoDate) => void;
  what: string;
}) {
  const near = nearest(items, day);
  return (
    <EmptyState
      icon={what === "read" ? <NavReadings /> : <NavAssignments />}
      title={what === "read" ? "Nothing to read for this day" : "Nothing is due on this day"}
      action={
        near && (
          <Button variant="soft" iconAfter={<IconArrowRight />} onClick={() => onPick(near.on_date!)}>
            {`Go to ${near.name}`}
          </Button>
        )
      }
    >
      {near ? `The ${near.on_date! > day ? "next" : "last"} one is on ${formatLong(near.on_date!)}.` : undefined}
    </EmptyState>
  );
}

/** /courses/c/readings */
export function ReadingsPage() {
  const { course, v, error } = useStudent();
  const today = todayIST();
  const [day, pick] = usePickedDay(`${course}/readings`, today);
  const all = v ? readings(v) : [];
  const weeks = weeksOf(all);
  const monday = mondayOf(day);
  const onDay = all.filter((i) => i.on_date === day);
  const undated = all.filter((i) => !i.on_date);
  const inList = weeks.some((w) => w.monday === monday);
  return (
    <CoursePage
      course={v?.course}
      error={error}
      title="Readings"
      sub={all.length ? `${all.filter(isDone).length} of ${all.length} done` : undefined}
    >
      {v && !all.length && (
        <EmptyState icon={<NavReadings />} title="No readings yet">
          They appear here as soon as your instructor shares them.
        </EmptyState>
      )}
      {v && all.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {weeks.length > 0 && (
            <>
              <Dropdown
                label="Week"
                searchable={weeks.length > 8}
                value={monday}
                onChange={(m) => pick(weeks.find((w) => w.monday === m)?.first ?? m)}
                options={[
                  // the picked day's own week is always there, so the box never contradicts the strip
                  ...(inList ? [] : [{ value: monday, label: `${weekName(monday)}: nothing to read` }]),
                  ...weeks.map((w) => ({
                    value: w.monday,
                    label: `${weekName(w.monday)}: ${w.names.slice(0, 2).join(", ")}${w.names.length > 2 ? ` and ${w.names.length - 2} more` : ""}`,
                  })),
                ].sort((a, b) => (a.value < b.value ? -1 : 1))}
              />
              <WeekDays
                picked={day}
                onPick={pick}
                today={today}
                marks={marksOf(all, today)}
                noun={["reading", "readings"]}
              />
              <Card title={day === today ? "Today" : formatLong(day)}>
                {onDay.length ? (
                  <List>
                    {onDay.map((i) => (
                      <ReadingRow key={i.id} v={v} i={i} />
                    ))}
                  </List>
                ) : (
                  <JumpTo items={all} day={day} onPick={pick} what="read" />
                )}
              </Card>
            </>
          )}
          {undated.length > 0 && (
            <Card title="No day set" subtitle="Read these whenever it suits you.">
              <List>
                {undated.map((i) => (
                  <ReadingRow key={i.id} v={v} i={i} />
                ))}
              </List>
            </Card>
          )}
        </div>
      )}
    </CoursePage>
  );
}
const weekName = (monday: IsoDate) => formatRange({ from: monday, to: addDays(monday, 6), unit: "week" });

/** /courses/c/assignments */
export function AssignmentsPage() {
  const { course, v, error } = useStudent();
  const today = todayIST();
  const [day, pick] = usePickedDay(`${course}/assignments`, today);
  const all = v ? assignments(v) : [];
  const onDay = all.filter((i) => i.on_date === day);
  const sorted = [...all].sort((a, b) => ((a.on_date ?? "9") < (b.on_date ?? "9") ? -1 : 1));
  return (
    <CoursePage
      course={v?.course}
      error={error}
      title="Assignments"
      actions={
        v?.course.role === "take" &&
        !v.course.online_at && (
          <>
            <OpenFileButton label="Open feedback" />
            <HandinButton course={course} />
          </>
        )
      }
    >
      {v && !all.length && (
        <EmptyState icon={<NavAssignments />} title="No assignments yet">
          They appear here as soon as your instructor shares them.
        </EmptyState>
      )}
      {v && all.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <WeekDays
            picked={day}
            onPick={pick}
            today={today}
            marks={marksOf(all, today)}
            noun={["assignment", "assignments"]}
          />
          <Card title={day === today ? "Due today" : `Due on ${formatLong(day)}`}>
            {onDay.length ? (
              <List>
                {onDay.map((i) => (
                  <AssignmentRow key={i.id} v={v} i={i} />
                ))}
              </List>
            ) : (
              <JumpTo items={all} day={day} onPick={pick} what="due" />
            )}
          </Card>
          <Card title="All assignments">
            <List>
              {sorted.map((i) => (
                <AssignmentRow key={i.id} v={v} i={i} />
              ))}
            </List>
          </Card>
        </div>
      )}
    </CoursePage>
  );
}
