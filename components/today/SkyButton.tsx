"use client";
// The small quiet button that sits straight on the sky under Today's lamps and beside the routine's name.

import type { ReactNode } from "react";
import { Button } from "@/components/ui";
import { cx } from "@/components/utils/cx";

export function SkyButton({
  icon,
  href,
  onClick,
  pressed,
  className,
  children,
}: {
  icon?: ReactNode;
  href?: string;
  onClick?: () => void;
  pressed?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Button
      variant="soft"
      size="sm"
      icon={icon}
      href={href}
      onClick={onClick}
      aria-pressed={pressed}
      className={cx(
        "min-h-9! rounded-[9px]! bg-on-sky/12! px-3! text-sm! font-medium! text-on-sky! shadow-none! hover:bg-on-sky/20! focus-visible:bg-on-sky/20! max-[899px]:min-h-11!",
        className,
      )}
    >
      {children}
    </Button>
  );
}
