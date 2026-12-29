"use client";
// A short test maker (subject, topic, weak topics, quick mix) as a drawn thing standing on a wooden ledge.

import type { ReactNode } from "react";
import { Heading, Text } from "@/components/ui";

export type ShortTestArtKind = "subject" | "topic" | "weak" | "quick";

function ShortArt({ kind }: { kind: ShortTestArtKind }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="relative mx-auto block size-[84px] transition-[translate] duration-200 motion-safe:min-[900px]:group-hover:-translate-y-1 max-[899px]:size-[76px]"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "subject" && (
        <>
          <path d="M10 10h38q6 0 6 6v44H16q-6 0-6-6Z" fill="#3d6b86" />
          <path d="M10 54q0-6 6-6h38v12H16q-6 0-6-6Z" fill="#fff0d0" />
          <path d="M20 20h24M20 28h15" stroke="#fff0d0" strokeWidth={3} />
          <path d="M40 10h8v20l-4-4-4 4Z" fill="#f6b64b" />
        </>
      )}
      {kind === "topic" && (
        <>
          <path d="M12 6h30l12 12v42H12Z" fill="#fff0d0" />
          <path d="M42 6v12h12Z" fill="#d9b98a" />
          <path d="M20 26h26M20 34h26M20 42h16" stroke="#8d5236" strokeWidth={2.6} />
          <circle cx={43} cy={47} r={9} fill="none" stroke="#c8482c" strokeWidth={4} />
          <path d="M50 54l8 8" stroke="#c8482c" strokeWidth={5} />
        </>
      )}
      {kind === "weak" && (
        <>
          <path d="M18 42h28l-4 20H22Z" fill="#b9623c" />
          <path d="M15 38h34v7H15Z" fill="#d07a4c" />
          <path
            d="M32 38Q33 20 18 17M32 34Q34 16 48 20M32 30Q30 14 34 8"
            stroke="#4f8a5b"
            strokeWidth={3}
            fill="none"
          />
          <path d="M18 17q-12 0-13 13 12-1 13-13ZM48 20q11 2 10 15-11-3-10-15Z" fill="#a88b3c" />
          <path d="M34 8q8 2 5 12-9-3-5-12Z" fill="#6aa66f" />
        </>
      )}
      {kind === "quick" && (
        <>
          <circle cx={32} cy={36} r={26} fill="#c9c2bd" />
          <circle cx={32} cy={36} r={22} fill="#8f8682" />
          <circle cx={32} cy={36} r={7} fill="#f6b64b" />
          <circle cx={32} cy={21} r={6} fill="#c8482c" />
          <circle cx={46} cy={30} r={6} fill="#8d5236" />
          <circle cx={42} cy={46} r={6} fill="#4f8a5b" />
          <circle cx={22} cy={46} r={6} fill="#fff0d0" />
          <circle cx={18} cy={30} r={6} fill="#e0913a" />
        </>
      )}
    </svg>
  );
}

/** One of the short tests standing on the ledge. */
export function ShortTestCard({
  kind,
  title,
  description,
  children,
  action,
}: {
  kind: ShortTestArtKind;
  title: string;
  description?: string;
  children?: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="group relative min-w-0 max-[899px]:before:absolute max-[899px]:before:-inset-x-4 max-[899px]:before:top-[76px] max-[899px]:before:h-3 max-[899px]:before:bg-wood-light max-[899px]:before:shadow-[0_8px_0_var(--wood-dark)] max-[899px]:before:content-['']">
      <ShortArt kind={kind} />
      <div className="grid justify-items-center gap-2 pt-[34px] text-center max-[899px]:pt-[30px]">
        <Heading level={3} className="text-xl! text-on-sky!">
          {title}
        </Heading>
        {description && (
          <Text className="grid min-h-11 place-items-center leading-[1.35]! text-on-sky-2! max-[899px]:text-sm!">
            {description}
          </Text>
        )}
        {children && <div className="w-full min-w-0 text-left">{children}</div>}
        {action}
      </div>
    </section>
  );
}

/** The wooden ledge under a row of ShortTestCards, from one edge of the window to the other. */
export function ShortTestLedge({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid grid-cols-4 gap-x-[26px] before:absolute before:top-[84px] before:left-1/2 before:-ml-[50vw] before:h-3.5 before:w-screen before:bg-wood-light before:shadow-[0_9px_0_var(--wood-dark)] before:content-[''] max-[899px]:grid-cols-2 max-[899px]:gap-x-3.5 max-[899px]:gap-y-[26px] max-[899px]:before:hidden">
      {children}
    </div>
  );
}
