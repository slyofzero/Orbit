import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const CRATE_COLOUR_MAP: Record<string, string> = {
  blue: "var(--pond)",
  pond: "var(--pond)",
  red: "var(--brick)",
  brick: "var(--brick)",
  green: "var(--leaf-dark)",
  leaf: "var(--leaf)",
  "leaf-dark": "var(--leaf-dark)",
  plum: "var(--plum)",
  indigo: "var(--indigo)",
  wood: "var(--wood)",
  "wood-light": "var(--wood-light)",
  accent: "var(--accent)",
};

function resolveCrateColour(colour: string): string {
  return CRATE_COLOUR_MAP[colour] ?? colour;
}

/** Wooden crate holding question cards, used for installed question packs. */
export function PackCrate({
  name,
  count,
  colour = "pond",
  children,
  className,
}: {
  name: string;
  count: number;
  colour?: string;
  children?: ReactNode;
  className?: string;
}) {
  const fill = resolveCrateColour(colour);
  const countLabel = count === 0 ? "No questions" : count === 1 ? "1 question" : `${count} questions`;

  return (
    <div className={cx("flex min-w-0 items-center gap-4 rounded-[12px] p-2", className)}>
      <svg viewBox="0 0 110 96" className="h-auto w-[84px] shrink-0 sm:w-[96px]" aria-hidden="true">
        <path d="M22 44l8-34 26 6-6 30zM48 44l2-38 27 2-3 38zM70 46l12-32 22 9-12 26z" fill="var(--cream)" />
        <path
          d="M36 19l12 3M34 27l12 3M56 16l14 1M56 24l14 1M86 26l10 4M83 34l10 4"
          stroke={fill}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <rect x={8} y={42} width={94} height={48} rx={4} fill={fill} />
        <path d="M8 58h94M8 74h94" stroke="#000000" strokeOpacity={0.2} strokeWidth={3} />
        <path d="M20 42v48M90 42v48" stroke="#ffffff" strokeOpacity={0.22} strokeWidth={9} />
      </svg>

      <div className="min-w-0 flex-1">
        <div className="font-body text-base font-semibold leading-snug text-ink break-words">{txt(name)}</div>
        <div className="font-body text-sm text-gray">{txt(countLabel)}</div>
        {children && <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}
