"use client";
// /exam shows two things: a mock test's instructions (?mock=<id>, with the menu and the sky) and the test itself
// (?attempt=<id>, which takes the whole window). <TestWatch> reads which one it is, so the frame around the pages can
// tell them apart without reading the address itself.

import { useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { atom, useAtomValue, useSetAtom } from "jotai";

/** true = /exam is open without a test running on it. Until it is known, /exam counts as a running test. */
const beforeAtom = atom(false);

/** Whether a mock test is on screen. */
export function useInTest() {
  const path = usePathname();
  const before = useAtomValue(beforeAtom);
  return (path === "/exam" || path.startsWith("/exam/")) && !before;
}

/** Mounted once, in app/(app)/layout.tsx, inside a Suspense (it reads the query string). */
export function TestWatch() {
  const path = usePathname();
  const attempt = useSearchParams().get("attempt");
  const set = useSetAtom(beforeAtom);
  useLayoutEffect(() => set(path === "/exam" && !attempt), [set, path, attempt]);
  return null;
}
