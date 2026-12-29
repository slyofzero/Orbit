"use client";
import Link from "next/link";
import type { ComponentType } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type WallThingKind = "mocks" | "code" | "bookmarks" | "pack";

export type WallThingItem = {
  kind: WallThingKind;
  label: string;
  href?: string;
  onOpen?: () => void;
};

function MockClockArt() {
  return (
    <svg
      viewBox="0 0 90 84"
      className="block h-[clamp(56px,10.5dvh,84px)] w-auto overflow-visible transition-transform duration-200 max-[899px]:h-[46px] [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.2))]"
      aria-hidden="true"
    >
      <path d="M27 72L20 83M63 72L70 83" stroke="var(--wood-dark)" strokeWidth={6} strokeLinecap="round" />
      <g className="wt-ring">
        <path d="M45 12V4M39 4H51" stroke="var(--wood-dark)" strokeWidth={4} strokeLinecap="round" />
        <path d="M14 26A16 16 0 0 1 38 11Z" fill="var(--glow)" />
        <path d="M76 26A16 16 0 0 0 52 11Z" fill="var(--glow)" />
      </g>
      <circle cx={45} cy={45} r={32} fill="var(--brick)" />
      <circle cx={45} cy={45} r={24} fill="var(--cream)" />
      <path d="M45 26V29M45 61V64M26 45H29M61 45H64" stroke="#5a3d33" strokeWidth={3} strokeLinecap="round" />
      <path d="M45 45V32M45 45L55 51" stroke="#38251f" strokeWidth={4} strokeLinecap="round" />
      <circle cx={45} cy={45} r={3.5} fill="#38251f" />
    </svg>
  );
}

function CodeMonitorArt() {
  return (
    <svg
      viewBox="0 0 96 84"
      className="block h-[clamp(56px,10.5dvh,84px)] w-auto overflow-visible transition-transform duration-200 max-[899px]:h-[46px] [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.2))]"
      aria-hidden="true"
    >
      <rect x={8} y={4} width={80} height={60} rx={8} fill="var(--cream)" />
      <rect x={16} y={11} width={64} height={41} rx={5} fill="#2b2236" />
      <path
        d="M25 23L33 30L25 37"
        fill="none"
        stroke="#8fd6a4"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="wt-blink">
        <path d="M40 38H52" stroke="#8fd6a4" strokeWidth={4} strokeLinecap="round" />
      </g>
      <circle cx={76} cy={58} r={2.6} fill="var(--brick)" />
      <rect x={16} y={56} width={22} height={3} rx={1.5} fill="#000000" fillOpacity={0.15} />
      <path d="M36 64H60L64 72H32Z" fill="#cdb38a" />
      <rect x={2} y={72} width={92} height={12} rx={4} fill="var(--cream)" />
      <path
        d="M10 78H70M76 78H86"
        stroke="#000000"
        strokeOpacity={0.19}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray="5 4"
      />
    </svg>
  );
}

function BookmarksPileArt() {
  return (
    <svg
      viewBox="0 0 96 84"
      className="block h-[clamp(56px,10.5dvh,84px)] w-auto overflow-visible transition-transform duration-200 max-[899px]:h-[46px] [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.2))]"
      aria-hidden="true"
    >
      <rect x={6} y={64} width={82} height={20} rx={4} fill="var(--pond)" />
      <rect x={14} y={68} width={74} height={12} rx={2} fill="#fff3dc" />
      <rect x={14} y={44} width={74} height={20} rx={4} fill="var(--leaf-dark)" />
      <rect x={14} y={48} width={66} height={12} rx={2} fill="#fff3dc" />
      <rect x={4} y={24} width={78} height={20} rx={4} fill="var(--plum)" />
      <rect x={12} y={28} width={70} height={12} rx={2} fill="#fff3dc" />
      <g className="wt-flap">
        <path d="M58 26H72V72L65 64L58 72Z" fill="var(--brick)" />
      </g>
      <path d="M30 24C24 12 34 8 38 16C42 8 52 12 46 24Z" fill="var(--leaf)" />
    </svg>
  );
}

function PackCrateArt() {
  return (
    <svg
      viewBox="0 0 110 96"
      className="block h-[clamp(56px,10.5dvh,84px)] w-auto overflow-visible transition-transform duration-200 max-[899px]:h-[46px] [filter:drop-shadow(0_3px_0_rgba(0,0,0,0.2))]"
      aria-hidden="true"
    >
      <path d="M22 44l8-34 26 6-6 30zM48 44l2-38 27 2-3 38zM70 46l12-32 22 9-12 26z" fill="var(--cream)" />
      <path
        d="M36 19l12 3M34 27l12 3M56 16l14 1M56 24l14 1M86 26l10 4M83 34l10 4"
        stroke="var(--wood-light)"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <rect x={8} y={42} width={94} height={48} rx={4} fill="var(--wood-light)" />
      <path d="M8 58h94M8 74h94" stroke="#000000" strokeOpacity={0.2} strokeWidth={3} />
      <path d="M20 42v48M90 42v48" stroke="#ffffff" strokeOpacity={0.22} strokeWidth={9} />
    </svg>
  );
}

const WALL_ART: Record<WallThingKind, ComponentType> = {
  mocks: MockClockArt,
  code: CodeMonitorArt,
  bookmarks: BookmarksPileArt,
  pack: PackCrateArt,
};

const ITEM_CLASS =
  "wt-item group grid min-h-[44px] cursor-pointer justify-items-center rounded-[8px] bg-transparent p-0 text-center font-body text-sm leading-tight text-cream no-underline focus-visible:outline-none [&_svg]:group-hover:-translate-y-1.5 [&_svg]:group-focus-visible:-translate-y-1.5";

const PLATE_CLASS =
  "relative rounded-[5px] bg-wood-dark px-3 pt-1 pb-[5px] text-sm font-semibold whitespace-nowrap text-cream transition-colors duration-150 group-hover:bg-accent group-hover:text-on-accent group-focus-visible:bg-accent group-focus-visible:text-on-accent max-[480px]:px-[5px] max-[480px]:font-medium";

/** The four illustrated things standing on the Practice wall (clock, computer, book pile, question pack crate).
 *  Each renders as a link when `href` is set, otherwise as a button calling `onOpen`. */
export function WallThings({ items, className }: { items: WallThingItem[]; className?: string }) {
  if (items.length === 0) return null;

  return (
    <div
      className={cx(
        "flex flex-wrap items-end justify-center gap-x-[clamp(18px,5vw,84px)] gap-y-4 max-[480px]:flex-nowrap max-[480px]:gap-x-1",
        className,
      )}
    >
      {items.map((item) => {
        const Art = WALL_ART[item.kind];
        const content = (
          <>
            <Art />
            <span className={PLATE_CLASS}>{txt(item.label)}</span>
          </>
        );

        if (item.href) {
          return (
            <Link key={`${item.kind}-${item.label}`} href={item.href} className={ITEM_CLASS}>
              {content}
            </Link>
          );
        }

        return (
          <button key={`${item.kind}-${item.label}`} type="button" onClick={item.onOpen} className={ITEM_CLASS}>
            {content}
          </button>
        );
      })}
    </div>
  );
}
