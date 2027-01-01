"use client";
// Today's Left over as undelivered post: the past days with something undone fill the pigeonholes of a rack
// (lib/postOffice.ts), and the open one lies on the desk below, a postcard per task and an inland letter with the day's
// questions. Stamping a card ticks its task, with Undo; practising opens that day's questions.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { CardHeap, InlandLetter, PostCard } from "@/components/planner/PostCard";
import { PillarBox } from "@/components/planner/PostDrawings";
import { BareRack, PostRack } from "@/components/planner/PostRack";
import { PlaceHead } from "@/components/today/PlaceHead";
import { Button, Heading, Loading, Text, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { formatDate, formatShort, type IsoDate } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import { previewText } from "@/lib/manage";
import type { PendingDay } from "@/lib/planner";
import { leftOn, postRack } from "@/lib/postOffice";

const TASKS_SHOWN = 6;
const LINES_SHOWN = 4;
const STAMP_MS = 1050; // as long as the stamp and the card's flight in styles/animations/post.css
const DESK = "mx-auto w-full max-w-[1240px]";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const dayTitle = (day: PendingDay) => day.title || KIND_LABEL[day.kind];

export function PendingList({ today, gutter, children }: { today: IsoDate; gutter: string; children?: ReactNode }) {
  const { data } = useQuery("planner.pending", { today });
  const [openHole, setOpenHole] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);

  if (data === undefined)
    return (
      <div className="pt-16">
        <Loading label="Loading left-over work…" />
      </div>
    );

  if (!data || data.days.length === 0)
    return (
      <div className={gutter}>
        <PlaceHead
          here="left-over"
          title="Nothing left over"
          sub="Every past day is done. All the post is delivered."
        />
        <Office>
          <BareRack />
        </Office>
        {children}
      </div>
    );

  const { unit, holes } = postRack(data.days, today);
  const hole = holes.find((item) => item.key === openHole) ?? holes[0];
  const bundled = unit !== "day";
  const day = hole.days.find((item) => item.id === openDay) ?? hole.days[0];
  const placeOf = (item: PendingDay) => data.days.indexOf(item);

  return (
    <>
      <div className={gutter}>
        <PlaceHead
          here="left-over"
          title="Left over"
          sub={`${[data.tasks && plural(data.tasks, "task"), data.questions && plural(data.questions, "question")].filter(Boolean).join(" and ")} from ${plural(data.days.length, "day")}. ${
            bundled
              ? `Each pigeonhole is a ${unit}: open one, then pick a day's bundle.`
              : "Each pigeonhole is a day. Stamp a card once it's done."
          }`}
        />
        <Office>
          <PostRack
            holes={holes}
            open={hole.key}
            onOpen={(key) => {
              setOpenHole(key);
              setOpenDay(null);
            }}
          />
        </Office>
      </div>
      <div data-move="desk" className={cx("post-desk mt-8 pt-8", gutter)}>
        {bundled ? (
          <div className={cx(DESK, "grid items-start gap-x-9 gap-y-5 min-[901px]:grid-cols-[232px_minmax(0,1fr)]")}>
            <Bundles days={hole.days} open={day.id} onOpen={setOpenDay} />
            <DayPost key={day.id} day={day} index={placeOf(day)} />
          </div>
        ) : (
          <div className={cx(DESK, "grid gap-10")}>
            {hole.days.map((item) => (
              <DayPost key={item.id} day={item} index={placeOf(item)} />
            ))}
          </div>
        )}
        {children}
      </div>
    </>
  );
}

function Office({ children }: { children: ReactNode }) {
  return (
    <div className={cx(DESK, "grid items-end gap-7 min-[901px]:grid-cols-[minmax(0,1fr)_170px]")}>
      {children}
      <div data-move="box" className="max-[900px]:hidden">
        <PillarBox className="mx-auto w-[150px]" />
      </div>
    </div>
  );
}

/** The days of the open pigeonhole, a tied bundle each: thicker with more in it. */
function Bundles({ days, open, onOpen }: { days: PendingDay[]; open: string; onOpen: (id: string) => void }) {
  return (
    <div
      role="group"
      aria-label="Days"
      className="grid gap-[11px] px-1 pt-1 pb-3.5 max-[900px]:flex max-[900px]:overflow-x-auto max-[900px]:[scrollbar-width:none] min-[901px]:sticky min-[901px]:top-[72px] min-[901px]:max-h-[78vh] min-[901px]:overflow-y-auto min-[901px]:pr-3 min-[901px]:[scrollbar-width:thin]"
    >
      {days.map((day) => {
        const on = day.id === open;
        const thick = Math.min(5, Math.ceil(leftOn([day]) / 12)) * 1.5;
        const parts = [
          day.tasks.length && plural(day.tasks.length, "task"),
          day.questions.length && plural(day.questions.length, "question"),
        ];
        return (
          <button
            key={day.id}
            type="button"
            aria-pressed={on}
            onClick={() => onOpen(day.id)}
            style={{
              boxShadow: `0 ${thick}px 0 var(--post-paper-2), 0 ${thick + 3}px 0 #0003`,
              marginBottom: thick,
            }}
            className={cx(
              "post-bundle cursor-pointer rounded-[2px] py-2 pr-[58px] pl-[13px] text-left text-book-ink transition-[translate] duration-150 focus-visible:outline-none max-[900px]:w-[190px] max-[900px]:flex-none",
              on
                ? "[--post-bundle:#ffc670] min-[901px]:translate-x-2"
                : "hover:translate-x-1 focus-visible:translate-x-1",
            )}
          >
            <b className="block font-display font-semibold">{formatDate(day.on_date).replace(/ \d{4}$/, "")}</b>
            <span className="block text-sm">{parts.filter(Boolean).join(", ")}</span>
          </button>
        );
      })}
    </div>
  );
}

