"use client";
// Today's Mistakes as a mending table: every question still wrong or skipped is one patch. The pile on the right holds
// them by when they come back (lib/mistakes.ts `mendPiles`); five patches of the open one are in the frame, the rest are
// small squares by subject. A patch leaves for good once its question is answered right.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SewingThings } from "@/components/planner/MendDrawings";
import { CLOTHS, QuiltFold, QuiltPatch, QuiltSquare } from "@/components/planner/Quilt";
import { PlaceHead } from "@/components/today/PlaceHead";
import { Button, Heading, Loading, Text, useToast } from "@/components/ui";
import { SleepingCat } from "@/components/manage/SleepingCat";
import { addDays, formatShort, type IsoDate } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import { mendPatches, mendPiles, type Patch, type PileKey } from "@/lib/mistakes";

const IN_FRAME = 5;
const ALL_IN_FRAME = 10; // a pile this small needs no squares
const SET = 20; // a sitting between the frame and everything
const SITTING_MAX = 100; // the ids go in the address
const SQUARES_SHOWN = 28;
const TABLE = "mx-auto w-full max-w-[1240px]";
const OTHER = "Other";
const SOFT = "bg-wood-dark! text-cream! shadow-[0_4px_0_#0004]! hover:bg-wood! focus-visible:bg-wood!";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Columns (of six) of patch `i` of `n`: rows of two, then three, and the last row filled out. */
function spanOf(i: number, n: number): number {
  const last = n % 5;
  const left = n - i;
  if (left <= last) return last === 1 || (last === 3 && left === 3) ? 6 : 3;
  return i % 5 < 2 ? 3 : 2;
}

