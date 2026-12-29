"use client";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

function DiyaSvg({ isLit }: { isLit: boolean }) {
  return (
    <svg
      viewBox="0 0 40 44"
      aria-hidden="true"
      className="today-diya-item h-[35px] w-[32px] shrink-0 overflow-visible max-[1150px]:h-[28px] max-[1150px]:w-[25px] max-[900px]:h-[30px] max-[900px]:w-[27px]"
    >
      {isLit ? (
        <>
          <circle cx={20} cy={17} r={17} fill="#ffc670" opacity={0.24} />
          <path d="M20 3Q29 15 20 25Q11 15 20 3Z" fill="#ffb03a" className="today-diya-flame" />
          <path d="M20 12Q24 18 20 23Q16 18 20 12Z" fill="#fff3c4" className="today-diya-flame" />
        </>
      ) : (
        <path d="M20 19V26" stroke="#fff3d6" strokeWidth={2.5} strokeLinecap="round" />
      )}
      <path d="M3 25Q20 32 37 25Q34 41 20 41Q6 41 3 25Z" fill={isLit ? "#d4602f" : "#8d6a63"} />
      <path
        d="M8 32Q20 37 32 32"
        fill="none"
        stroke={isLit ? "#ffd98a" : "#ffffff88"}
        strokeWidth={isLit ? 2.6 : 2}
        strokeLinecap="round"
        strokeDasharray="0.1 5"
      />
    </svg>
  );
}

/** Row of small diyas showing progress towards today's streak goal.
 *  More than 6 collapses into a single diya, lit once `lit >= goal`. */
export function DiyaRow({ lit, goal, className }: { lit: number; goal: number; className?: string }) {
  const safeGoal = Math.max(0, Math.floor(goal));
  const safeLit = Math.max(0, Math.floor(lit));
  if (safeGoal === 0) return null;

  const remaining = Math.max(0, safeGoal - safeLit);
  const singleMode = safeGoal > 6;

  return (
    <div
      className={cx("flex flex-col items-start gap-1", className)}
      aria-label={remaining > 0 ? `${remaining} more to keep your streak` : "Streak is safe for today"}
    >
      <div className="flex items-center gap-[5px]">
        {singleMode ? (
          <DiyaSvg isLit={remaining === 0} />
        ) : (
          Array.from({ length: safeGoal }, (_, index) => <DiyaSvg key={index} isLit={index < safeLit} />)
        )}
      </div>
      <p className="m-0 text-sm leading-snug text-on-sky-2">
        <strong className="block font-display text-base leading-tight font-semibold whitespace-nowrap text-on-sky">
          {remaining > 0 ? txt(`${remaining} more ${remaining === 1 ? "task" : "tasks"}`) : txt("Streak is safe")}
        </strong>
        {remaining > 0 ? txt("to keep your streak") : txt("for today")}
      </p>
    </div>
  );
}
