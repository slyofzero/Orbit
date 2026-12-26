"use client";
// Asks once per visit whether Orbit may show notifications (setting `desktop_notices`, on from the start): the browser's
// own Allow / Block question, with a toast saying what it is for. Once answered it never comes back; Settings → Study →
// Notices outside Orbit changes it. Shows nothing itself. Never over a mock test or strict practice.
// Chrome and Edge let a page ask as it opens; Firefox and Safari only inside a click, so there the first one asks.

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useToast } from "@/components/ui";
import { askDesktop } from "@/components/utils/desktopNotice";
import { useQuery } from "@/lib/db/client";
import { useStrictState } from "@/lib/global";

const STAY_MS = 15_000;
let asked = false; // since the page was loaded: closing the question without an answer isn't asked again right away

export function AskNotices() {
  const s = useQuery("settings.all").data;
  const wanted = s?.desktop_notices === "on" && (s.nudges !== "off" || s.routine_reminders !== "off");
  const strict = useStrictState() !== "off";
  const exam = usePathname().startsWith("/exam");
  const toast = useToast();
  useEffect(() => {
    if (!wanted || strict || exam || asked) return;
    if (typeof Notification === "undefined" || Notification.permission !== "default") return;
    const ask = () => {
      if (asked) return;
      asked = true;
      toast(
        "Your browser is asking about notifications. **Allow** them and Orbit can remind you while you are in another tab or app; **Block** keeps reminders inside Orbit.",
        "neutral",
        undefined,
        STAY_MS,
      );
      void askDesktop().catch((e) => console.warn("Notifications:", e));
    };
    if ("userAgentData" in navigator) return ask(); // Chrome, Edge and the like
    window.addEventListener("click", ask, { once: true });
    return () => window.removeEventListener("click", ask);
  }, [wanted, strict, exam, toast]);
  return null;
}
