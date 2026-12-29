"use client";
// Practice's four sections, each a page of its own: Topics (/practice: subjects and topics to practise), Programming
// (/practice/programming: code questions), Mocks (/practice/mocks: full-length and quick tests) and Bookmarks
// (/practice/bookmarks: the questions you bookmarked, with why). A section with nothing loaded shows how to load some
// instead (PracticeOnboarding). Each section draws its own page: Topics is the shelf on the rooftop's wall, the others
// stand in the sky (components/app/SkyPage.tsx).

import { Suspense, useState } from "react";
import { ImportCelebration, type Celebration } from "@/components/practice/ImportCelebration";
import { BookmarksTab } from "@/components/practice/BookmarksTab";
import { MocksTab } from "@/components/practice/MocksTab";
import { PracticeOnboarding } from "@/components/practice/PracticeOnboarding";
import { ProgrammingTab } from "@/components/practice/ProgrammingTab";
import { PracticeShelf } from "@/components/practice/PracticeShelf";
import { Loading } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { tabEmpty, type PracticePageTab } from "@/lib/practice";

/** useSearchParams (the sections keep their filters in the address) needs a Suspense boundary. */
export function PracticeSections({ section }: { section: PracticePageTab }) {
  return (
    <Suspense fallback={null}>
      <Practice tab={section} />
    </Suspense>
  );
}

function Practice({ tab }: { tab: PracticePageTab }) {
  const { data: counts } = useQuery("practice.counts");
  const [loaded, setLoaded] = useState<Celebration | null>(null); // what was just imported: plays the transition
  if (!counts) return <Loading label="Loading your questions…" />;
  const empty = tab !== "bookmarks" && tabEmpty(tab, counts);
  return (
    <>
      {empty ? (
        <PracticeOnboarding kind={tab} onLoaded={setLoaded} />
      ) : tab === "topics" ? (
        <PracticeShelf />
      ) : tab === "programming" ? (
        <ProgrammingTab />
      ) : tab === "bookmarks" ? (
        <BookmarksTab />
      ) : (
        <MocksTab />
      )}
      {/* plays over the page while the freshly loaded section fills in underneath */}
      {loaded && <ImportCelebration summary={loaded} onDone={() => setLoaded(null)} />}
    </>
  );
}
