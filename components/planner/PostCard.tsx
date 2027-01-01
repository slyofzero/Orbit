"use client";
// The post on the desk of Left over: a postcard per undone task, which is stamped when it is done, and a blue inland
// letter with the day's undone questions. Looks: styles/animations/post.css.

import type { CSSProperties, ReactNode } from "react";
import { Cat } from "@/components/rooftop/Cat";
import { Telescope } from "@/components/rooftop/Telescope";
import { Button, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { formatShort, type IsoDate } from "@/lib/dates";
import { starPath } from "@/lib/rooftop";

const TILT = [-1.3, 0.9, -0.5, 1.4];
const PICTURES: ReactNode[] = [
  <g key="cat" transform="translate(29 62) scale(.38)">
    <Cat />
  </g>,
  <g key="planet">
    <circle cx={32} cy={36} r={13} fill="var(--cream)" />
    <ellipse
      cx={32}
      cy={36}
      rx={23}
      ry={6}
      fill="none"
      stroke="var(--today-line)"
      strokeWidth={3}
      transform="rotate(-18 32 36)"
    />
  </g>,
  <path key="star" d={starPath(32, 36, 20)} fill="var(--today-trim)" />,
  <g key="telescope" transform="translate(33 66) scale(.25)">
    <Telescope />
  </g>,
  <g key="kite">
    <path d="M32 14L48 34L32 58L16 34Z" fill="var(--today-trim)" />
    <path d="M32 14V58M16 34H48" stroke="var(--today-cloth-1)" strokeWidth={2} />
  </g>,
];

function Stamp({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 64 74" aria-hidden="true" className="w-[62px]">
      <rect
        x={2}
        y={2}
        width={60}
        height={70}
        fill="var(--today-line)"
        stroke="var(--today-line)"
        strokeWidth={4}
        strokeDasharray="4 3"
      />
      <rect x={7} y={7} width={50} height={60} fill={`var(--today-cloth-${(index % 5) + 1})`} />
      {PICTURES[index % PICTURES.length]}
    </svg>
  );
}

function Postmark({ date }: { date: IsoDate }) {
  const [day, month] = formatShort(date).split(" ");
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true" className="w-[74px]">
      <g fill="none" stroke="var(--book-ink)" strokeWidth={2.4} opacity={0.75}>
        <circle cx={40} cy={40} r={35} />
        <circle cx={40} cy={40} r={26} />
      </g>
      <g textAnchor="middle" fill="var(--book-ink)" className="font-display font-semibold">
        <text x={40} y={39} fontSize={20}>
          {day}
        </text>
        <text x={40} y={54} fontSize={14}>
          {month}
        </text>
      </g>
    </svg>
  );
}

const Side = ({ index, date }: { index: number; date?: IsoDate }) => (
  <div className="flex flex-col items-center justify-between gap-2 border-l-2 border-[#b98a5055] pl-3">
    <Stamp index={index} />
    {date && <Postmark date={date} />}
  </div>
);

/** One undone task. `stamped` plays the stamp coming down; the card then flies off. */
export function PostCard({
  body,
  from,
  index,
  tilt,
  stamped,
  onStamp,
}: {
  body: string;
  /** What its day is about. */
  from: string;
  /** Place of its day: picks the stamp. */
  index: number;
  tilt: number;
  stamped: boolean;
  onStamp: () => void;
}) {
  const long = body.length > 130;
  return (
    <article
      data-move="card"
      data-stamped={stamped || undefined}
      style={{ "--post-tilt": `${long ? -0.4 : TILT[tilt % TILT.length]}deg` } as CSSProperties}
      className={cx("post-card min-h-[150px] grid-cols-[minmax(0,1fr)_92px]", long && "col-span-full")}
    >
      <div
        className={cx(
          "font-hand break-words",
          body.length > 62 ? "text-[18px] leading-[1.4]" : "text-[21px] leading-[1.35]",
        )}
      >
        {txt(body)}
      </div>
      <Side index={index} />
      <div className="col-span-full flex items-center justify-between gap-2.5 self-end pt-2 text-sm text-book-gray">
        <span className="truncate">{txt(from)}</span>
        <Button
          variant="ghost"
          disabled={stamped}
          onClick={onStamp}
          aria-label={`Done: ${body}`}
          className="min-h-11! shrink-0 rounded-[9px]! border-[2.5px]! border-dashed! border-(--today-cloth-1)! px-4! py-1! text-sm! text-(--today-trim-2)! hover:bg-(--today-cloth-1)! hover:text-(--today-line)! focus-visible:bg-(--today-cloth-1)! focus-visible:text-(--today-line)!"
        >
          Stamp it done
        </Button>
      </div>
      <b aria-hidden="true" className="post-stamped">
        Done
      </b>
    </article>
  );
}

/** A heap of cards still face down: turns the rest over. */
export function CardHeap({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="post-card post-heap min-h-[150px] cursor-pointer place-content-center place-items-center gap-1 text-center focus-visible:outline-none"
    >
      <span className="font-display text-[20px] font-semibold">{`${count} more ${count === 1 ? "card" : "cards"}`}</span>
      <span>Turn them over</span>
    </button>
  );
}

/** The day's undone questions as one inland letter. */
export function InlandLetter({
  date,
  questions,
  index,
  shown,
  onMore,
}: {
  date: IsoDate;
  questions: { id: string; text: string }[];
  index: number;
  /** How many lines show. */
  shown: number;
  onMore: () => void;
}) {
  const more = questions.length - shown;
  const n = questions.length;
  return (
    <article
      data-move="card"
      style={{ "--post-tilt": `${index % 2 ? 0.4 : -0.4}deg` } as CSSProperties}
      className="post-card post-letter col-span-full min-h-[184px] grid-cols-[minmax(0,1fr)_92px]"
    >
      <div className="min-w-0">
        <Heading level={3} className="text-[20px]! text-(--post-blue-ink)!">
          {`${n} ${n === 1 ? "question" : "questions"}`}
        </Heading>
        <ul className="mt-1.5 mb-2.5 grid">
          {questions.slice(0, shown).map((question) => (
            <li
              key={question.id}
              title={question.id}
              className="truncate border-t-[1.5px] border-(--post-blue-ink)/20 py-1"
            >
              {txt(question.text)}
            </li>
          ))}
        </ul>
        {more > 0 && (
          <Button
            variant="ghost"
            onClick={onMore}
            className="min-h-9! px-0! py-0! text-(--post-blue-ink)! underline hover:bg-transparent! hover:no-underline focus-visible:bg-transparent! focus-visible:no-underline"
          >
            {`and ${more} more`}
          </Button>
        )}
      </div>
      <Side index={index + 1} date={date} />
      <div className="col-span-full flex items-center justify-between gap-2.5 self-end pt-2 text-sm">
        <Text as="span" className="text-sm! text-(--post-blue-ink)!">
          Inland letter
        </Text>
        <Button
          href={`/practice/day?date=${date}`}
          className="min-h-11! rounded-[9px]! bg-(--post-blue-ink)! px-4! text-sm! text-(--today-line)! shadow-none!"
        >
          {n === 1 ? "Practise it" : `Practise these ${n}`}
        </Button>
      </div>
    </article>
  );
}
