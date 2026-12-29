"use client";
// Shows the page, unless the database could not open (`useDbStatus().role === "failed"`). Then every save would
// fail later with a puzzling toast ("Couldn't save: Security error when calling GetDirectory"), so the page is
// swapped for a plain explanation instead. The usual cause is a browser that refuses private file storage (OPFS):
// a private / incognito window (Firefox), or site data blocked for this site.
// It also shows the pop-up that moves the user's data to a new version of the database (UpgradeDialog), over the page.

import type { ReactNode } from "react";
import { Moment } from "@/components/app/Moment";
import { UpgradeDialog } from "@/components/app/UpgradeDialog";
import { Button, Text } from "@/components/ui";
import { useDbStatus } from "@/lib/db/client";

export function StorageGate({ children }: { children: ReactNode }) {
  const status = useDbStatus();
  if (status.upgrade?.phase === "failed")
    return <UpgradeDialog state={status.upgrade} error={status.error} rescue={status.rescue} />;
  if (status.role !== "failed")
    return (
      <>
        {children}
        <UpgradeDialog state={status.upgrade} />
      </>
    );
  return (
    <Moment
      role="alert"
      title="Orbit can't save in this window"
      subtitle="Orbit keeps everything you do inside your browser, and this browser said no."
      actions={
        <Button variant="primary" className="max-sm:min-h-11" onClick={() => window.location.reload()}>
          Reload
        </Button>
      }
    >
      <Text>{"This usually means one of two things:"}</Text>
      <Text block>
        {
          "- You are in a **private or incognito window**. Some browsers (Firefox, for one) don't let sites store files there. Open Orbit in a normal window.\n- Your browser **blocks site data** for this site, or deletes it when it closes. Allow cookies and site data for this site, then reload."
        }
      </Text>
      <Text variant="small" className="text-gray">{`What the browser said: ${status.error ?? "unknown error"}`}</Text>
    </Moment>
  );
}
