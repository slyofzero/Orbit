"use client";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TurnSlot } from "@/components/books/turnSlot";
import { cx } from "@/components/utils/cx";

/** Wraps the right page of an open book; plays a blank turning sheet on desktop when `pageKey` changes. */
export function BookPage({
  pageKey,
  direction = "forward",
  children,
  className,
}: {
  pageKey: string | number;
  direction?: "forward" | "back";
  children: ReactNode;
  className?: string;
}) {
  const slot = useContext(TurnSlot);
  const prevKeyRef = useRef<string | number>(pageKey);
  const [turn, setTurn] = useState<{ id: number; direction: "forward" | "back" } | null>(null);

  useEffect(() => {
    if (prevKeyRef.current === pageKey) return;
    prevKeyRef.current = pageKey;
    const wide = window.matchMedia("(min-width: 900px)").matches;
    if (!wide || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setTurn((prev) => ({ id: (prev?.id ?? 0) + 1, direction }));
  }, [pageKey, direction]);

  return (
    <div className={cx("relative min-h-0 flex-1", className)}>
      {children}
      {slot &&
        turn &&
        createPortal(
          <div
            key={turn.id}
            onAnimationEnd={() => setTurn(null)}
            className={cx(
              "absolute inset-0 rounded-[48%_5px_5px_48%/17px_5px_5px_17px] border-l-2 border-book-line",
              "bg-[linear-gradient(to_left,var(--book-paper)_72%,color-mix(in_srgb,var(--book-paper-2)_80%,var(--book-line))_94%,color-mix(in_srgb,var(--book-line)_70%,var(--wood-dark)))]",
              turn.direction === "forward" ? "bk-turn-fwd" : "bk-turn-back",
            )}
          />,
          slot,
        )}
    </div>
  );
}
