"use client";

import { atom, useAtom } from "jotai";

/** Which mark the Orbit logo shows as its O (index into the marks with `asO`, components/brand/OrbitLogo.tsx).
 *  null until LogoClock (in the root layout) picks one on load. */
export const logoAtom = atom<number | null>(null);

/** The current logo mark, shared by every OrbitLogo and the favicon. */
export function useLogo() {
  const [logo, setLogo] = useAtom(logoAtom);
  return { logo, setLogo };
}