/** What is undone on one day, on the desk. */
function DayPost({ day, index }: { day: PendingDay; index: number }) {
  const toast = useToast();
  const { run: tickTask } = useMutation("plan.tickTask");
  const { run: tickDay } = useMutation("plan.tickDay");
  const [allTasks, setAllTasks] = useState(false);
  const [allLines, setAllLines] = useState(false);
  const [stamped, setStamped] = useState<ReadonlySet<string>>(new Set());
  // a stamp plays before it is saved (saving takes the card away); leaving the page saves what is still waiting
  const waiting = useRef(new Map<ReturnType<typeof setTimeout>, () => void>());
  useEffect(() => {
    const all = waiting.current;
    return () => {
      for (const [timer, save] of all) {
        clearTimeout(timer);
        save();
      }
      all.clear();
    };
  }, []);

  const stamp = (tasks: PendingDay["tasks"], tick: () => Promise<unknown>, said: string) => {
    const ids = tasks.map((task) => task.id);
    setStamped((was) => new Set([...was, ...ids]));
    const save = async () => {
      const saved = (await tick()) !== undefined;
      setStamped((was) => new Set([...was].filter((id) => !ids.includes(id))));
      if (!saved) return;
      toast(said, "success", {
        label: "Undo",
        onClick: () => {
          for (const id of ids) void tickTask({ taskId: id, done: false });
        },
      });
    };
    const timer = setTimeout(() => {
      waiting.current.delete(timer);
      void save();
    }, STAMP_MS);
    waiting.current.set(timer, () => void save());
  };

  const shown = allTasks ? day.tasks : day.tasks.slice(0, TASKS_SHOWN);
  const hidden = day.tasks.length - shown.length;
  return (
    <section className="grid min-w-0 gap-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2.5">
        <div className="min-w-0">
          <Heading level={2} className="text-[24px]! text-(--post-on-desk)!">
            {formatDate(day.on_date)}
          </Heading>
          <Text className="text-(--post-on-desk)!">{dayTitle(day)}</Text>
        </div>
        {day.tasks.length > 1 && (
          <Button
            className="bg-wood-dark! text-cream! shadow-[0_4px_0_#0004]! hover:bg-wood! focus-visible:bg-wood!"
            disabled={stamped.size > 0}
            onClick={() =>
              stamp(
                day.tasks,
                () => tickDay({ dayId: day.id, done: true }),
                `Ticked ${day.tasks.length} tasks of **${formatShort(day.on_date)}**.`,
              )
            }
          >
            {`Stamp all ${day.tasks.length} done`}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(310px,100%),1fr))] gap-[26px]">
        {shown.map((task, i) => (
          <PostCard
            key={task.id}
            body={task.body}
            from={dayTitle(day)}
            index={index}
            tilt={index + i}
            stamped={stamped.has(task.id)}
            onStamp={() => stamp([task], () => tickTask({ taskId: task.id, done: true }), `Ticked **${task.body}**.`)}
          />
        ))}
        {hidden > 0 && <CardHeap count={hidden} onOpen={() => setAllTasks(true)} />}
        {day.questions.length > 0 && (
          <InlandLetter
            date={day.on_date}
            index={index}
            shown={allLines ? day.questions.length : LINES_SHOWN}
            onMore={() => setAllLines(true)}
            questions={day.questions.map((question) => ({
              id: question.id,
              text: question.stem
                ? `${question.topic ? `${question.topic}: ` : ""}${previewText(question.stem, 120)}`
                : "No longer in your question pack",
            }))}
          />
        )}
      </div>
    </section>
  );
}
