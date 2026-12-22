"use client";
// Everything around a Courses page: its data (CoursesProvider), the side rail or the plain top row (nav.tsx), and the
// bar that says when a sample course is showing. Mounted by components/app/AppFrame.tsx above the page itself, so a
// course's online connection outlives a move from page to page. Loaded only when Courses is opened.

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CoursesProvider } from "@/components/courses/CoursesProvider";
import { CourseRail, CoursesTop } from "@/components/courses/nav";
import { SampleBar } from "@/components/courses/SampleBar";
import { courseSide } from "@/lib/courses/routes";

export function CoursesShell({ stage, dock, children }: { stage?: ReactNode; dock: ReactNode; children: ReactNode }) {
  const inRail = courseSide(usePathname()) !== null;
  const page = (
    <CoursesProvider>
      <SampleBar />
      {children}
    </CoursesProvider>
  );
  if (!inRail)
    return (
      <Suspense fallback={null}>
        <CoursesTop dock={dock} />
        <main className="w-full">{page}</main>
      </Suspense>
    );
  return (
    <Suspense fallback={null}>
      <div className="grid min-h-screen grid-cols-[96px_minmax(0,1fr)] max-[760px]:grid-cols-1">
        <CourseRail stage={stage} footer={dock} />
        <main className="w-full max-w-[1760px]">{page}</main>
      </div>
    </Suspense>
  );
}
