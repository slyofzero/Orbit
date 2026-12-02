"use client";

import { useEffect } from "react";
import { atom, useSetAtom } from "jotai";

/** What the current page adds to the browser tab's title (a topic or mock name), or null. Read by
 *  PageTitle (components/app/PageTitle.tsx); titles themselves: lib/pageTitle.ts. */
export const pageDetailAtom = atom<string | null>(null);

/** Put `detail` at the front of the tab's title while the calling page is shown. */
export function usePageDetail(detail: string | null | undefined) {
  const set = useSetAtom(pageDetailAtom);
  useEffect(() => {
    set(detail ?? null);
    return () => set(null);
  }, [detail, set]);
}
