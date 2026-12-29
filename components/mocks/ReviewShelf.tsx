"use client";
// Wooden shelf of three props for a mock attempt review: Copy for AI, Download, and Take it again.

import { useState } from "react";
import { Link, copyText } from "@/components/ui";
import { cx } from "@/components/utils/cx";

function ShelfButton({
  label,
  onClick,
  href,
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
}) {
  const cls = cx(
    "group relative flex min-w-0 cursor-pointer flex-col items-center justify-end gap-1.5 rounded-[6px] px-1 pt-1 sm:min-w-[92px] sm:px-2 pb-2 text-center focus-visible:outline-none",
  );
  const content = (
    <>
      <span className="transition-transform duration-200 group-hover:-translate-y-1 group-focus-visible:-translate-y-1">
        {children}
      </span>
      <span className="relative z-10 inline-flex min-h-[28px] items-center justify-center rounded-[5px] bg-wood-dark px-2 py-1 font-body text-sm font-medium whitespace-nowrap text-cream sm:px-2.5 shadow-[0_2px_0_rgba(0,0,0,0.28)] transition-colors group-hover:bg-accent group-hover:text-on-accent">
        {label}
      </span>
    </>
  );

  if (href) {
    return (
      <Link href={href} variant="subtle" className={cls}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  );
}

export function ReviewShelf({
  getCopyText,
  onDownload,
  againHref,
}: {
  getCopyText: () => string;
  onDownload: () => void;
  againHref?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyText(getCopyText());
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section
      aria-label="This attempt"
      className="relative inline-flex max-w-full flex-wrap items-end justify-center gap-2 pb-1 sm:gap-3"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[16px] h-[10px] rounded-[4px] bg-wood shadow-[0_4px_0_var(--wood-dark)]"
      />
      <ShelfButton label={copied ? "Copied" : "Copy for AI"} onClick={handleCopy}>
        <svg
          viewBox="0 0 64 60"
          className="h-[52px] w-[56px]"
          aria-hidden="true"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 8H46V58H12Z" fill="#fff0d0" />
          <path d="M19 20h20M19 28h20M19 36h11" stroke="#8d5236" strokeWidth={2.5} />
          <path d="M48 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#f6b64b" />
        </svg>
      </ShelfButton>

      <ShelfButton label="Download" onClick={onDownload}>
        <svg
          viewBox="0 0 64 60"
          className="h-[52px] w-[56px]"
          aria-hidden="true"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M32 6V32M22 23l10 10 10-10" stroke="#c8482c" strokeWidth={5} />
          <path d="M5 34H59L55 58H9Z" fill="#b9774a" />
          <path d="M8 43H56" stroke="#8d5236" strokeWidth={2.5} />
        </svg>
      </ShelfButton>

      {againHref && (
        <ShelfButton label="Take it again" href={againHref}>
          <svg
            viewBox="0 0 64 60"
            className="h-[52px] w-[56px]"
            aria-hidden="true"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx={32} cy={34} r={24} fill="#c8482c" />
            <circle cx={32} cy={34} r={17} fill="#fff0d0" />
            <path d="M32 23V34H40" stroke="#38251f" strokeWidth={3.5} />
            <path d="M8 14l9-8M56 14l-9-8" stroke="#f6b64b" strokeWidth={6} />
          </svg>
        </ShelfButton>
      )}
    </section>
  );
}
