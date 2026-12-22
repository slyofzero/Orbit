// /hub: Orbit Hub, the ready-made plans and question banks that come with the app (components/hub/HubPage.tsx).
import { Suspense } from "react";
import { HubPage } from "@/components/hub/HubPage";

/** useSearchParams (the shelf and the filter) needs a Suspense boundary. */
export default function Hub() {
  return (
    <Suspense fallback={null}>
      <HubPage />
    </Suspense>
  );
}
