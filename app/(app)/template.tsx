"use client";
// A template (unlike a layout) is created again on every navigation, so PageTravel can move the leaving page
// picture and arriving page together on the rooftop stage's clock. A change of query string on the same path
// (excluding `day`) fades in without travelling.

import { Suspense, type ReactNode } from "react";
import { PageTravel } from "@/components/app/PageTravel";

export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <PageTravel>{children}</PageTravel>
    </Suspense>
  );
}
