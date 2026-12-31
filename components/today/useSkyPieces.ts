"use client";
// Which tasks float round the moon. A tick is seen in its place for a moment before the next task takes it.

import { useEffect, useMemo, useState } from "react";
import { skyPick, skyRest } from "@/lib/todayScene";

const SWAP_MS = 1300;

export function useSkyPieces<T extends { id: string; done: boolean }>(
  date: string,
  tasks: readonly T[],
): { pieces: { task: T; index: number }[]; rest: string | null } {
  const done = useMemo(() => tasks.map((task) => task.done), [tasks]);
  const scope = useMemo(() => [date, ...tasks.map((task) => task.id)].join(" "), [date, tasks]);
  const wanted = useMemo(() => skyPick(done), [done]);
  const [held, setHeld] = useState({ scope, shown: wanted });

  // another day, or its tasks changed: no waiting
  const shown = held.scope === scope ? held.shown : wanted;
  const isSame = held.scope === scope && held.shown.join() === wanted.join();

  useEffect(() => {
    if (isSame) return;
    const timer = setTimeout(() => setHeld({ scope, shown: wanted }), held.scope === scope ? SWAP_MS : 0);
    return () => clearTimeout(timer);
  }, [isSame, scope, wanted, held.scope]);

  return { pieces: shown.map((index) => ({ task: tasks[index], index })), rest: skyRest(done, shown) };
}
