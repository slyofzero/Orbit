"use client";
// The app's ever-present background layer: pinned to the viewport behind every app page, mounted once in
// app/(app)/layout.tsx so it survives page changes. Draws the rooftop scene.

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useInTest } from "@/lib/global";
import { RooftopScene } from "@/components/rooftop/RooftopScene";
import { useQuery } from "@/lib/db/client";
import { landHeight, placeOf } from "@/lib/rooftopPlaces";

export function Backdrop({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const place = placeOf(pathname, useInTest());
  const [land, setLand] = useState<number | null>(null);
  const ambient = useQuery("settings.all").data?.ambient !== "off";

  useEffect(() => {
    const updateLand = () => setLand(Math.round(landHeight(window.innerWidth, window.innerHeight)));
    updateLand();
    window.addEventListener("resize", updateLand, { passive: true });
    return () => window.removeEventListener("resize", updateLand);
  }, []);

  return (
    <>
      {/* 1. Rooftop scene behind every app page (except /exam) */}
      {place !== null && <RooftopScene place={place} twinkle={ambient} />}
      {/* 2. Where a page that is leaving is drawn while it moves away (components/app/PageTravel.tsx) */}
      <div id="leaving-page" aria-hidden="true" />
      {/* 3. Page elements sit in front */}
      <div
        className="relative z-10 min-h-screen"
        style={land !== null ? ({ "--land": `${land}px` } as CSSProperties) : undefined}
      >
        {children}
      </div>
    </>
  );
}
