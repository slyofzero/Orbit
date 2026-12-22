"use client";
// The Discussion pages, the same for students (/courses/c/discussion) and the instructor (/courses/teach/c/discussion):
// the list, one conversation, and a new post.

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Button,
  Card,
  Dropdown,
  EmptyState,
  Link,
  Pill,
  SearchField,
  Segmented,
  Text,
  useToast,
} from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { NavDiscussion } from "@/components/navIcons";
import { cx } from "@/components/utils";
import { CoursePage, useName, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { HandinButton } from "@/components/courses/Handin";
import { Avatar, PostForm, ThreadView, anchorText, reach } from "@/components/courses/Posts";
import { ago, excerpt, plural } from "@/lib/courses/words";
import { courseSide, to } from "@/lib/courses/routes";
import type { DiscussionFilter } from "@/lib/courses/logic";

const useSide = () => courseSide(usePathname()) === "teach";

export function DiscussionPage() {
  const course = useParam("course");
  const teach = useSide();
  const [filter, setFilter] = useState<DiscussionFilter>("all");
  const [q, setQ] = useState("");
  const [more, setMore] = useState(0);
  const { data, error } = useCourseQuery("discussion", { course, filter, q, more });
  const readOnly = !!data && data.course.role === "teach" && !teach;
  return (
    <CoursePage
      course={data?.course}
      error={error}
      title="Discussion"
      sub={
        data?.unsent && !data.course.online_at && !readOnly
          ? `${plural(data.unsent, "post is", "posts are")} only in this browser so far. ${teach ? "Students get them with the next course file you share." : "They travel in your next hand-in file."}`
          : undefined
      }
      actions={
        !readOnly && (
          <>
            {data && !teach && !data.course.online_at && data.unsent > 0 && (
              <HandinButton course={course} variant="soft" />
            )}
            <Button variant="primary" icon={<IconPlus />} href={to.newPost(course, teach)}>
              New post
            </Button>
          </>
        )
      }
    >
      {data && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Show"
              value={filter}
              onChange={(f) => {
                setFilter(f);
                setMore(0);
              }}
              segments={[
                { value: "all", label: `All (${data.counts.all})` },
                { value: "open", label: `Not answered (${data.counts.open})` },
                { value: "mine", label: "Mine" },
              ]}
            />
            <div className="min-w-[200px] flex-1">
              <SearchField label="Search the discussion" value={q} onChange={setQ} />
            </div>
          </div>
          {data.threads.length ? (
            <Card className="py-2!">
              <ul className="m-0 list-none p-0">
                {data.threads.map(({ post, replies, last_at, item }) => {
                  const where = anchorText(post.anchor);
                  return (
                    <li key={post.id} className="flex items-start gap-3 border-t border-line-2 py-3.5 first:border-t-0">
                      <Avatar name={post.author} teacher={post.teacher} />
                      <div className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <Link href={to.post(course, teach, post.id)} variant="subtle" className="font-bold">
                            {post.title || excerpt(post.body, 90)}
                          </Link>
                          {post.pinned && <Pill tone="hi">Pinned</Pill>}
                          {post.answer_id && <Pill tone="green">Answered</Pill>}
                        </span>
                        {post.title && (
                          <Text variant="small" className="mt-0.5 line-clamp-2">
                            {excerpt(post.body)}
                          </Text>
                        )}
                        <Text variant="hint" className="mt-1">
                          {`${post.author}${post.teacher ? " (instructor)" : ""} · ${item ? item.name + (where ? `, ${where}` : "") : "General"} · ${replies ? `last reply ${ago(last_at)}` : ago(post.created_at)}`}
                        </Text>
                      </div>
                      <span
                        className={cx(
                          "grid flex-none justify-items-center leading-tight",
                          replies ? "text-ink" : "text-gray",
                        )}
                      >
                        <span className="font-display text-[1.2rem] font-bold tabular-nums">{replies}</span>
                        <span className="text-[0.75rem] text-gray">{replies === 1 ? "reply" : "replies"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {data.total > data.threads.length && (
                <div className="border-t border-line-2 py-3 text-center">
                  <Button size="sm" variant="soft" onClick={() => setMore(more + 1)}>
                    {`Show more (${data.total - data.threads.length} left)`}
                  </Button>
                </div>
              )}
            </Card>
          ) : (
            <EmptyState
              icon={<NavDiscussion />}
              title={
                q
                  ? "Nothing matches"
                  : filter === "open"
                    ? "Everything is answered"
                    : filter === "mine"
                      ? "You haven't written anything yet"
                      : "It's quiet in here"
              }
              action={
                !readOnly && !q && filter !== "open" ? (
                  <Button variant="soft" href={to.newPost(course, teach)}>
                    Write the first post
                  </Button>
                ) : undefined
              }
            >
              {q ? "Try fewer or other words." : undefined}
            </EmptyState>
          )}
        </div>
      )}
    </CoursePage>
  );
}

export function PostPage() {
  const course = useParam("course");
  const id = useParam("post");
  const teach = useSide();
  const { data, error } = useCourseQuery("thread", { post: id });
  const list = useCourseQuery("course", { course });
  return (
    <CoursePage
      course={list.data}
      loading={list.loading || (data === undefined && !error)}
      error={error}
      back={{ href: to.discussion(course, teach), label: "Discussion" }}
      title={data ? data.post.title || (data.item ? `About ${data.item.name}` : "Post") : "Post"}
    >
      <div className="max-w-[900px]">
        <ThreadView id={id} readOnly={list.data?.role === "teach" && !teach} />
      </div>
    </CoursePage>
  );
}

export function NewPostPage() {
  const course = useParam("course");
  const teach = useSide();
  const { data, error } = useCourseQuery("student", { course }); // shared things only, for the instructor too
  const [about, setAbout] = useState(useParam("item") || "general");
  const send = useCourseAction("post");
  const { ask, dialog } = useName();
  const router = useRouter();
  const toast = useToast();
  const readOnly = !!data && data.course.role === "teach" && !teach;
  return (
    <CoursePage
      course={data?.course}
      error={error}
      back={{ href: to.discussion(course, teach), label: "Discussion" }}
      title="New post"
    >
      {readOnly ? (
        <EmptyState title="Posting is off in the student view" />
      ) : (
        data && (
          <Card className="max-w-[820px]">
            <div className="grid gap-4">
              <Dropdown
                label="About"
                searchable={data.items.length > 8}
                value={about}
                onChange={setAbout}
                options={[
                  { value: "general", label: "General" },
                  ...data.items.filter((i) => !i.gone_at).map((i) => ({ value: i.id, label: i.name })),
                ]}
              />
              <PostForm
                withTitle
                label="Post"
                rows={8}
                pending={send.pending}
                hint={reach(data.course)}
                onCancel={() => router.push(to.discussion(course, teach))}
                onSave={(v) =>
                  new Promise((done) =>
                    ask(async (name) => {
                      const r = await send.run({ course, item: about === "general" ? null : about, ...v, name });
                      done(false); // the page is left, or keeps what was typed
                      if (!r) return;
                      toast(data.course.online_at ? "Posted." : "Post saved in this browser.");
                      router.push(to.post(course, teach, r.id));
                    }),
                  )
                }
              />
            </div>
          </Card>
        )
      )}
      {dialog}
    </CoursePage>
  );
}
