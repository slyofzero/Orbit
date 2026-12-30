"use client";
// Running practice header: left (title, topic/group, position), middle (three drawn stats), right (clock on MoonSeat, Pause, Submit).

import { QuestionPast } from "@/components/practice/QuestionPast";
import { QuestionTimer } from "@/components/practice/QuestionTimer";
import { Button, Heading } from "@/components/ui";
import { IconChevronLeft, IconRefresh } from "@/components/icons";
import { txt } from "@/components/utils/txt";

export function SessionHeader({
  title,
  subtitlePrefix,
  subtitleRest,
  subtitle,
  showBack,
  back,
  onBack,
  visits = 0,
  timeMs = 0,
  right = 0,
  wrong = 0,
  onOpenHistory,
  questionId,
  timeOf,
  answered,
  showTimer,
  canReset,
  onAskReset,
  strict,
  review,
  onPause,
  onSubmit,
}: {
  title: string;
  subtitlePrefix?: string; // group or subject, rendered in semibold
  subtitleRest?: string; // e.g. ", 1 of 10. Strict mode"
  subtitle?: string;
  showBack: boolean;
  back: { href: string; label: string };
  onBack?: () => void;
  visits?: number;
  timeMs?: number;
  right?: number;
  wrong?: number;
  onOpenHistory?: () => void;
  questionId: string | null;
  timeOf: (id: string) => number;
  answered: boolean;
  showTimer: boolean;
  canReset: boolean;
  onAskReset: () => void;
  strict: boolean;
  review: boolean;
  onPause: () => void;
  onSubmit: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-on-sky">
      <div className="flex min-w-0 flex-1 basis-[220px] items-center gap-3.5">
        {showBack && (
          <Button
            icon={<IconChevronLeft />}
            href={onBack ? undefined : back.href}
            onClick={onBack}
            className="min-h-11! shrink-0 rounded-[13px]! bg-wood-dark! pr-[16px]! pl-[12px]! text-sm! font-medium! text-[#ecd6bf]! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! focus-visible:bg-wood! [&_svg]:size-[18px]!"
          >
            {back.label}
          </Button>
        )}
        <div className="min-w-0">
          <Heading
            level={1}
            className="truncate font-display text-[28px]! leading-[1.2]! font-semibold text-on-sky! max-[480px]:text-xl!"
          >
            {title}
          </Heading>
          <p className="mt-0.5 truncate text-sm text-on-sky-2">
            {subtitlePrefix ? (
              <>
                <span className="font-semibold text-on-sky">{txt(subtitlePrefix)}</span>
                {subtitleRest ? txt(subtitleRest) : null}
              </>
            ) : subtitle ? (
              txt(subtitle)
            ) : null}
          </p>
        </div>
      </div>

      <QuestionPast
        visits={visits}
        timeMs={timeMs}
        right={right}
        wrong={wrong}
        onOpenHistory={onOpenHistory}
        className="order-3 w-full justify-between min-[1240px]:order-2 min-[1240px]:w-auto min-[1240px]:justify-center"
      />

      <div className="order-2 ml-auto flex flex-wrap items-center gap-2 max-[899px]:w-full max-[899px]:justify-between min-[1240px]:order-3">
        {showTimer && questionId && (
          <QuestionTimer
            key={questionId}
            id={questionId}
            timeOf={timeOf}
            answered={answered}
            visits={visits}
            timeMs={timeMs}
          />
        )}
        <div className="flex items-center gap-2">
          {canReset && !strict && (
            <Button
              size="sm"
              icon={<IconRefresh />}
              onClick={onAskReset}
              className="min-h-11! rounded-[13px]! bg-wood-dark! px-4! text-sm! font-medium! text-[#ecd6bf]! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! hover:text-on-sky! focus-visible:bg-wood! [&_svg]:size-[16px]!"
            >
              Reset
            </Button>
          )}
          {strict && (
            <Button
              variant="soft"
              size="sm"
              onClick={onPause}
              className="rounded-[9px]! bg-sheet-2! px-3.5! text-sm! font-semibold! text-ink! shadow-[inset_0_0_0_2px_var(--gray)]! hover:bg-line!"
            >
              Pause
            </Button>
          )}
          {!review && (
            <Button
              variant="primary"
              size="sm"
              onClick={onSubmit}
              className="rounded-[9px]! px-3.5! text-sm! font-semibold! shadow-none!"
            >
              {strict ? "Submit" : "Finish"}
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
