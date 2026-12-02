"use client";
// Keeps the browser tab's title in step with the page, its tab (`?tab=`) and whatever the page adds about
// itself (usePageDetail: a topic or mock name). Mounted once, in the root layout. Titles: lib/pageTitle.ts.
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAtomValue } from "jotai";
import { pageDetailAtom } from "@/lib/global";
import { pageTitle } from "@/lib/pageTitle";

export function PageTitle() {
  const pathname = usePathname();
  const params = useSearchParams();
  const detail = useAtomValue(pageDetailAtom);

  useEffect(() => {
    document.title = pageTitle(pathname, new URLSearchParams(params.toString()), detail);
  }, [pathname, params, detail]);

  return null;
}
