"use client";
// Drag-and-droppable "Up next" queue list shared by Songs, Audio, and Local Playlists.

import { useState } from "react";
import { IconGrip, IconSkip, IconX } from "@/components/icons";
import { Button, IconButton, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

export interface QueueListItem {
  key: string;
  name: string;
  meta?: string;
}

export function QueueList({
  items,
  onMove,
  onRemove,
  onPlayNext,
  onClear,
}: {
  items: readonly QueueListItem[];
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onPlayNext: () => void;
  onClear: () => void;
}) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  if (items.length === 0) return null;

  const reset = () => {
    setDragIdx(null);
    setOverIdx(null);
  };

  return (
    <div className="grid min-w-0 gap-1.5 rounded-[12px] border border-line bg-sheet-2/35 p-3">
      <div className="flex items-center justify-between gap-2">
        <Text variant="small" className="font-bold text-ink">
          {`Up next (${items.length})`}
        </Text>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" shape="box" icon={<IconSkip />} onClick={onPlayNext}>
            Play next
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear}>
            Clear
          </Button>
        </div>
      </div>
      <div className="grid min-w-0 gap-1">
        {items.map((item, idx) => {
          const dragging = dragIdx === idx;
          const over = overIdx === idx && dragIdx !== null && dragIdx !== idx;
          return (
            <div
              key={item.key}
              draggable
              onDragStart={(e) => {
                setDragIdx(idx);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(idx));
              }}
              onDragOver={(e) => {
                if (dragIdx === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overIdx !== idx) setOverIdx(idx);
              }}
              onDragLeave={() => {
                if (overIdx === idx) setOverIdx(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragIdx ?? Number(e.dataTransfer.getData("text/plain"));
                if (Number.isInteger(from) && from !== idx) onMove(from, idx);
                reset();
              }}
              onDragEnd={reset}
              className={cx(
                "flex min-w-0 cursor-grab items-center justify-between gap-2 rounded-[8px] bg-sheet/70 px-2.5 py-1.5 transition-colors active:cursor-grabbing",
                dragging && "opacity-45",
                over && "bg-accent-soft/50 shadow-[inset_0_0_0_1px_var(--accent)]",
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <IconGrip className="size-3.5 shrink-0 text-gray" aria-hidden="true" />
                <span title={item.name} className="min-w-0 truncate text-[12.5px] font-medium text-ink">
                  {item.name}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {item.meta && <span className="font-mono text-[11px] text-gray tabular-nums">{item.meta}</span>}
                <IconButton label={`Remove ${item.name} from queue`} size="sm" onClick={() => onRemove(idx)}>
                  <IconX className="size-3.5" />
                </IconButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
