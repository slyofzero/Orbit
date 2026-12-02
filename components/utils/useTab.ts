"use client";
// A page's tabs live in the address (v1): /planner?tab=full_plan. Clicking a tab pushes the new address,
// so Back goes to the previous tab; an address with no (or an unknown) tab shows the first one.
// The page using this must sit inside a <Suspense> boundary (Next requires it for useSearchParams).
//
// The address is changed with the browser's own history.pushState, not router.push: Next keeps
// useSearchParams in step with it, and the tab changes at once. router.push would first fetch the page
// from the server again (the same static page for every tab) and the click would hang on a slow network.

import { usePathname, useSearchParams } from "next/navigation";

/** Puts new search params in the address without asking the server (Back still works). */
export function pushQuery(pathname: string, params: URLSearchParams) {
  const q = params.toString();
  window.history.pushState(null, "", q ? `${pathname}?${q}` : pathname);
}

export function useTab<T extends string>(tabs: readonly T[], first: T): [T, (t: T) => void] {
  const sp = useSearchParams();
  const pathname = usePathname();
  const raw = sp.get("tab");
  const tab = (tabs as readonly string[]).includes(raw ?? "") ? (raw as T) : first;
  const setTab = (t: T) => {
    if (t === tab) return;
    const p = new URLSearchParams(sp.toString());
    p.set("tab", t);
    pushQuery(pathname, p);
  };
  return [tab, setTab];
}
