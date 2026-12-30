"use client";
import { useEffect, useMemo, useRef } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import {
  HOUSE_LEGEND_LABEL,
  HOUSE_STATE_ORDER,
  defaultGroupSign,
  normalizeGroups,
  summarizeGroup,
  topperIndexFor,
  wallColorFor,
  windowAriaLabel,
  type HouseGroup,
  type HouseQuestionState,
  type HouseWindowState,
} from "@/lib/questionHouse";

/** Rooftop ornament above the house wall; colours are fixed SVG artwork from the mockup. */
function HouseTopper({ index }: { index: number }) {
  const variant = topperIndexFor(index);
  return (
    <svg
      className="pointer-events-none absolute -top-[46px] right-3.5 h-[47px] w-[42px] overflow-visible"
      viewBox="0 -8 48 54"
      aria-hidden="true"
    >
      {variant === 0 && (
        <>
          <path d="M12 36v10M36 36v10" stroke="#3a261f" strokeWidth="4" />
          <path d="M6 14h36v24H6Z" fill="#574a88" />
          <path d="M4 14q0-8 20-8t20 8Z" fill="#7a6bb0" />
          <path d="M6 25h36" stroke="#3a261f" strokeOpacity="0.4" strokeWidth="2" />
        </>
      )}
      {variant === 1 && (
        <>
          <path d="M4 46V30Q4 10 24 6 44 10 44 30V46Z" fill="#d8894a" />
          <path d="M24 6V-6M24-6l13 4-13 5" stroke="#d8894a" strokeWidth="2.5" fill="#d8894a" />
        </>
      )}
      {variant === 2 && <path d="M22 46V4M8 10h28M12 17h20M16 24h12" stroke="#8d6a5c" strokeWidth="3" fill="none" />}
      {variant === 3 && (
        <>
          <path d="M12 46l-3-16h26l-3 16Z" fill="#b9623c" />
          <path d="M22 30Q22 12 8 10M22 28Q24 10 36 12M22 28V4" stroke="#4f8a5b" strokeWidth="4" fill="none" />
        </>
      )}
    </svg>
  );
}

/** Small shape mark so window states differ by more than colour. */
function StateMark({ state, className }: { state: HouseWindowState; className?: string }) {
  if (state === "new") return null;
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={cx("pointer-events-none size-2.5 shrink-0 fill-none stroke-current", className)}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {state === "right" && <path d="M2 6.5l2.5 2.5L10 3" />}
      {state === "wrong" && <path d="M3 3l6 6M9 3l-6 6" />}
      {state === "opened" && <circle cx="6" cy="6" r="2.2" fill="currentColor" stroke="none" />}
      {state === "skipped" && <path d="M2.5 6h7" />}
      {state === "review" && <path d="M6 2l3.2 4L6 10 2.8 6Z" fill="currentColor" stroke="none" />}
    </svg>
  );
}

const WINDOW_STYLE: Record<HouseWindowState, string> = {
  new: "border-hero bg-hero text-on-hero/75",
  opened: "border-dashed border-glow bg-[color-mix(in_srgb,var(--glow)_28%,var(--hero))] text-cream",
  right: "border-glow bg-glow text-book-ink",
  wrong: "border-brick-dark bg-brick-dark text-cream",
  skipped: "border-gray bg-gray text-sheet",
  review: "border-indigo bg-indigo text-cream",
};

