"use client";
// The pop-up for moving the user's saved data to a new version of the database (lib/platform/upgrade.ts). It can't be
// closed: it asks, shows what is happening while the data moves, and then says how it went. Every open tab shows it;
// the tab that holds the database does the work. Any future change to the tables uses it as it is.

import { useEffect } from "react";
import { Moment } from "@/components/app/Moment";
import { IconCheck } from "@/components/icons";
import { Button, Callout, ProgressBar, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { closeUpgrade, startUpgrade } from "@/lib/db/client";
import type { UpgradeState } from "@/lib/db/protocol";
import { movedText } from "@/lib/upgradeText";

export function UpgradeDialog({
  state,
  error = null,
  rescue = null,
  onStart = startUpgrade,
  onDone = closeUpgrade,
  onRetry = () => window.location.reload(),
  contained = false,
}: {
  state: UpgradeState | null;
  error?: string | null;
  rescue?: File | null; // everything the user has, to save when the move failed
  onStart?: () => void;
  onDone?: () => void;
  onRetry?: () => void;
  contained?: boolean; // fills its parent instead of locking the whole window (the /dev/components demo)
}) {
  const phase = state?.phase;
  // closing the tab half-way loses nothing, but it starts again from the beginning
  useEffect(() => {
    if (phase !== "running" || contained) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [phase, contained]);

  if (!state) return null;
  const save = () => {
    if (!rescue) return;
    const url = URL.createObjectURL(rescue);
    const a = document.createElement("a");
    a.href = url;
    a.download = rescue.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Moment
      role="dialog"
      contained={contained}
      title={
        {
          ask: "Orbit has a new database",
          running: "Moving your data",
          done: "Everything is in its new place",
          failed: "Your data couldn't be moved",
          waiting: "Close your other Orbit tabs",
          deleted: "Your old database is gone",
        }[state.phase]
      }
      actions={
        state.phase === "ask" ? (
          <Button variant="primary" className="max-sm:min-h-11" onClick={onStart}>
            Proceed
          </Button>
        ) : state.phase === "done" || state.phase === "deleted" ? (
          <Button variant="primary" className="max-sm:min-h-11" onClick={onDone}>
            Open Orbit
          </Button>
        ) : state.phase === "failed" ? (
          <>
            {rescue && (
              <Button variant="soft" className="max-sm:min-h-11" onClick={save}>
                Download my data
              </Button>
            )}
            <Button variant="primary" className="max-sm:min-h-11" onClick={onRetry}>
              Try again
            </Button>
          </>
        ) : undefined
      }
    >
      {state.phase === "ask" && (
        <>
          <Text>
            {
              "The way Orbit stores your data has changed, so everything you have needs to move to the new database once. Nothing is sent anywhere: it all happens inside this browser."
            }
          </Text>
          <Text block>
            {
              "- It can take a minute or two. Keep this tab open until it's done.\n- Everything is checked before the old copy is deleted. If anything goes wrong, your data stays as it was.\n- Close any other Orbit tabs first."
            }
          </Text>
        </>
      )}

      {state.phase === "running" && (
        <>
          <ProgressBar value={Math.round(state.done * 100)} label="Moving your data" showLabel={false} tone="special" />
          <Text variant="small" className="text-gray">{`${Math.round(state.done * 100)}% · Keep this tab open.`}</Text>
          <Steps state={state} />
        </>
      )}

      {state.phase === "done" && (
        <>
          <Text>{movedText(state.moved)}</Text>
          {!!state.moved?.skipped && (
            <Callout tone="warn">
              {`${state.moved.skipped} restore point${state.moved.skipped === 1 ? "" : "s"} couldn't be read, so ${state.moved.skipped === 1 ? "it was" : "they were"} left out. Your data itself is complete.`}
            </Callout>
          )}
        </>
      )}

      {state.phase === "failed" && (
        <>
          <Text>
            {
              "Something went wrong on the way, so nothing was changed. **Your data is safe**, exactly where it was before."
            }
          </Text>
          <Text>
            {rescue
              ? `Try again first. If it fails again, download your data to keep a copy.${rescue.name.endsWith(".json") ? " Orbit can import that file." : ""}`
              : "Close other Orbit tabs, make sure this device has free space, and try again."}
          </Text>
          <Text variant="small" className="text-gray">{`What went wrong: ${error ?? "unknown error"}`}</Text>
        </>
      )}

      {state.phase === "deleted" && (
        <Text>
          {
            "Your data and restore points moved to the new database on an earlier visit, so Orbit deleted the old copy to free up space. Nothing else changed."
          }
        </Text>
      )}

      {state.phase === "waiting" && (
        <Text>
          {
            "Another tab is still running the older Orbit and is using your data. Close it, and this tab carries on by itself."
          }
        </Text>
      )}
    </Moment>
  );
}

/** The steps: done, being done (with how far it is), still to come. */
function Steps({ state }: { state: UpgradeState }) {
  return (
    <ul className="grid gap-2" aria-live="polite">
      {state.steps.map((label, i) => {
        const now = i === state.step;
        return (
          <li key={i} className={cx("flex items-center gap-2.5", i > state.step && "text-gray")}>
            <span
              aria-hidden
              className={cx(
                "grid size-5 shrink-0 place-items-center rounded-full border-2",
                i < state.step ? "border-green text-green" : now ? "border-accent" : "border-line",
              )}
            >
              {i < state.step && <IconCheck className="size-3" />}
              {now && <span className="size-2 rounded-full bg-accent motion-safe:animate-pulse" />}
            </span>
            <Text className={cx(now && "font-semibold")}>
              {now && state.detail ? `${label} (${state.detail})` : label}
            </Text>
          </li>
        );
      })}
    </ul>
  );
}
