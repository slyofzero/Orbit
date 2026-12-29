"use client";
// Copies text to the clipboard. On success the icon turns into a ✓ (and the label into "Copied!")
// for a moment; if the browser refuses, it shows ✗ and "Couldn't copy" instead.

import { useEffect, useRef, useState } from "react";
import { IconCheck, IconCopy, IconX } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import {
  BUTTON_BASE,
  BUTTON_SHAPE,
  BUTTON_SIZE,
  BUTTON_VARIANT,
  BUTTON_VARIANT_FLAT,
  iconButtonClass,
} from "@/components/ui/Button";
import { txt } from "@/components/utils/txt";

type State = "idle" | "copied" | "failed";
const SHOW_MS = 1600;

/** Copies `text`; uses the Clipboard API, falling back to the old copy command where it is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** `text` may be a function, so large text is only built when clicked.
 *  Without `label` it is a round icon button; with `label` it is a normal button with text.
 *  tone: match = sits in the page's own colours (default) · contrast = inverted (dark on a light theme,
 *  light on a dark one) so it stands out; `variant` then only matters for its size / shape. */
export function CopyButton({
  text,
  label,
  copiedLabel = "Copied!",
  size = "md",
  variant = "soft",
  tone = "match",
  hint,
  onCopied,
}: {
  text: string | (() => string);
  label?: string;
  copiedLabel?: string;
  size?: "sm" | "md";
  variant?: "soft" | "ghost" | "primary";
  tone?: "match" | "contrast";
  /** icon-only: what it copies, shown on hover and read out while idle (default "Copy") */
  hint?: string;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<State>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const click = async () => {
    const ok = await copyText(typeof text === "function" ? text() : text);
    setState(ok ? "copied" : "failed");
    if (ok) onCopied?.();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), SHOW_MS);
  };

  const icon =
    state === "copied" ? <IconCheck key="ok" /> : state === "failed" ? <IconX key="no" /> : <IconCopy key="copy" />;
  const said = state === "copied" ? copiedLabel : state === "failed" ? "Couldn't copy" : (label ?? hint ?? "Copy");

  // colours: the variant's (or the inverted look) while idle; green once copied, red if the browser refused
  const colours =
    tone === "contrast"
      ? state === "copied"
        ? "bg-green text-sheet"
        : state === "failed"
          ? "bg-red text-sheet"
          : "bg-ink text-sheet enabled:hover:bg-ink-2 enabled:focus-visible:bg-ink-2"
      : state === "copied"
        ? variant === "primary"
          ? "bg-green text-sheet"
          : "bg-green-soft text-green"
        : state === "failed"
          ? "bg-red-soft text-red"
          : label
            ? (size === "sm" ? BUTTON_VARIANT_FLAT : BUTTON_VARIANT)[variant]
            : variant === "ghost"
              ? "bg-transparent text-ink enabled:hover:bg-sheet-2 enabled:focus-visible:bg-sheet-2"
              : "bg-sheet-2 text-ink enabled:hover:bg-line enabled:focus-visible:bg-line";

  return (
    <button
      type="button"
      onClick={click}
      title={label ? undefined : said}
      aria-label={label ? undefined : said}
      className={cx(
        label
          ? cx(BUTTON_BASE, size === "sm" ? BUTTON_SHAPE.box : BUTTON_SHAPE.pill, BUTTON_SIZE[size])
          : iconButtonClass(size, variant === "ghost" ? "ghost" : "outline", false),
        colours,
      )}
    >
      <span className="inline-grid place-items-center [&_svg]:animate-copy-pop" aria-hidden="true">
        {icon}
      </span>
      {label && <span>{txt(said)}</span>}
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Could not copy" : ""}
      </span>
    </button>
  );
}
