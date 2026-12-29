"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { Cat } from "@/components/rooftop/Cat";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { hoursMinutes } from "@/lib/routineFile";
import {
  mixRoutineHills,
  routineHillsGeometry,
  type RoutineHillCurrent,
  type RoutineHillQuest,
  type RoutineHillRest,
  type RoutineHillsGeometry,
} from "@/lib/routineHills";

const TONE_COLOUR_MAP: Record<string, string> = {
  red: "var(--brick)",
  brick: "var(--brick)",
  blue: "var(--pond)",
  pond: "var(--pond)",
  leaf: "var(--leaf)",
  green: "var(--leaf)",
  "leaf-dark": "var(--leaf-dark)",
  plum: "var(--plum)",
  indigo: "var(--indigo)",
  accent: "var(--accent)",
  amber: "var(--amber)",
};

function resolveToneColour(tone: string): string {
  return TONE_COLOUR_MAP[tone] ?? tone;
}

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const RESHAPE_MS = 900;
const eased = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Routine walk: every quest is a hill, every step a lamp that lights when done, and the cat waits at the open one.
 *  A routine too long for the window scrolls sideways, with an arrow at each end. */
export function RoutineHills({
  quests,
  rests,
  current,
  onOpen,
  showTimes = false,
  className,
}: {
  quests: RoutineHillQuest[];
  rests?: RoutineHillRest[];
  current?: RoutineHillCurrent | null;
  onOpen: (questId: string, stepId: string) => void;
  showTimes?: boolean;
  className?: string;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const thingsRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(960);
  const [ends, setEnds] = useState({ left: false, right: false });

  useBeforePaint(() => {
    const node = outerRef.current;
    if (!node) return;
    const measure = () => {
      const next = Math.round(node.clientWidth);
      if (next > 0) setViewportWidth(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const settled = useMemo(
    () => routineHillsGeometry(quests, viewportWidth, { rests, current, showTimes }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quests, viewportWidth, rests, current?.questId, current?.stepId, showTimes],
  );
  const target = useRef(settled);
  target.current = settled;

  // showing or hiding times: the walk reshapes instead of jumping
  const [walk, setWalk] = useState<{ shape: RoutineHillsGeometry; p: number } | null>(null);
  const drawn = useRef(settled);
  const hadTimes = useRef(showTimes);
  useBeforePaint(() => {
    if (hadTimes.current === showTimes) return;
    hadTimes.current = showTimes;
    if (calm()) return;
    const from = drawn.current;
    const scroller = scrollerRef.current;
    const scrollFrom = scroller?.scrollLeft ?? 0;
    let start = 0;
    let frame = 0;
    const draw = (p: number) => {
      const shape = mixRoutineHills(from, target.current, p);
      setWalk(p >= 1 ? null : { shape, p });
      const point = target.current.currentPoint;
      if (scroller && point) {
        const to = Math.max(0, Math.min(point.x - viewportWidth / 2, target.current.totalWidth - viewportWidth));
        scroller.scrollLeft = scrollFrom + (to - scrollFrom) * p;
      }
    };
    const tick = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / RESHAPE_MS);
      draw(eased(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    draw(0);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setWalk(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTimes]);

  const geometry = walk?.shape ?? settled;
  useEffect(() => {
    drawn.current = geometry;
  }, [geometry]);
  const timeOpacity = walk
    ? showTimes
      ? Math.max(0, (walk.p - 0.4) / 0.6)
      : Math.max(0, 1 - walk.p / 0.45)
    : showTimes
      ? 1
      : 0;

  // the hills run to the window's edges, but lamps and names fade out at the page's margins
  const updateEnds = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const x = scroller.scrollLeft;
    const max = scroller.scrollWidth - scroller.clientWidth;
    const style = thingsRef.current?.style;
    style?.setProperty("--a", `${x}px`);
    style?.setProperty("--b", `${x + scroller.clientWidth}px`);
    style?.setProperty("--fa", `${Math.max(0, Math.min(24, x))}px`);
    style?.setProperty("--fb", `${Math.max(0, Math.min(24, max - x))}px`);
    const next = { left: x > 8, right: max > 8 && x < max - 8 };
    setEnds((was) => (was.left === next.left && was.right === next.right ? was : next));
  }, []);
  useEffect(updateEnds, [geometry.totalWidth, viewportWidth, updateEnds]);

  // keep the open lamp in the middle: at once on the first draw, then gliding along
  const placed = useRef(false);
  const openX = settled.currentPoint?.x;
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || openX === undefined || walk) return;
    const left = openX - scroller.clientWidth / 2;
    scroller.scrollTo({ left, behavior: placed.current && !calm() ? "smooth" : "auto" });
    placed.current = viewportWidth === Math.round(outerRef.current?.clientWidth ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.questId, current?.stepId, viewportWidth]);

  const move = (direction: -1 | 1) => {
    const scroller = scrollerRef.current;
    scroller?.scrollBy({ left: direction * scroller.clientWidth * 0.8, behavior: calm() ? "auto" : "smooth" });
  };

  const H = geometry.hillHeight;
  const cat = geometry.currentPoint;

  return (
    <div
      ref={outerRef}
      className={cx("relative w-full min-w-0", className)}
      style={{ "--g": `${geometry.gutter}px` } as CSSProperties}
    >
      <div
        ref={scrollerRef}
        onScroll={updateEnds}
        tabIndex={geometry.scrolls ? 0 : undefined}
        role={geometry.scrolls ? "group" : undefined}
        aria-label={geometry.scrolls ? "The whole routine, scrolls sideways" : undefined}
        className={cx(
          "w-full overflow-x-auto overflow-y-hidden pt-[34px] [scrollbar-width:none] focus-visible:outline-none [&::-webkit-scrollbar]:hidden",
          quests.length > 0 && "bg-[linear-gradient(transparent_calc(100%-125px),var(--land-earth)_0)]",
        )}
      >
        <div className="relative" style={{ width: geometry.totalWidth, height: quests.length ? H + 122 : H }}>
          <svg width={geometry.totalWidth} height={H + 2} className="block" aria-hidden="true">
            <path d={geometry.farPath} fill="var(--land-hill)" />
            <g fill="var(--land-turf)">
              {geometry.bushes.map((bush, index) => (
                <circle key={index} cx={bush.cx} cy={bush.cy} r={bush.r} />
              ))}
            </g>
            <path d={geometry.landPath} fill="var(--land-earth)" />
            <path d={geometry.ridgePath} fill="none" stroke="var(--land-turf)" strokeWidth={6} strokeLinejoin="round" />
          </svg>

          <div
            ref={thingsRef}
            className={cx(
              "pointer-events-none absolute inset-[-34px_0_0]",
              geometry.scrolls &&
                "[--e:#000_calc(var(--r)-var(--fb,0px)),#0000_var(--r)] [--l:calc(var(--a,0px)+var(--g))] [--r:calc(var(--b,100%)-var(--g))] [mask:linear-gradient(90deg,#0000_var(--l),#000_calc(var(--l)+var(--fa,0px)),var(--e))]",
            )}
          >
            <div className="absolute inset-[34px_0_0]">
              {geometry.quests.map((quest, index) => {
                const steps = quests[index]?.steps ?? [];
                const target = steps.find((step) => !step.done) ?? steps[0];
                const colour = resolveToneColour(quest.tone);
                const status = [
                  quest.doneCount === quest.totalCount ? "Done" : `${quest.doneCount} of ${quest.totalCount} done`,
                  quest.minutes > 0 ? hoursMinutes(quest.minutes) : "",
                ]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <button
                    key={quest.id}
                    type="button"
                    disabled={!target}
                    onClick={() => target && onOpen(quest.id, target.id)}
                    aria-current={quest.isCurrent ? "true" : undefined}
                    className="group pointer-events-auto absolute min-h-[58px] cursor-pointer border-t-4 pt-[9px] pb-1.5 text-left focus-visible:outline-none"
                    style={{
                      left: quest.x0,
                      width: Math.max(40, quest.width - (index === geometry.quests.length - 1 ? 0 : 12)),
                      top: H + 48,
                      borderColor: quest.isCurrent ? colour : `color-mix(in srgb, ${colour} 45%, transparent)`,
                    }}
                  >
                    <span
                      className={cx(
                        "line-clamp-2 font-display text-base leading-[1.25] font-semibold underline-offset-4 group-hover:underline group-focus-visible:underline",
                        quest.isCurrent ? "text-on-sky" : "text-(--today-glass)",
                      )}
                    >
                      {txt(quest.name)}
                    </span>
                    <span className="block font-body text-sm text-(--today-glass)">{txt(status)}</span>
                  </button>
                );
              })}

              {geometry.spots.map((spot) => {
                if (spot.kind === "rest") {
                  return (
                    <span
                      key={spot.key}
                      className="absolute grid -translate-x-1/2 -translate-y-full justify-items-center pb-[7px] text-center font-body text-sm leading-[1.2] text-(--today-glass)"
                      style={{ left: spot.x, top: spot.y, opacity: spot.opacity }}
                    >
                      <span className="max-w-[96px] font-medium">{txt(spot.rest.label || "Free")}</span>
                      {spot.rest.time && <time className="tabular-nums">{txt(spot.rest.time)}</time>}
                      <svg
                        viewBox="-14 -20 30 22"
                        width={30}
                        height={22}
                        className="mt-1 overflow-visible fill-cream"
                        stroke="#8d6a55"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path d="M-9-14H7V-6a6 6 0 0 1-6 6H-3a6 6 0 0 1-6-6ZM7-12h3a3 3 0 0 1 0 7H7" />
                      </svg>
                    </span>
                  );
                }

                const done = spot.step.done;
                return (
                  <span key={spot.key} style={{ opacity: spot.opacity }}>
                    <button
                      type="button"
                      onClick={() => onOpen(spot.questId, spot.step.id)}
                      aria-current={spot.isCurrent ? "step" : undefined}
                      aria-label={`${spot.questName}, step ${spot.stepIndex + 1}: ${spot.step.name}${done ? ", done" : ""}`}
                      title={spot.step.name}
                      className={cx(
                        "pointer-events-auto absolute grid h-[78px] w-[52px] origin-[50%_88%] -translate-x-1/2 -translate-y-[67px] cursor-pointer justify-items-center transition-[scale] duration-200 focus-visible:outline-none",
                        spot.isCurrent ? "scale-[1.15]" : "scale-[0.86] hover:scale-[0.96] focus-visible:scale-[0.96]",
                      )}
                      style={{ left: spot.x, top: spot.y }}
                    >
                      <svg
                        viewBox="-24 -66 48 70"
                        width={48}
                        height={70}
                        className="overflow-visible"
                        aria-hidden="true"
                      >
                        <g
                          fill="#ffc95e"
                          className={cx("transition-opacity duration-500", done ? "opacity-100" : "opacity-0")}
                        >
                          <circle cy={-43} r={34} opacity={0.3} />
                          <circle cy={-43} r={21} opacity={0.3} />
                        </g>
                        <path
                          d="M0 2V-32M-7 2H7"
                          fill="none"
                          stroke="var(--land-post)"
                          strokeWidth={4}
                          strokeLinecap="round"
                        />
                        <path d="M-9-52L0-61L9-52Z" fill="var(--land-post)" />
                        <rect
                          x={-7.5}
                          y={-52}
                          width={15}
                          height={18}
                          rx={3}
                          className="transition-[fill] duration-500"
                          style={{ fill: done ? "#ffc95e" : "var(--land-pane)" }}
                          stroke="var(--land-post)"
                          strokeWidth={2.5}
                        />
                        <path d="M-9-34H9V-31H-9Z" fill="var(--land-post)" />
                      </svg>
                      {spot.step.time && timeOpacity > 0 && (
                        <time
                          className="absolute -top-[22px] font-body text-sm font-semibold whitespace-nowrap text-on-sky tabular-nums"
                          style={{ opacity: timeOpacity }}
                        >
                          {txt(spot.step.time)}
                        </time>
                      )}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      onClick={() => onOpen(spot.questId, spot.step.id)}
                      title={spot.step.name}
                      className={cx(
                        "pointer-events-auto absolute -translate-x-1/2 cursor-pointer text-center font-body text-sm leading-[1.25] hover:underline focus-visible:outline-none [&_.katex]:whitespace-nowrap",
                        spot.isCurrent ? "font-semibold text-on-sky" : "text-(--today-glass)",
                      )}
                      style={{ left: spot.x, top: H + 6, width: spot.labelWidth }}
                    >
                      <span className="line-clamp-2">{txt(spot.step.name)}</span>
                    </button>
                  </span>
                );
              })}

              {cat && (
                <svg
                  viewBox="-60 -110 160 116"
                  width={58}
                  height={42}
                  className="absolute -translate-y-[39px] overflow-visible"
                  style={{ left: cat.x + 12, top: geometry.ridgeY(cat.x + 34) }}
                  aria-hidden="true"
                >
                  <Cat />
                </svg>
              )}
            </div>
          </div>
        </div>
      </div>

      {geometry.scrolls && (
        <div className="relative z-[2] h-0 max-[899px]:hidden">
          <WalkArrow side="left" shown={ends.left} onClick={() => move(-1)} />
          <WalkArrow side="right" shown={ends.right} onClick={() => move(1)} />
        </div>
      )}
    </div>
  );
}

function WalkArrow({ side, shown, onClick }: { side: "left" | "right"; shown: boolean; onClick: () => void }) {
  const label = side === "left" ? "Earlier steps" : "Later steps";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!shown}
      aria-label={label}
      title={label}
      style={{ [side]: "calc(var(--g) - 58px)" }}
      className={cx(
        "absolute top-[-120px] grid size-11 cursor-pointer place-items-center rounded-full bg-wood-dark text-cream shadow-[0_3px_0_#0004] transition-[opacity,background-color] duration-[250ms] hover:bg-wood focus-visible:bg-wood focus-visible:outline-none",
        !shown && "pointer-events-none opacity-0",
      )}
    >
      {side === "left" ? <IconChevronLeft className="size-5" /> : <IconChevronRight className="size-5" />}
    </button>
  );
}
