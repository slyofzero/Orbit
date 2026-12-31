"use client";
// The plus on a song or sound: puts it last in the queue. Off while that would only repeat what comes just before it.

import { IconPlus } from "@/components/icons";
import { IconButton, useToast } from "@/components/ui";

/** `blocked`: it is what plays, or the last in the queue. `length`: how long it will play, for sounds without an end. */
export function QueueButton({
  name,
  queue,
  blocked,
  length,
  onQueue,
}: {
  name: string;
  queue: readonly string[];
  blocked: boolean;
  length?: string;
  onQueue: () => boolean;
}) {
  const toast = useToast();
  const note = length ? ` (${length})` : "";
  const label = !blocked
    ? `Queue ${name}${note}`
    : queue.length > 0
      ? `${name} is already last in queue`
      : `${name} is currently playing`;
  return (
    <IconButton
      label={label}
      size="sm"
      disabled={blocked}
      onClick={() => {
        if (onQueue()) toast(`Queued **${name}**${note}`, "success");
      }}
      className="size-7 shrink-0"
    >
      <IconPlus className="size-3.5" />
    </IconButton>
  );
}
