"use client";
// /courses/join?code=ABCDE: what an invite link opens. It shows whose course it is before anything is added. A course is
// looked for in this browser first, then among the files published with this site, then online.

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Card, Heading, Loading, Text } from "@/components/ui";
import { NavCourses } from "@/components/navIcons";
import { Page } from "@/components/app/Page";
import { useParam, useName } from "@/components/courses/bits";
import { useCourseQuery, useCourses, useCourseUser } from "@/components/courses/CoursesProvider";
import { SignInDialog } from "@/components/courses/SignIn";
import { CodeField } from "@/components/courses/CoursesHome";
import { openCourseBytes, OpenFiles } from "@/components/courses/OpenFiles";
import { adoptOnline, asOnline, joinOnline } from "@/lib/courses/sync";
import { shelfCourse, shelfFile, type ShelfCourse } from "@/lib/courses/shelf";
import { isCode } from "@/lib/courses/rules";
import { to } from "@/lib/courses/routes";
import type { CourseCard } from "@/lib/courses/file";

type Found =
  | { state: "looking" }
  | { state: "online"; card: CourseCard }
  | { state: "shelf"; course: ShelfCourse }
  | { state: "sign-in" }
  | { state: "none" }
  | { state: "problem"; message: string };

export function JoinPage() {
  const code = useParam("code").toUpperCase();
  const { api, sample } = useCourses();
  const user = useCourseUser();
  const router = useRouter();
  const here = useCourseQuery("byCode", { code });
  const [found, setFound] = useState<Found>({ state: "looking" });
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { ask, dialog } = useName();
  const uid = user?.id;

  const look = useCallback(async () => {
    setFound({ state: "looking" });
    if (!isCode(code)) return setFound({ state: "none" });
    try {
      const shelf = sample ? null : await shelfCourse(code).catch(() => null);
      if (shelf) return setFound({ state: "shelf", course: shelf });
      if (api.service.kind === "off") return setFound({ state: "none" });
      if (!uid) return setFound({ state: "sign-in" });
      const card = await api.service.find(code);
      setFound(card ? { state: "online", card } : { state: "none" });
    } catch (e) {
      setFound({ state: "problem", message: asOnline(e).message });
    }
  }, [api, code, sample, uid]);
  useEffect(() => void look(), [look]);

  const add = (name: string) => {
    if (found.state !== "online" && found.state !== "shelf") return;
    setBusy(true);
    setProblem(null);
    void (async () => {
      if (found.state === "shelf") {
        const o = await openCourseBytes(api, found.course.name, await shelfFile(found.course));
        if (!o.ok) throw new Error(o.text);
        router.push(o.go!);
      } else {
        await joinOnline(api, found.card, name);
        router.push(to.week(found.card.id));
      }
    })()
      .catch((e) => setProblem(asOnline(e).message))
      .finally(() => setBusy(false));
  };

  const frame = (children: React.ReactNode) => (
    <Page>
      <div className="mx-auto grid max-w-[560px] gap-6 pt-6">
        <span className="justify-self-center text-accent [&_svg]:size-16">
          <NavCourses />
        </span>
        <Card className="grid justify-items-start gap-4">{children}</Card>
      </div>
      {dialog}
      <SignInDialog open={signIn} onClose={() => setSignIn(false)} why="To join an online course" />
    </Page>
  );

  if (here.loading || (found.state === "looking" && !here.data))
    return <Loading label="Looking for the course…" className="min-h-[50vh]" />;
  if (here.data) {
    const c = here.data;
    const mine = c.role === "teach";
    return frame(
      <>
        <Heading level={1}>{mine ? "This is your course" : "You're already in this course"}</Heading>
        <Text>
          {mine
            ? `You teach **${c.name}**, so there is nothing to join. Send this link to your students.`
            : `**${c.name}**, taught by ${c.teacher}.`}
        </Text>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" href={mine ? to.content(c.id) : to.week(c.id)}>
            Open {mine ? "my course" : "the course"}
          </Button>
          {mine && (
            <Button variant="soft" href={to.week(c.id)}>
              Preview as a student
            </Button>
          )}
        </div>
      </>,
    );
  }
  if (found.state === "sign-in")
    return frame(
      <>
        <Heading level={1}>You're invited to a course</Heading>
        <Text>{`Its code is **${code}**. Sign in to see what it is and who teaches it, then decide.`}</Text>
        <Button variant="primary" onClick={() => setSignIn(true)}>
          Sign in
        </Button>
      </>,
    );
  if (found.state === "online" || found.state === "shelf") {
    const c = found.state === "online" ? found.card : found.course;
    if (found.state === "online" && found.card.owner_id === uid)
      return frame(
        <>
          <Heading level={1}>This is your course</Heading>
          <Text>{`**${c.name}** is online, but not in this browser yet. You can bring it here: the shared things, the work handed in and the discussion. Drafts stay where you made them, since they never go online.`}</Text>
          {problem && <Callout tone="warn">{problem}</Callout>}
          <Button
            variant="primary"
            loading={busy}
            onClick={() => {
              setBusy(true);
              adoptOnline(api, c.id)
                .then(() => router.push(to.content(c.id)))
                .catch((e) => setProblem(asOnline(e).message))
                .finally(() => setBusy(false));
            }}
          >
            Bring it to this browser
          </Button>
        </>,
      );
    return frame(
      <>
        <Heading level={1}>{`You're invited to ${c.name}`}</Heading>
        <Text variant="muted">{`Taught by ${c.teacher}`}</Text>
        {c.about && <Text block>{c.about}</Text>}
        {found.state === "online" && (
          <Text variant="hint">
            Your instructor will see your name, the work you hand in and your posts. Your notes and highlights stay in
            this browser.
          </Text>
        )}
        {problem && <Callout tone="warn">{problem}</Callout>}
        <Button variant="primary" loading={busy} onClick={() => (found.state === "online" ? ask(add) : add(""))}>
          Add to my courses
        </Button>
      </>,
    );
  }
  return frame(
    <>
      <Heading level={1}>
        {found.state === "problem" ? "Couldn't look for the course" : "No course with this code"}
      </Heading>
      <Text>
        {found.state === "problem"
          ? found.message
          : api.service.kind === "off"
            ? `Nothing here has the code **${code || "you typed"}**. Courses in this copy of Orbit travel as files: ask your instructor for the course file and open it below.`
            : `Nothing here has the code **${code || "you typed"}**. Check the letters, or ask your instructor for the link or the course file.`}
      </Text>
      {found.state === "problem" && (
        <Button variant="primary" onClick={() => void look()}>
          Try again
        </Button>
      )}
      <div className="grid w-full gap-5">
        <CodeField onCode={(c) => router.push(to.join(c))} />
        <OpenFiles onOpened={(o) => o.go && router.push(o.go)} />
      </div>
    </>,
  );
}
