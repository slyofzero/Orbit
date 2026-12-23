"use client";
// /courses: the courses you take, the ones you teach, and one button to add another. Somebody new sees what Courses is
// for and the ways in.

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Callout,
  Card,
  Dialog,
  Divider,
  Heading,
  Loading,
  Pill,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { IconArrowRight, IconEye, IconPlus } from "@/components/icons";
import { NavAssignments, NavCourses, NavDiscussion, NavReadings } from "@/components/navIcons";
import { Page } from "@/components/app/Page";
import { useCourseQuery, useCourses } from "@/components/courses/CoursesProvider";
import { OpenFileButton, OpenFiles } from "@/components/courses/OpenFiles";
import { dueText, readCode } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { todayIST } from "@/lib/dates";
import type { CourseSummary } from "@/lib/courses/logic";

export function CoursesHome() {
  const { data, error } = useCourseQuery("home", undefined);
  const [adding, setAdding] = useState(false);
  if (error)
    return (
      <Page>
        <Callout tone="warn" title="Your courses couldn't be read">
          {error}
        </Callout>
      </Page>
    );
  if (!data) return <Loading label="Opening your courses…" className="min-h-[50vh]" />;
  if (!data.take.length && !data.teach.length) return <Welcome />;
  return (
    <Page>
      <div className="mx-auto max-w-[1080px]">
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <Heading level={1} className="mr-auto">
            Courses
          </Heading>
          <OpenFileButton />
          <Button variant="primary" icon={<IconPlus />} onClick={() => setAdding(true)}>
            Add a course
          </Button>
        </div>
        {data.take.length > 0 && (
          <section className="mb-9 grid gap-3.5">
            <Heading level={2}>Courses you take</Heading>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3.5">
              {data.take.map((c) => (
                <TakeCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}
        {data.teach.length > 0 && (
          <section className="grid gap-3.5">
            <Heading level={2}>Courses you teach</Heading>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3.5">
              {data.teach.map((c) => (
                <TeachCard key={c.id} c={c} />
              ))}
            </div>
          </section>
        )}
      </div>
      <AddCourse open={adding} onClose={() => setAdding(false)} />
    </Page>
  );
}

function TakeCard({ c }: { c: CourseSummary }) {
  const router = useRouter();
  return (
    <Card onClick={() => router.push(to.week(c.id))} label={`Open ${c.name}`} className="grid content-start gap-1.5">
      <Heading level={3}>{c.name}</Heading>
      <Text variant="muted">{`Taught by ${c.teacher}`}</Text>
      <Text as="div" variant="small" className="mt-2">
        {c.next ? `Next: **${c.next.name}**. ${dueText(c.next.on_date, todayIST())}.` : "Nothing due"}
      </Text>
    </Card>
  );
}

function TeachCard({ c }: { c: CourseSummary }) {
  return (
    <Card className="grid content-start gap-1.5">
      <Heading level={3}>{c.name}</Heading>
      <Text variant="muted">
        {c.items
          ? plural(c.items, "thing", "things") + (c.drafts ? `, ${c.drafts} not shared yet` : "")
          : "Empty so far"}
      </Text>
      <span className="mt-1 flex min-h-6 flex-wrap gap-1.5">
        {c.toMark > 0 && <Pill tone="amber">{`${c.toMark} to mark or return`}</Pill>}
        {c.changed && <Pill tone="blue">Changed since you shared it</Pill>}
      </span>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" href={to.content(c.id)}>
          Open
        </Button>
        <Button size="sm" variant="ghost" icon={<IconEye />} href={to.week(c.id)}>
          Preview as a student
        </Button>
      </div>
    </Card>
  );
}

/** A course code or a link, typed or pasted. */
export function CodeField({ onCode }: { onCode: (code: string) => void }) {
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const code = readCode(typed);
        if (code) onCode(code);
        else setBad(true);
      }}
    >
      <TextField
        label="Course code or invite link"
        placeholder="KTRNB"
        autoCapitalize="characters"
        spellCheck={false}
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          setBad(false);
        }}
        error={bad ? "A code is five letters. A link has the code at its end." : undefined}
      />
      <div>
        <Button type="submit" variant="primary" disabled={!typed.trim()}>
          Find the course
        </Button>
      </div>
    </form>
  );
}

