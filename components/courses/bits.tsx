"use client";
// Small pieces every Courses page uses: the page around the content (course name, preview bar, online state), what to
// show while something loads or is gone, kinds and their icons, and asking for a name.

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  Button,
  Callout,
  Dialog,
  EmptyState,
  Heading,
  Link,
  Loading,
  Pill,
  Rich,
  Text,
  TextField,
} from "@/components/ui";
import {
  IconBook,
  IconChevronLeft,
  IconCloud,
  IconExternal,
  IconEye,
  IconFile,
  IconFlag,
  IconPlay,
} from "@/components/icons";
import { Page } from "@/components/app/Page";
import { cx } from "@/components/utils";
import { useCourseQuery, useCourses } from "@/components/courses/CoursesProvider";
import { SignInDialog } from "@/components/courses/SignIn";
import { COURSE_LIMITS, KIND_LABEL } from "@/lib/courses/rules";
import { to } from "@/lib/courses/routes";
import type { CourseItemKind, CourseRow } from "@/types/platform/courses";

export const useParam = (name: string) => useSearchParams().get(name) ?? "";

const ICON: Record<CourseItemKind, ReactNode> = {
  pdf: <IconFile />,
  video: <IconPlay />,
  link: <IconExternal />,
  page: <IconBook />,
  assignment: <IconFlag />,
};
const TINT: Record<CourseItemKind, string> = {
  pdf: "bg-red-soft text-red",
  video: "bg-blue-soft text-blue",
  link: "bg-accent-soft text-accent",
  page: "bg-sheet-2 text-ink-2",
  assignment: "bg-violet-soft text-violet",
};
export const KindIcon = ({ kind }: { kind: CourseItemKind }) => (
  <span
    role="img"
    aria-label={KIND_LABEL[kind]}
    title={KIND_LABEL[kind]}
    className={cx("grid size-9 flex-none place-items-center rounded-md [&_svg]:size-[18px]", TINT[kind])}
  >
    {ICON[kind]}
  </span>
);

/** The frame of a page inside a course. `course` undefined = still loading; null = not in this browser. */
export function CoursePage({
  course,
  title,
  sub,
  back,
  actions,
  loading,
  error,
  children,
}: {
  course: CourseRow | null | undefined;
  title: ReactNode;
  sub?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  loading?: boolean;
  error?: string | null;
  children?: ReactNode;
}) {
  const params = useSearchParams();
  const student = !!course && course.role === "take";
  // the instructor on a student's page: a look, nothing more
  const preview = course?.role === "teach" && typeof location !== "undefined" && !location.pathname.includes("/teach/");
  if (error)
    return (
      <Page>
        <EmptyState
          title="This page can't be shown"
          action={
            <Button href={to.home} variant="primary">
              All courses
            </Button>
          }
        >
          {error}
        </EmptyState>
      </Page>
    );
  if (loading || course === undefined)
    return (
      <Page>
        <Loading size="page" label="Opening…" />
      </Page>
    );
  if (course === null)
    return (
      <Page>
        <EmptyState
          title="This isn't in your courses"
          action={
            <Button href={to.home} variant="primary">
              All courses
            </Button>
          }
        >
          It may have been removed, or the link was made in another browser: courses live in the browser you added them
          in.
        </EmptyState>
      </Page>
    );
  return (
    <>
      {preview && (
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-line bg-hi-soft px-[clamp(18px,3.5vw,44px)] py-2 max-[760px]:pr-[70px]">
          <span className="flex items-center gap-2 text-[0.9rem] font-bold [&_svg]:size-4">
            <IconEye />
            This is the student view
          </span>
          <Text as="span" variant="hint">
            Shared things only. You can look, but not tick, answer or write.
          </Text>
          <Button
            size="sm"
            variant="secondary"
            className="ml-auto"
            href={to.content(params.get("course") ?? course.id)}
          >
            Back to instructor view
          </Button>
        </div>
      )}
      <Page>
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 pr-14 min-[761px]:pr-0">
          <Link href={back?.href ?? to.home} variant="nav" className="-ml-3 [&_svg]:size-4">
            <IconChevronLeft />
            {back?.label ?? "All courses"}
          </Link>
          <span className="flex items-center gap-2 font-semibold text-gray">
            <span aria-hidden="true" className="text-line max-[520px]:hidden">
              /
            </span>
            <Rich text={course.name} />
          </span>
          {!student && !preview && <Pill tone="accent">Instructor</Pill>}
        </div>
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[1_1_320px]">
            <Heading level={1}>{title}</Heading>
            {sub && (
              <Text as="div" variant="muted" className="mt-1.5">
                {sub}
              </Text>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <OnlineState />
        {children}
      </Page>
    </>
  );
}

/** One line about an online course, only when there is something to know or do. */
function OnlineState() {
  const { sync, retrySync } = useCourses();
  const [signIn, setSignIn] = useState(false);
  if (sync.phase === "off" || sync.phase === "live" || sync.phase === "connecting") return null;
  const waits = sync.waiting
    ? ` ${sync.waiting === 1 ? "One thing waits" : `${sync.waiting} things wait`} to be sent.`
    : "";
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-md border border-line bg-sheet px-3.5 py-2.5 shadow-[inset_3px_0_0_var(--amber)]">
      <span className="text-amber [&_svg]:size-5">
        <IconCloud />
      </span>
      <Text as="span" variant="small" className="min-w-[200px] flex-1">
        {(sync.phase === "signed-out"
          ? "This course is online, and you aren't signed in: you see what this browser already has."
          : sync.phase === "wrong-account"
            ? "You are signed in with another account than the one you use for this course, so nothing is sent or fetched."
            : sync.problem!.message) + waits}
      </Text>
      {sync.phase === "problem" ? (
        <Button size="sm" variant="soft" onClick={retrySync}>
          Try again
        </Button>
      ) : (
        <Button size="sm" variant="soft" onClick={() => setSignIn(true)}>
          {sync.phase === "signed-out" ? "Sign in" : "Switch account"}
        </Button>
      )}
      <SignInDialog open={signIn} onClose={() => setSignIn(false)} why="To fetch what's new and send your work" />
    </div>
  );
}

/** Asks what you're called, only the first time it matters. `ask(fn)` runs `fn(name)` at once when it is known. */
export function useName() {
  const { data } = useCourseQuery("home", undefined);
  const [then, setThen] = useState<((name: string) => void) | null>(null);
  const [name, setName] = useState("");
  const ask = (fn: (name: string) => void) => {
    if (data?.name) fn(data.name);
    else setThen(() => fn);
  };
  const dialog = (
    <Dialog open={then !== null} onClose={() => setThen(null)} title="What should people call you?">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          setThen(null);
          then?.(n);
        }}
      >
        <TextField
          autoFocus
          label="Your name"
          hint="Your class and your instructor see it next to your work and posts. Orbit greets you with it too, and you can change it in Settings."
          maxLength={Math.min(40, COURSE_LIMITS.person)}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            Go on
          </Button>
        </div>
      </form>
    </Dialog>
  );
  return { ask, dialog, name: data?.name ?? "" };
}

export const Note = ({ title, children }: { title: string; children: string }) => (
  <Callout tone="info" title={title}>
    <Text as="div" block>
      {children}
    </Text>
  </Callout>
);
