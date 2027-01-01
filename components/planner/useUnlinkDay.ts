"use client";
import { useToast } from "@/components/ui";
import { useMutation } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";

/** "Unlink this day": takes a day's linked questions off it, with Undo on the toast. */
export function useUnlinkDay(today: IsoDate, hour: number) {
  const toast = useToast();
  const { run: unlinkDay } = useMutation("plan.unlinkDay");
  const { run: relinkDay } = useMutation("plan.relinkDay");
  return async (dayId: string) => {
    const r = await unlinkDay({ dayId, today, hour });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    toast(`Unlinked **${r.links.length}** question${r.links.length === 1 ? "" : "s"} from this day.`, "neutral", {
      label: "Undo",
      onClick: async () => {
        const u = await relinkDay({ dayId: r.dayId, links: r.links, ticks: r.ticks, today, hour });
        if (u && !u.ok) toast(`Couldn't undo: ${u.error}`, "error");
      },
    });
  };
}