export function AddCourse({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  return (
    <Dialog open={open} onClose={onClose} title="Add a course">
      {open && (
        <div className="grid gap-5">
          <CodeField
            onCode={(code) => {
              onClose();
              router.push(to.join(code));
            }}
          />
          <OpenFiles
            title="Or drop the course file here"
            onOpened={(o) => {
              onClose();
              toast(o.text);
              if (o.go) router.push(o.go);
            }}
          />
          <Divider />
          <div className="flex flex-wrap items-center gap-3">
            <Text className="min-w-[200px] flex-1">Teaching something? Make a course of your own.</Text>
            <Button variant="soft" href={to.make}>
              Make a course
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Welcome() {
  const { sample, setSample } = useCourses();
  return (
    <Page>
      <div className="mx-auto grid max-w-[1000px] items-center gap-10 pt-6 min-[900px]:grid-cols-[1.1fr_1fr]">
        <div className="grid justify-items-start gap-5">
          <span className="text-accent [&_svg]:size-16">
            <NavCourses />
          </span>
          <Heading level={1}>Read, solve and talk, in one place</Heading>
          <Text className="text-[1.1rem] leading-relaxed text-gray">
            An instructor puts together readings, videos and assignments. Students work through them in their own Orbit,
            ask about the exact line that puzzled them, and hand in their work.
          </Text>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" variant="special" href={to.start} iconAfter={<IconArrowRight />}>
              Get started
            </Button>
            {!sample && (
              <Button size="lg" variant="soft" onClick={() => setSample("student")}>
                Look around a sample course
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-3">
          {[
            {
              icon: <NavReadings />,
              title: "Readings",
              text: "PDFs with highlights and notes that stay yours, videos, articles.",
            },
            {
              icon: <NavAssignments />,
              title: "Assignments",
              text: "Choices, numbers, short answers and code. Some mark themselves.",
            },
            {
              icon: <NavDiscussion />,
              title: "Discussion",
              text: "Questions that sit right next to the page they are about.",
            },
          ].map((x) => (
            <Card key={x.title} className="flex items-center gap-4">
              <span className="flex-none text-ink-2 [&_svg]:size-10">{x.icon}</span>
              <div>
                <Heading level={3}>{x.title}</Heading>
                <Text variant="muted">{x.text}</Text>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </Page>
  );
}

/** /courses/start: which of the two are you, for this course? */
export function StartPage() {
  const router = useRouter();
  const toast = useToast();
  return (
    <Page>
      <div className="mx-auto max-w-[920px]">
        <Heading level={1}>How do you want to start?</Heading>
        <Text variant="muted" className="mt-2 mb-7">
          You can do both: take one course and teach another.
        </Text>
        <div className="grid items-start gap-5 min-[820px]:grid-cols-2">
          <Card title="Join a course" subtitle="You'll be a student.">
            <div className="grid gap-5">
              <CodeField onCode={(code) => router.push(to.join(code))} />
              <OpenFiles
                onOpened={(o) => {
                  toast(o.text);
                  if (o.go) router.push(o.go);
                }}
              />
            </div>
          </Card>
          <Card title="Make a course" subtitle="You'll be the instructor.">
            <div className="grid justify-items-start gap-4">
              <Text block>
                {
                  "- Add readings, videos and assignments, each as a **draft** first.\n- Share what is ready. Students never see a draft.\n- Mark what comes back, and answer questions next to the page they are about."
                }
              </Text>
              <Button variant="primary" href={to.make}>
                Make a course
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
