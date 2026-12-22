"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useQuery } from "@/lib/db/client";
import { Button, Heading, Text } from "@/components/ui";
import { IconArrowRight, IconStar } from "@/components/icons";
import { NavCourses } from "@/components/navIcons";
import { OrbitLogo } from "@/components/brand/OrbitLogo";
import { readCode } from "@/lib/courses/rules";
import { to } from "@/lib/courses/routes";

/** The title's font size in px: 48, 60 from 640px wide, 72 from 1024px (Tailwind's text-5xl / 6xl / 7xl at
 *  sm / lg). OrbitLogo sizes its O mark from a px number, so this follows the window instead of CSS. */
function useTitleSize() {
  const [size, setSize] = useState(72);
  useEffect(() => {
    const pick = () => setSize(innerWidth >= 1024 ? 72 : innerWidth >= 640 ? 60 : 48);
    pick();
    addEventListener("resize", pick);
    return () => removeEventListener("resize", pick);
  }, []);
  return size;
}

export function HomePage() {
  const { data } = useQuery("setup.status");
  const hasPlan = data?.hasPlan === true || data?.skipped === true; // the app opens: a plan, or set up skipped
  const heroRef = useRef<HTMLDivElement>(null);
  const titleSize = useTitleSize();
  const router = useRouter();

  // an invite link to a course: /?course=ABCDE (docs/COURSES.md)
  useEffect(() => {
    const code = readCode(location.search);
    if (code) router.replace(to.join(code));
  }, [router]);

  // Entrance animation on mount
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      gsap.set(heroEl, { opacity: 1, x: 0 });
      return;
    }

    gsap.fromTo(heroEl, { opacity: 0, x: -36 }, { opacity: 1, x: 0, duration: 0.75, ease: "power3.out" });
  }, []);

  return (
    <div
      ref={heroRef}
      className="flex min-h-screen flex-col justify-center px-6 sm:px-14 lg:px-20 py-12 max-w-xl lg:max-w-2xl"
    >
      <div className="max-w-md">
        {/* Title */}
        <Heading level={1} className="text-ink leading-none">
          <OrbitLogo font={titleSize} shuffle className="cursor-pointer" />
        </Heading>

        {/* Extremely Sparse Text */}
        <div className="mt-4">
          <Text variant="body" className="text-base sm:text-lg text-gray leading-relaxed font-medium">
            A personal, exam-agnostic study hub. Day-by-day planner, targeted practice, mock tests, and stats.
          </Text>
        </div>

        {/* Primary Action Button */}
        <div className="mt-8 flex flex-wrap gap-3">
          {hasPlan ? (
            <Button href="/dashboard" variant="special" size="lg" icon={<IconStar className="h-4 w-4" />}>
              Resume Study Space
            </Button>
          ) : (
            <Button href="/onboarding" variant="special" size="lg" icon={<IconArrowRight className="h-4 w-4" />}>
              Launch Orbit
            </Button>
          )}
          <Button href="/courses" variant="soft" size="lg" icon={<NavCourses className="size-6!" />}>
            Courses
          </Button>
        </div>

        {/* Feature Areas Text */}
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray font-medium">
          <span>Planner</span>
          <span className="text-line select-none">•</span>
          <span>Practice</span>
          <span className="text-line select-none">•</span>
          <span>Mock tests</span>
          <span className="text-line select-none">•</span>
          <span>Stats</span>
          <span className="text-line select-none">•</span>
          <span>Courses</span>
        </div>

        {/* Local Storage Pill */}
        <div className="mt-12 flex items-center gap-4 pt-4 border-t border-line/60">
          <span className="text-xs text-gray/80 font-mono">100% in-browser • SQLite WASM</span>
        </div>
      </div>
    </div>
  );
}