export function MistakeList({ today, gutter, children }: { today: IsoDate; gutter: string; children?: ReactNode }) {
  const { data } = useQuery("mistakes.log");
  const router = useRouter();
  const toast = useToast();
  const { run: bringBack, pending } = useMutation("mistakes.bringBack");
  const [openPile, setOpenPile] = useState<PileKey>("due");
  const [front, setFront] = useState<string[]>([]);
  const [wide, setWide] = useState<ReadonlySet<string>>(new Set());
  const frame = useRef<HTMLDivElement>(null);
  const raised = useRef(false);
  useEffect(() => {
    if (!raised.current) return;
    raised.current = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.current?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }, [front]);

  if (data === undefined)
    return (
      <div className="pt-16">
        <Loading label="Loading your mistakes…" />
      </div>
    );

  if (data.days.length === 0)
    return (
      <div className={`mend-page ${gutter}`}>
        <div data-move="table" aria-hidden="true" className="mend-table" />
        <PlaceHead
          here="mistakes"
          title="Nothing to mend"
          sub="An item you get wrong or skip shows up here until you get it right."
        />
        <div className={TABLE}>
          <SewingThings className="mt-6 w-[min(480px,100%)] max-[700px]:hidden" />
          <div className="mt-10 grid scale-150 justify-items-center">
            <SleepingCat />
          </div>
          {children}
        </div>
      </div>
    );

  const patches = mendPatches(data.days);
  const piles = mendPiles(patches, today);
  const pile = piles.find((item) => item.key === openPile) ?? piles[0];
  const n = pile.patches.length;
  const due = piles.find((item) => item.key === "due")?.patches.length ?? 0;

  // a subject keeps its cloth whichever pile is open
  const subjects = [...new Set(patches.map((patch) => patch.subject ?? OTHER))].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const clothOf = (patch: Patch) => CLOTHS[subjects.indexOf(patch.subject ?? OTHER) % CLOTHS.length];

  const picked = front.flatMap((id) => pile.patches.find((patch) => patch.id === id) ?? []);
  const ordered = [...picked, ...pile.patches.filter((patch) => !front.includes(patch.id))];
  const framed = n <= ALL_IN_FRAME ? pile.patches : ordered.slice(0, IN_FRAME);
  const rest = pile.patches.filter((patch) => !framed.includes(patch));
  const strips = subjects
    .map((name) => ({ name, list: rest.filter((patch) => (patch.subject ?? OTHER) === name) }))
    .filter((strip) => strip.list.length > 0)
    .sort((a, b) => b.list.length - a.list.length);

  const sitting = (list: Patch[]) =>
    `/practice/day?date=${today}&mistakes=pick&ids=${list.map((patch) => patch.id).join(",")}`;
  const whole =
    pile.key === "due" ? `/practice/day?date=${today}&mistakes=due` : sitting(ordered.slice(0, SITTING_MAX));

  const move = async (on: IsoDate | null) => {
    const was = pile.patches.map((patch) => ({ id: patch.id, on: patch.revisit_on }));
    if ((await bringBack({ dates: was.map(({ id }) => ({ id, on })) })) === undefined) return;
    toast(
      on
        ? `${plural(n, "item")} ${n === 1 ? "comes" : "come"} back on **${formatShort(on)}**.`
        : `${plural(n, "item")} won't come back.`,
      "success",
      { label: "Undo", onClick: () => void bringBack({ dates: was }) },
    );
  };
  const choices: [string, IsoDate | null][] = [
    ...(pile.key === "due" ? [] : [["Today", today] as [string, IsoDate]]),
    ["Tomorrow", addDays(today, 1)],
    ["In 3 days", addDays(today, 3)],
    ["In 7 days", addDays(today, 7)],
    ["Off", null],
  ];

  return (
    <div className={`mend-page ${gutter}`}>
      <div data-move="table" aria-hidden="true" className="mend-table" />
      <PlaceHead
        here="mistakes"
        title={`${plural(data.total, "item")} to revisit`}
        sub={`${due > 0 ? `${due} due today.` : "None due today."} Wrong and skipped items stay here until you get them right.`}
      />
      <div className={TABLE}>
        <div data-move="tools" className="pt-5 max-[700px]:hidden">
          <SewingThings className="w-[min(480px,100%)]" />
        </div>
        <div className="grid items-start gap-x-12 gap-y-7 pt-5 min-[961px]:grid-cols-[minmax(0,1fr)_300px]">
          <section className="min-w-0">
            <div data-move="quilt-head" className="pb-[18px]">
              <Heading level={2} className="text-[24px]! text-(--post-on-desk)!">
                {pile.key === "due" ? (rest.length ? "Mend these first" : "To mend today") : pile.name}
              </Heading>
              {pile.late > 0 && (
                <Text className="text-(--post-on-desk)!">
                  {`${pile.late} of the ${n} ${pile.late === 1 ? "is" : "are"} late. The oldest come first.`}
                </Text>
              )}
            </div>
            <div ref={frame} data-move="quilt" className="mend-quilt grid p-3 min-[701px]:grid-cols-6">
              {framed.map((patch, i) => (
                <QuiltPatch
                  key={patch.id}
                  patch={patch}
                  index={i}
                  span={spanOf(i, framed.length)}
                  colour={clothOf(patch)}
                  onOpen={() => router.push(sitting([patch]))}
                />
              ))}
            </div>
            <div data-move="under" className="flex flex-wrap gap-3 pt-[26px]">
              <Button variant="primary" href={rest.length ? sitting(framed) : whole}>
                {rest.length ? `Mend these ${framed.length}` : n === 1 ? "Mend it" : `Mend all ${n}`}
              </Button>
              {rest.length > 0 && (
                <>
                  {n > SET && (
                    <Button className={SOFT} href={sitting(ordered.slice(0, SET))}>
                      {`The first ${SET}`}
                    </Button>
                  )}
                  <Button className={SOFT} href={whole}>
                    {pile.key !== "due" && n > SITTING_MAX ? `The first ${SITTING_MAX}` : `All ${n}`}
                  </Button>
                </>
              )}
            </div>
            {rest.length > 0 && (
              <div data-move="rest" className="pt-[34px]">
                <Heading level={2} className="text-[24px]! text-(--post-on-desk)!">
                  The rest of the quilt
                </Heading>
                <Text className="pt-0.5 pb-3 text-(--post-on-desk)!">
                  One square for each item. Press one to bring it up to the frame.
                </Text>
                {strips.map(({ name, list }) => {
                  const shown = wide.has(name) ? list : list.slice(0, SQUARES_SHOWN);
                  return (
                    <div
                      key={name}
                      className="grid gap-x-3 gap-y-1 border-t-2 border-dashed border-black/20 py-[9px] text-(--post-on-desk) min-[701px]:grid-cols-[132px_minmax(0,1fr)]"
                    >
                      <Text as="span" className="leading-tight! font-semibold text-(--post-on-desk)!">
                        {name}
                        <span className="text-sm font-normal max-[700px]:ml-2 min-[701px]:block">{list.length}</span>
                      </Text>
                      <div className="flex flex-wrap gap-[3px]">
                        {shown.map((patch) => (
                          <QuiltSquare
                            key={patch.id}
                            patch={patch}
                            colour={clothOf(patch)}
                            onPress={() => {
                              raised.current = true;
                              setFront((was) => [patch.id, ...was.filter((id) => id !== patch.id)].slice(0, IN_FRAME));
                            }}
                          />
                        ))}
                        {list.length > shown.length && (
                          <Button
                            className="min-h-10! rounded-[4px]! bg-book-paper! px-2.5! py-0! text-book-ink! shadow-none!"
                            onClick={() => setWide((was) => new Set([...was, name]))}
                            aria-label={`Show ${list.length - shown.length} more`}
                          >
                            {`+${list.length - shown.length}`}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div data-move="note" className="mend-note mt-7 w-fit max-w-full px-[18px] pt-3 pb-4">
              <Text className="font-semibold text-book-ink!">
                {pile.key === "due"
                  ? `Not today? Bring ${n > 1 ? `all ${n}` : "it"} back`
                  : `Bring ${n > 1 ? `all ${n}` : "it"} back`}
              </Text>
              <div className="mt-2 flex flex-wrap gap-[7px]">
                {choices.map(([label, on]) => (
                  <Button
                    key={label}
                    disabled={pending}
                    onClick={() => void move(on)}
                    className="min-h-11! rounded-[10px]! bg-transparent! px-3! py-1! font-medium! text-book-ink! shadow-[inset_0_0_0_2px_var(--book-line)]! hover:bg-book-paper-2! focus-visible:bg-book-paper-2!"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </section>
          <aside data-move="pile" className="min-w-0 max-[960px]:-order-1">
            <Heading level={2} className="pb-3 text-[24px]! text-(--post-on-desk)! max-[960px]:hidden">
              On the pile
            </Heading>
            <div className="grid gap-[3px] max-[960px]:flex max-[960px]:gap-2.5 max-[960px]:overflow-x-auto max-[960px]:pb-2 max-[960px]:[scrollbar-width:none] min-[961px]:pl-4">
              {piles.map((item, i) => (
                <QuiltFold
                  key={item.key}
                  pile={item}
                  index={i}
                  most={Math.max(...piles.map((each) => each.patches.length))}
                  open={item === pile}
                  onOpen={() => {
                    setOpenPile(item.key);
                    setFront([]);
                  }}
                />
              ))}
            </div>
          </aside>
        </div>
        {children}
      </div>
    </div>
  );
}