/** Painted house whose arched windows represent questions, stacked by group inside a scrollable sidebar. */
export function QuestionHouse({
  groups: rawGroups = [],
  states,
  current,
  onOpen,
  sign,
  label = "Questions",
  className,
}: {
  groups?: readonly HouseGroup[];
  states: readonly HouseQuestionState[];
  current: number;
  onOpen: (index: number) => void;
  sign?: (group: HouseGroup) => string;
  label?: string;
  className?: string;
}) {
  const groups = useMemo(() => normalizeGroups(rawGroups, states.length), [rawGroups, states.length]);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Keep the active window visible inside the scrollable house without scrolling the page.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const active = scroller.querySelector<HTMLElement>('[aria-current="true"]');
    if (!active) return;
    const sRect = scroller.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    if (aRect.top < sRect.top + 8) {
      scroller.scrollTop -= sRect.top + 8 - aRect.top;
    } else if (aRect.bottom > sRect.bottom - 8) {
      scroller.scrollTop += aRect.bottom - (sRect.bottom - 8);
    }
  }, [current]);

  const presentStates = useMemo(() => {
    const seen = new Set<HouseWindowState>();
    for (const entry of states) seen.add(entry.state);
    return HOUSE_STATE_ORDER.filter((state) => seen.has(state));
  }, [states]);

  const hasReviewed = useMemo(() => states.some((entry) => entry.reviewed), [states]);

  if (states.length === 0 || groups.length === 0) {
    return (
      <div className={cx("grid gap-3", className)}>
        <div
          className="relative mx-[7px] mt-11 rounded-t-[3px] px-3.5 pt-[18px] pb-3.5"
          style={{ backgroundColor: wallColorFor(0) }}
        >
          <HouseTopper index={0} />
          <div className="pointer-events-none absolute -top-[6px] -right-[7px] -left-[7px] h-[13px] rounded-[3px] bg-cream/70" />
          <div className="pointer-events-none absolute -right-[7px] -bottom-[10px] -left-[7px] h-[10px] rounded-[2px] bg-wood-light shadow-[0_6px_0_var(--wood-dark)]" />
          <div className="rounded-t-[6px] bg-wood-dark px-3 py-3 text-center text-cream">
            <span className="block text-base font-semibold">{txt(label)}</span>
            <span className="block text-sm text-cream/85">{txt("No questions yet")}</span>
          </div>
        </div>
      </div>
    );
  }

  const hasMultipleGroups = groups.length > 1;
  const totalSummary = summarizeGroup(states, { name: label, start: 0, count: states.length }, current);
  const topSign = sign && !hasMultipleGroups ? sign(groups[0]) : defaultGroupSign(totalSummary);

  return (
    <div className={cx("grid w-full max-w-[300px] grid-cols-[minmax(0,1fr)] gap-4", className)}>
      <div className="relative mx-[7px] mt-11 rounded-t-[3px]" style={{ backgroundColor: wallColorFor(0) }}>
        <HouseTopper index={0} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[6px] -right-[7px] -left-[7px] h-[13px] rounded-[3px]"
          style={{ backgroundColor: `color-mix(in srgb, ${wallColorFor(0)} 72%, var(--cream))` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-[7px] -bottom-[10px] -left-[7px] h-[10px] rounded-[2px] bg-wood-light shadow-[0_6px_0_var(--wood-dark)]"
        />

        {/* Scrollable stacked groups */}
        <div
          ref={scrollerRef}
          className="grid max-h-[min(56dvh,460px)] gap-0 overflow-y-auto overscroll-contain [scrollbar-color:rgba(255,243,220,0.4)_transparent] [scrollbar-width:thin] max-[979px]:max-h-[min(48dvh,380px)]"
        >
          {groups.map((group, groupIndex) => {
            const summary = summarizeGroup(states, group, current);
            const signText = sign ? sign(group) : defaultGroupSign(summary);
            const wallColor = wallColorFor(groupIndex);
            const indices = Array.from({ length: group.count }, (_, offset) => group.start + offset);
            return (
              <section
                key={`${group.name}-${group.start}`}
                aria-label={group.name || label}
                className={cx("grid gap-2.5 px-3.5 py-3.5", groupIndex > 0 && "border-t-2 border-wood-dark/45")}
                style={{ backgroundColor: wallColor }}
              >
                {hasMultipleGroups && (
                  <div className="rounded-[6px] bg-wood-dark/80 px-2.5 py-1.5 text-center leading-snug text-cream">
                    <span className="block truncate text-sm font-semibold">
                      {txt(group.name || `Group ${groupIndex + 1}`)}
                    </span>
                    <span className="block truncate text-xs text-cream/85">{txt(signText)}</span>
                  </div>
                )}

                <div role="group" aria-label={group.name || label} className="grid grid-cols-5 gap-2">
                  {indices.map((questionIndex) => {
                    const entry = states[questionIndex] ?? { state: "new" as HouseWindowState };
                    const isCurrent = questionIndex === current;
                    return (
                      <button
                        key={questionIndex}
                        type="button"
                        aria-current={isCurrent ? "true" : undefined}
                        aria-label={windowAriaLabel(questionIndex, entry.state, entry.dimmed, entry.reviewed)}
                        onClick={() => onOpen(questionIndex)}
                        className={cx(
                          "question-house-win relative grid min-h-[40px] min-w-0 cursor-pointer place-items-center rounded-t-[13px] rounded-b-[3px] border-2 px-0 font-display text-sm font-semibold tabular-nums focus-visible:outline-none",
                          WINDOW_STYLE[entry.state],
                          "hover:border-cream focus-visible:border-cream",
                          entry.dimmed && "opacity-[0.28]",
                          isCurrent && "shadow-[0_0_0_2px_var(--cream)]",
                        )}
                      >
                        <span className="leading-none">{questionIndex + 1}</span>
                        {entry.state !== "new" && (
                          <StateMark
                            state={entry.state}
                            className="absolute top-[2px] right-[2px] size-2.5 opacity-90"
                          />
                        )}
                        {entry.reviewed && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-[3px] -bottom-[3px] grid size-3.5 place-items-center rounded-full bg-green text-sheet shadow-[0_0_0_1.5px_var(--wood-dark)]"
                          >
                            <svg
                              viewBox="0 0 12 12"
                              className="size-2.5 fill-none stroke-current"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M2.5 6.3l2.2 2.2L9.5 3.5" />
                            </svg>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Footer sign pinned at the base of the house */}
        <div className="mx-0 rounded-t-[6px] bg-wood-dark px-3 py-2 text-center leading-snug text-cream">
          <span className="block truncate text-base font-semibold">
            {txt(hasMultipleGroups ? label : groups[0].name || label)}
          </span>
          <span className="block truncate text-sm text-cream/85">{txt(topSign)}</span>
        </div>
      </div>

      {(presentStates.length > 0 || hasReviewed) && (
        <ul className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1.5 p-0 text-sm text-gray">
          {presentStates.map((state) => (
            <li key={state} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cx(
                  "relative grid h-5 w-4 place-items-center rounded-t-[6px] rounded-b-[2px] border-[1.5px]",
                  WINDOW_STYLE[state],
                )}
              >
                <StateMark state={state} className="size-2.5" />
              </span>
              <span>{txt(HOUSE_LEGEND_LABEL[state])}</span>
            </li>
          ))}
          {hasReviewed && (
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="grid size-4 place-items-center rounded-full bg-green text-sheet shadow-[0_0_0_1.5px_var(--wood-dark)]"
              >
                <svg
                  viewBox="0 0 12 12"
                  className="size-2.5 fill-none stroke-current"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2.5 6.3l2.2 2.2L9.5 3.5" />
                </svg>
              </span>
              <span>{txt("Reviewed")}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
