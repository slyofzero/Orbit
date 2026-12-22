"use client";
// /courses/teach/c?course=…: everything in a course, by week or topic, each a draft or shared. New things are drafts.

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Heading,
  IconButton,
  Link,
  Pill,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { IconArrowDown, IconArrowUp, IconEye, IconLock, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { NavContent } from "@/components/navIcons";
import { CoursePage, KindIcon, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { CourseForm } from "@/components/courses/MakeCourse";
import { KIND_LABEL, groupByTopic } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { formatDate } from "@/lib/dates";
import type { CourseResult } from "@/lib/courses/logic";
import type { CourseItemKind } from "@/types/platform/courses";

type Item = CourseResult<"content">["items"][number];

const KINDS: { kind: CourseItemKind; text: string }[] = [
  { kind: "pdf", text: "Notes, a paper, a chapter. Students highlight and comment in Orbit." },
  { kind: "video", text: "From YouTube, whole or only a part." },
  { kind: "link", text: "A page on another site, with a word on why to read it." },
  { kind: "page", text: "Something you write here: a welcome, instructions, a summary." },
  { kind: "assignment", text: "Questions to solve: choices, numbers, short answers, code." },
];

export function ContentPage() {
  const id = useParam("course");
  const { data, error } = useCourseQuery("content", { course: id });
  const share = useCourseAction("shareItems");
  const move = useCourseAction("moveItem");
  const remove = useCourseAction("removeItem");
  const restore = useCourseAction("restoreItem");
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [sharingAll, setSharingAll] = useState<Item[] | null>(null);

  const doRemove = async (i: Item) => {
    setRemoving(null);
    const gone = await remove.run({ item: i.id });
    if (gone) toast(`Removed "${i.name}".`, "neutral", { label: "Undo", onClick: () => void restore.run(gone) });
  };
  const doShare = async (ids: string[], shared: boolean) => {
    const n = await share.run({ ids, shared });
    if (!n) return;
    toast(
      shared
        ? `${plural(n, "thing is", "things are")} marked as shared. Students get ${n === 1 ? "it" : "them"} the next time you share the course.`
        : "It's a draft again. Students lose it the next time you share the course.",
    );
  };

  const groups = groupByTopic(data?.items ?? []);
  return (
    <CoursePage
      course={data?.course}
      error={error}
      title={data?.course.name ?? ""}
      sub={
        data && data.items.length > 0
          ? data.changed
            ? "Something changed since you last shared the course. Students don't see it yet."
            : data.course.shared_at
              ? "Students have the newest version."
              : "Not shared with anybody yet."
          : undefined
      }
      actions={
        <>
          <Button variant="ghost" icon={<IconPencil />} onClick={() => setSettings(true)}>
            Course details
          </Button>
          <Button variant="ghost" icon={<IconEye />} href={to.week(id)}>
            Preview
          </Button>
          <Button variant={data?.changed ? "special" : "soft"} href={to.share(id)}>
            Share the course
          </Button>
          <Button variant="primary" icon={<IconPlus />} onClick={() => setAdding(true)}>
            Add
          </Button>
        </>
      }
    >
      {data && !data.items.length && (
        <EmptyState
          icon={<NavContent />}
          title="Nothing here yet"
          action={
            <Button variant="primary" icon={<IconPlus />} onClick={() => setAdding(true)}>
              Add the first thing
            </Button>
          }
        >
          A reading, a video, a page of your own or an assignment. It starts as a draft that only you can see.
        </EmptyState>
      )}
      <div className="grid gap-5">
        {groups.map((g, gi) => {
          const drafts = g.items.filter((i) => !i.shared_at);
          return (
            <Card key={g.topic || "-"} className="px-3! sm:px-[22px]!">
              <header className="mb-2 flex flex-wrap items-center gap-2 px-1.5">
                <Heading level={2} className="mr-auto">
                  {g.topic || "No topic"}
                </Heading>
                {drafts.length > 1 && (
                  <Button size="sm" variant="ghost" onClick={() => setSharingAll(drafts)}>
                    {`Share all ${drafts.length} drafts`}
                  </Button>
                )}
                {groups.length > 1 && (
                  <span className="flex">
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Move ${g.topic || "this group"} up`}
                      disabled={gi === 0}
                      onClick={() => void move.run({ item: g.items[0].id, dir: -1, topic: true })}
                    >
                      <IconArrowUp />
                    </IconButton>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Move ${g.topic || "this group"} down`}
                      disabled={gi === groups.length - 1}
                      onClick={() => void move.run({ item: g.items[0].id, dir: 1, topic: true })}
                    >
                      <IconArrowDown />
                    </IconButton>
                  </span>
                )}
              </header>
              <ul className="m-0 grid list-none gap-0 p-0">
                {g.items.map((i, k) => (
                  <li
                    key={i.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-2 px-1.5 py-3 first:border-t-0"
                  >
                    <KindIcon kind={i.kind} />
                    <div className="min-w-[180px] flex-1">
                      <Link href={to.edit(id, { item: i.id })} variant="subtle" className="font-bold">
                        {i.name}
                      </Link>
                      <Text as="div" variant="hint">
                        {[
                          i.on_date
                            ? `${i.kind === "assignment" ? "Due" : "For"} ${formatDate(i.on_date)}`
                            : i.kind === "assignment"
                              ? "No due date"
                              : "No day set",
                          i.kind === "assignment" ? plural(i.questions, "question", "questions") : "",
                          i.handedIn ? `${i.handedIn} handed in` : "",
                          i.posts ? plural(i.posts, "post", "posts") : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </div>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Pill tone={i.shared_at ? "green" : "hi"}>{i.shared_at ? "Shared" : "Draft"}</Pill>
                      <Button
                        size="sm"
                        variant="soft"
                        icon={i.shared_at ? <IconLock /> : undefined}
                        onClick={() => void doShare([i.id], !i.shared_at)}
                      >
                        {i.shared_at ? "Make a draft" : "Share"}
                      </Button>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Move ${i.name} up`}
                        disabled={k === 0}
                        onClick={() => void move.run({ item: i.id, dir: -1 })}
                      >
                        <IconArrowUp />
                      </IconButton>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Move ${i.name} down`}
                        disabled={k === g.items.length - 1}
                        onClick={() => void move.run({ item: i.id, dir: 1 })}
                      >
                        <IconArrowDown />
                      </IconButton>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Remove ${i.name}`}
                        onClick={() => (i.handedIn || i.posts ? setRemoving(i) : void doRemove(i))}
                      >
                        <IconTrash />
                      </IconButton>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>

      <Dialog open={adding} onClose={() => setAdding(false)} title="What do you want to add?">
        <div className="grid gap-2">
          {KINDS.map((k) => (
            <AddKind key={k.kind} kind={k.kind} text={k.text} href={to.edit(id, { kind: k.kind })} />
          ))}
        </div>
      </Dialog>
      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remove "${removing?.name ?? ""}"?`}
        footer={
          <>
            <Button variant="soft" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button variant="danger" icon={<IconTrash />} onClick={() => removing && void doRemove(removing)}>
              Remove
            </Button>
          </>
        }
      >
        <Text>
          {`It goes with ${[
            removing?.handedIn ? plural(removing.handedIn, "piece of work handed in", "pieces of work handed in") : "",
            removing?.posts ? plural(removing.posts, "post", "posts") : "",
          ]
            .filter(Boolean)
            .join(" and ")}, marks included. You can undo it right after.`}
        </Text>
      </Dialog>
      <Dialog
        open={sharingAll !== null}
        onClose={() => setSharingAll(null)}
        title={`Share ${sharingAll?.length ?? 0} drafts?`}
        footer={
          <>
            <Button variant="soft" onClick={() => setSharingAll(null)}>
              Not yet
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const ids = sharingAll!.map((i) => i.id);
                setSharingAll(null);
                void doShare(ids, true);
              }}
            >
              Share them
            </Button>
          </>
        }
      >
        <Text block>{(sharingAll ?? []).map((i) => `- ${KIND_LABEL[i.kind]}: ${i.name}`).join("\n")}</Text>
      </Dialog>
      <CourseSettings
        open={settings}
        onClose={() => setSettings(false)}
        course={data?.course}
        drafts={data?.items.filter((i) => !i.shared_at).length ?? 0}
      />
    </CoursePage>
  );
}

function AddKind({ kind, text, href }: { kind: CourseItemKind; text: string; href: string }) {
  const router = useRouter();
  return (
    <Button
      variant="soft"
      shape="box"
      block
      className="justify-start! gap-3.5! px-3.5! py-3! text-left whitespace-normal!"
      onClick={() => router.push(href)}
    >
      <KindIcon kind={kind} />
      <span className="grid gap-1 leading-snug">
        <span className="text-[1rem] font-bold">{KIND_LABEL[kind]}</span>
        <span className="font-normal text-gray">{text}</span>
      </span>
    </Button>
  );
}

/** Name, description and the way out. */
function CourseSettings({
  open,
  onClose,
  course,
  drafts,
}: {
  open: boolean;
  onClose: () => void;
  course: CourseResult<"content">["course"] | undefined;
  drafts: number;
}) {
  const edit = useCourseAction("editCourse");
  const remove = useCourseAction("removeCourse");
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");
  if (!course) return null;
  return (
    <Dialog open={open} onClose={onClose} title={deleting ? "Delete this course?" : "Course details"}>
      {!open ? null : deleting ? (
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (typed.trim().toLowerCase() !== "delete") return;
            if (await remove.run({ course: course.id })) {
              toast(`Deleted "${course.name}" from this browser.`);
              router.push(to.home);
            }
          }}
        >
          <Text block>
            {`Everything in **${course.name}** goes from this browser: ${drafts ? `${plural(drafts, "draft", "drafts")}, ` : ""}the shared things, the work handed in, marks and the discussion. Students keep the copies they have.${course.online_at ? "\n\nThe online course stays online. Take it down on the Share page first if you don't want that." : ""}`}
          </Text>
          <TextField autoFocus label="Type delete to go on" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="soft" onClick={() => setDeleting(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="danger" disabled={typed.trim().toLowerCase() !== "delete"}>
              Delete the course
            </Button>
          </div>
        </form>
      ) : (
        <div className="grid gap-5">
          <CourseForm
            start={{ name: course.name, about: course.about ?? "", teacher: course.teacher }}
            label="Save"
            pending={edit.pending}
            onSave={async (v) => {
              if (await edit.run({ course: course.id, ...v })) onClose();
            }}
          />
          <div className="border-t border-line pt-4">
            <Button size="sm" variant="danger" onClick={() => setDeleting(true)}>
              Delete the course…
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
