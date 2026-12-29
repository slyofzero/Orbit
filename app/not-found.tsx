// A wrong address: the same rooftop as the rest of the app, with a way back.

import AppLayout from "@/app/(app)/layout";
import { SkyPage } from "@/components/app/SkyPage";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <AppLayout>
      <SkyPage title="Nothing on this rooftop" sub="The link is old or mistyped. Your data is safe.">
        <Button variant="primary" href="/today">
          Go to Today
        </Button>
      </SkyPage>
    </AppLayout>
  );
}
