"use client";
// The bar over every page while the sample course is showing, so nobody takes made-up people for their class. It
// switches between the student's and the instructor's side, and can pretend the internet is gone.

import { useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Button, Pill, Segmented, Switch, Text } from "@/components/ui";
import { useCourses } from "@/components/courses/CoursesProvider";
import { courseSide, to } from "@/lib/courses/routes";
import type { SampleRole } from "@/lib/courses/sampleApi";

export function SampleBar() {
  const { sample, sampleSet, setSample, restartSample, canLeaveSample } = useCourses();
  const router = useRouter();
  const path = usePathname();
  const course = useSearchParams().get("course");
  const [offline, setOffline] = useState(sampleSet?.cloud.offline ?? false);
  if (!sample) return null;
  const go = (role: SampleRole) => {
    if (role === sample) return;
    setSample(role);
    // the same course, seen from the other side
    router.push(courseSide(path) && course ? (role === "teacher" ? to.content(course) : to.week(course)) : to.home);
  };
  return (
    <div
      role="note"
      className="mx-[clamp(18px,3.5vw,44px)] mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-dashed border-amber bg-amber-soft px-3.5 py-2 max-[760px]:mr-[64px]"
    >
      <Pill tone="amber">Sample</Pill>
      <Text as="span" variant="small" className="min-w-[180px] flex-1 max-[760px]:min-w-full">
        Made-up people. Nothing here is saved or sent.
      </Text>
      <Segmented
        size="sm"
        label="Look at the sample as"
        value={sample}
        onChange={go}
        segments={[
          { value: "student", label: "Student" },
          { value: "teacher", label: "Instructor" },
        ]}
      />
      <span className="max-[760px]:hidden">
        <Switch
          label="Pretend to be offline"
          checked={offline}
          onChange={(v) => {
            setOffline(v);
            sampleSet?.cloud.setOffline(v);
          }}
        />
      </span>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          restartSample();
          router.push(to.home);
        }}
      >
        Start over
      </Button>
      {canLeaveSample && (
        <Button
          size="sm"
          variant="soft"
          onClick={() => {
            setSample(null);
            router.push(to.home);
          }}
        >
          Close the sample
        </Button>
      )}
    </div>
  );
}
