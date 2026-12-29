"use client";
// Top-right wooden "Edit plan" button and dropdown menu on Today, matching SectionNav's look.
// On phones it renders as a grid of buttons at the end of the page (`EditPlanGrid`).

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import {
  IconMenu,
  IconCalendar,
  IconCode,
  IconLink,
  IconList,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconSparkle,
  IconTrash,
  IconUnlink,
  IconUpload,
} from "@/components/icons";
import { Button, Heading } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { IsoDate } from "@/lib/dates";

export type EditPlanAction = {
  id: string;
  label: string;
  icon: "edit" | "json" | "link" | "upload" | "plan" | "add" | "unlink" | "list" | "again" | "remove" | "notes";
  href?: string;
  onClick?: () => void;
};

const ICONS = {
  edit: <IconPencil className="size-[18px] shrink-0" />,
  json: <IconCode className="size-[18px] shrink-0" />,
  link: <IconLink className="size-[18px] shrink-0" />,
  upload: <IconUpload className="size-[18px] shrink-0" />,
  plan: <IconCalendar className="size-[18px] shrink-0" />,
  add: <IconPlus className="size-[18px] shrink-0" />,
  list: <IconList className="size-[18px] shrink-0" />,
  unlink: <IconUnlink className="size-[18px] shrink-0" />,
  again: <IconRefresh className="size-[18px] shrink-0" />,
  remove: <IconTrash className="size-[18px] shrink-0" />,
  notes: <IconSparkle className="size-[18px] shrink-0" />,
};

export function buildPlanActions({
  hasQuestions,
  isLocked,
  onLinkQuestions,
  onUploadPlan,
  onAddMore,
  onUnlinkDay,
  onSeeTasks,
  onSeeItems,
}: {
  hasQuestions: boolean;
  isLocked: boolean;
  onLinkQuestions: () => void;
  onUploadPlan: () => void;
  onAddMore?: () => void;
  onUnlinkDay?: () => void;
  onSeeTasks?: () => void;
  onSeeItems?: () => void;
}): { day: EditPlanAction[]; plan: EditPlanAction[] } {
  const day: EditPlanAction[] = [];
  if (onSeeTasks) day.push({ id: "tasks", label: "See this day's tasks", icon: "list", onClick: onSeeTasks });
  if (onSeeItems) day.push({ id: "items", label: "See this day's items", icon: "list", onClick: onSeeItems });
  if (hasQuestions && isLocked && onAddMore) {
    day.push({ id: "add-more", label: "Add more items", icon: "add", onClick: onAddMore });
  } else if (hasQuestions && !isLocked && onUnlinkDay) {
    day.push({ id: "unlink", label: "Unlink items", icon: "unlink", onClick: onUnlinkDay });
  }
  const plan: EditPlanAction[] = [
    { id: "link", label: "Link items", icon: "link", onClick: onLinkQuestions },
    { id: "json", label: "Change days with JSON", icon: "json", href: "/plan/list?open=days" },
    { id: "whole", label: "Edit every day", icon: "edit", href: "/plan/list" },
    { id: "upload", label: "Upload a plan", icon: "upload", onClick: onUploadPlan },
  ];
  return { day, plan };
}

export function EditPlanMenu({
  actions,
  label = "Edit plan",
  className,
}: {
  actions: { day: EditPlanAction[]; plan: EditPlanAction[] };
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const items = [...(wrapRef.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [])];
        if (!items.length) return;
        event.preventDefault();
        event.stopPropagation();
        const current = items.indexOf(document.activeElement as HTMLElement);
        const step = event.key === "ArrowDown" ? 1 : current < 0 ? 0 : -1;
        items[(current + step + items.length) % items.length]?.focus();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open]);

  const itemClass =
    "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-3 py-2 text-left font-body text-sm font-medium whitespace-nowrap text-cream no-underline transition-colors duration-150 hover:bg-wood focus-visible:bg-wood focus-visible:outline-none";

  const renderItem = (item: EditPlanAction) => {
    if (item.href) {
      return (
        <NextLink key={item.id} href={item.href} data-menu-item className={itemClass} onClick={() => setOpen(false)}>
          {ICONS[item.icon]}
          <span>{txt(item.label)}</span>
        </NextLink>
      );
    }
    return (
      <button
        key={item.id}
        type="button"
        data-menu-item
        className={itemClass}
        onClick={() => {
          setOpen(false);
          item.onClick?.();
        }}
      >
        {ICONS[item.icon]}
        <span>{txt(item.label)}</span>
      </button>
    );
  };

  return (
    <div ref={wrapRef} className={cx("relative w-fit", className)}>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((was) => !was)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[13px] bg-wood-dark px-4 font-body text-sm font-medium whitespace-nowrap text-cream shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-colors duration-150 hover:bg-wood focus-visible:bg-wood focus-visible:outline-none"
      >
        <IconMenu className="size-[18px]" />
        <span>{txt(label)}</span>
      </button>

      <div
        role="menu"
        aria-label={label}
        className={cx(
          "absolute top-[calc(100%+8px)] right-0 z-30 min-w-[230px] origin-top-right rounded-[13px] bg-wood-dark p-1.5 shadow-[0_6px_0_color-mix(in_srgb,var(--wood-dark)_65%,black),0_14px_28px_rgba(0,0,0,0.28)] transition-[opacity,transform] duration-[180ms] ease-out motion-reduce:transition-none",
          open ? "pointer-events-auto scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0",
        )}
      >
        {actions.day.length > 0 && (
          <>
            {actions.day.map(renderItem)}
            <div className="my-1 h-px bg-cream/15" aria-hidden="true" />
          </>
        )}
        {actions.plan.map(renderItem)}
      </div>
    </div>
  );
}

/** Phone layout of the actions: a simple grid of buttons at the end of the page, or in a pop-up (`plain`). */
export function EditPlanGrid({
  actions,
  plain = false,
  className,
}: {
  actions: { day: EditPlanAction[]; plan: EditPlanAction[] };
  plain?: boolean;
  className?: string;
}) {
  const all = [...actions.day, ...actions.plan];
  return (
    <section className={cx("grid gap-2.5", className)} aria-label={plain ? undefined : "Change your plan"}>
      {!plain && (
        <Heading level={2} className="text-lg text-on-sky!">
          Change your plan
        </Heading>
      )}
      <div className="grid grid-cols-2 gap-2 max-[420px]:grid-cols-1">
        {all.map((item) => (
          <Button
            key={item.id}
            variant="soft"
            size="sm"
            icon={ICONS[item.icon]}
            href={item.href}
            onClick={item.onClick}
            className={cx("min-h-11 justify-start!", !plain && "bg-on-sky/12! text-on-sky! hover:bg-on-sky/20!")}
          >
            {item.label}
          </Button>
        ))}
      </div>
    </section>
  );
}
