"use client";
// The Courses app's part of the app frame (components/app/AppFrame.tsx): the side rail of a course, one for its
// students and one for its instructor, and the plain top row of the pages that belong to no course.

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { OrbitLogo } from "@/components/brand/OrbitLogo";
import {
  NavAssignments,
  NavContent,
  NavDiscussion,
  NavReadings,
  NavShare,
  NavToday,
  NavWork,
} from "@/components/navIcons";
import { Link, NavRail, type NavItem } from "@/components/ui";
import { IconChevronLeft } from "@/components/icons";
import { useQuery } from "@/lib/db/client";
import { courseSide, to } from "@/lib/courses/routes";

function items(path: string, course: string): NavItem[] {
  const on = (...parts: string[]) => parts.some((p) => path.endsWith(p) || path.includes(`${p}/`));
  if (courseSide(path) === "take")
    return [
      { href: to.week(course), label: "This week", icon: <NavToday />, active: path === "/courses/c" },
      { href: to.readings(course), label: "Readings", icon: <NavReadings />, active: on("/readings", "/reading") },
      {
        href: to.assignments(course),
        label: "Assignments",
        icon: <NavAssignments />,
        active: on("/assignments", "/assignment"),
      },
      { href: to.discussion(course, false), label: "Discussion", icon: <NavDiscussion />, active: on("/discussion") },
    ];
  return [
    {
      href: to.content(course),
      label: "Content",
      icon: <NavContent />,
      active: path === "/courses/teach/c" || on("/item"),
    },
    { href: to.work(course), label: "Work", icon: <NavWork />, active: on("/work", "/marking") },
    { href: to.discussion(course, true), label: "Discussion", icon: <NavDiscussion />, active: on("/discussion") },
    { href: to.share(course), label: "Share", icon: <NavShare />, active: on("/share") },
  ];
}

export function CourseRail({ stage, footer }: { stage?: ReactNode; footer: ReactNode }) {
  const path = usePathname();
  const course = useSearchParams().get("course") ?? "";
  return (
    <NavRail
      items={items(path, course)}
      brand={{
        title: "All courses",
        subtitle: "All courses",
        href: to.home,
        logo: <OrbitLogo font={20} shuffle />,
      }}
      stage={stage}
      footer={footer}
    />
  );
}

export function CoursesTop({ dock }: { dock: ReactNode }) {
  const setup = useQuery("setup.status").data;
  const ready = setup?.hasPlan || setup?.skipped; // else the study space would open on its setup
  return (
    <header className="flex items-center gap-4 px-[clamp(18px,3.5vw,44px)] pt-4">
      <Link href="/" variant="nav" className="-ml-3 text-ink">
        <OrbitLogo font={22} shuffle />
      </Link>
      <Link href={ready ? "/dashboard" : "/"} variant="nav" className="[&_svg]:size-4">
        <IconChevronLeft />
        {ready ? "Study space" : "Home"}
      </Link>
      <span className="ml-auto">{dock}</span>
    </header>
  );
}
