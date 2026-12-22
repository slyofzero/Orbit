"use client";
// /courses/teach/new, and the same form in a dialog for changing a course's name and description.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Heading, Text, TextArea, TextField, useToast } from "@/components/ui";
import { Page } from "@/components/app/Page";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { COURSE_LIMITS } from "@/lib/courses/rules";
import { to } from "@/lib/courses/routes";

export interface CourseText {
  name: string;
  about: string;
  teacher: string;
}
export function CourseForm({
  start,
  label,
  pending,
  onSave,
}: {
  start: CourseText;
  label: string;
  pending: boolean;
  onSave: (v: CourseText) => void;
}) {
  const [v, setV] = useState(start);
  const ok = v.name.trim() && v.teacher.trim();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSave(v);
      }}
    >
      <TextField
        autoFocus
        label="Name of the course"
        maxLength={COURSE_LIMITS.name}
        value={v.name}
        onChange={(e) => setV({ ...v, name: e.target.value })}
      />
      <TextField
        label="Your name, as students will see it"
        maxLength={COURSE_LIMITS.person}
        value={v.teacher}
        onChange={(e) => setV({ ...v, teacher: e.target.value })}
      />
      <TextArea
        label="What it is about (optional)"
        hint="Students read this before they join."
        rows={3}
        maxLength={COURSE_LIMITS.about}
        value={v.about}
        onChange={(e) => setV({ ...v, about: e.target.value })}
      />
      <div>
        <Button type="submit" variant="primary" disabled={!ok} loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}

export function MakeCoursePage() {
  const router = useRouter();
  const toast = useToast();
  const home = useCourseQuery("home", undefined).data;
  const make = useCourseAction("make");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (home) setReady(true); // the name is known (or known to be missing)
  }, [home]);
  return (
    <Page>
      <div className="mx-auto max-w-[620px]">
        <Heading level={1}>Make a course</Heading>
        <Text variant="muted" className="mt-2 mb-6">
          You'll be its instructor. Nobody sees anything until you share it.
        </Text>
        <Card>
          {ready && (
            <CourseForm
              start={{ name: "", about: "", teacher: home!.name }}
              label="Make the course"
              pending={make.pending}
              onSave={async (v) => {
                const r = await make.run(v);
                if (!r) return;
                toast("Your course is ready. Add the first thing to it.");
                router.push(to.content(r.id));
              }}
            />
          )}
        </Card>
      </div>
    </Page>
  );
}
