"use client";
// The pieces of the discussion: a post, a whole conversation (its page, and in a dialog over a reading), the box to
// write in, and the posts about one reading or assignment. Who may do what: the author changes and removes their own
// posts, the asker or the instructor marks the answer, only the instructor pins.

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Callout,
  Card,
  Dialog,
  EmptyState,
  Heading,
  IconButton,
  Link,
  Loading,
  Pill,
  Rich,
  RichEditor,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { IconCheck, IconPencil, IconPin, IconReply, IconTrash } from "@/components/icons";
import { NavDiscussion } from "@/components/navIcons";
import { cx } from "@/components/utils";
import { useName } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { COURSE_LIMITS } from "@/lib/courses/rules";
import { ago, excerpt, initials, plural, quoteText } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { playerTime } from "@/lib/video";
import type { CourseAnchor, CoursePostRow, CourseRow } from "@/types/platform/courses";

export const Avatar = ({ name, teacher }: { name: string; teacher: boolean }) => (
  <span
    aria-hidden="true"
    className={cx(
      "grid size-9 flex-none place-items-center rounded-full text-[0.8rem] font-bold",
      teacher ? "bg-accent text-on-accent" : "bg-violet-soft text-violet",
    )}
  >
    {initials(name)}
  </span>
);

/** Where in a reading a post points. */
export const anchorText = (a: CourseAnchor | null) =>
  !a ? null : a.sec != null ? `at ${playerTime(a.sec)}` : a.page ? `page ${a.page}${a.quote ? "" : ", an area"}` : null;

export function PostCard({
  post,
  course,
  isAnswer,
  readOnly,
  onReply,
  onQuote,
  onAnswer,
  top,
  place,
}: {
  post: CoursePostRow;
  course: CourseRow;
  isAnswer?: boolean;
  readOnly: boolean;
  onReply?: () => void;
  onQuote?: (text: string) => void;
  /** marks (or unmarks) this reply as the answer; left out when you may not */
  onAnswer?: () => void;
  top?: boolean;
  /** what it is about, and where */
  place?: ReactNode;
}) {
  const mine = post.author_id === course.me_id;
  const teach = course.role === "teach";
  const edit = useCourseAction("editPost");
  const remove = useCourseAction("removePost");
  const flag = useCourseAction("flagPost");
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const text = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<{ x: number; y: number; text: string } | null>(null);

  // words selected in this post: offer to quote just those
  useEffect(() => {
    if (!onQuote || readOnly) return;
    const look = () => {
      const s = window.getSelection();
      const box = text.current;
      const words = s?.toString().trim();
      if (!s || s.isCollapsed || !box || !words || !box.contains(s.anchorNode) || !box.contains(s.focusNode))
        return setPick(null);
      const r = s.getRangeAt(0).getBoundingClientRect();
      const b = box.getBoundingClientRect();
      setPick({ x: Math.max(0, Math.min(b.width - 120, r.left - b.left)), y: r.bottom - b.top + 6, text: words });
    };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, [onQuote, readOnly]);

  return (
    <article
      className={cx(
        "glass-card relative rounded-lg border px-[18px] py-4",
        isAnswer ? "border-green shadow-[inset_4px_0_0_var(--green)]" : "border-line",
      )}
    >
      <header className="mb-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Avatar name={post.author} teacher={post.teacher} />
        <span className="font-bold">
          <Rich text={post.author} />
        </span>
        {post.teacher && <Pill tone="accent">Instructor</Pill>}
        {isAnswer && (
          <Pill tone="green">
            <IconCheck className="size-3.5" /> Answer
          </Pill>
        )}
        {top && post.pinned && <Pill tone="hi">Pinned</Pill>}
        <Text as="span" variant="hint">
          {ago(post.created_at)}
          {post.updated_at > post.created_at + 1000 && ", edited"}
        </Text>
        {mine && post.sent_at === null && (
          <Text as="span" variant="hint">
            Only in this browser so far
          </Text>
        )}
        {place && <span className="ml-auto text-[0.85rem] text-gray">{place}</span>}
      </header>
      {editing ? (
        <PostForm
          start={{ title: post.title, body: post.body }}
          withTitle={!!top && !post.anchor}
          label="Save"
          pending={edit.pending}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            const r = await edit.run({ post: post.id, title: v.title, body: v.body });
            if (r) setEditing(false);
            return !!r;
          }}
        />
      ) : (
        <div ref={text} className="relative">
          {post.anchor?.quote && (
            <blockquote className="mb-2.5 border-l-[3px] border-hi pl-3 text-ink-2 italic">
              {/* the reading's own words, shown as they are */}
              {post.anchor.quote}
            </blockquote>
          )}
          <Rich text={post.body} block />
          {pick && (
            <Button
              size="sm"
              variant="primary"
              className="absolute! z-10 shadow-lg"
              style={{ left: pick.x, top: pick.y }}
              // keep the selection until the click has read it
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onQuote!(pick.text);
                window.getSelection()?.removeAllRanges();
              }}
            >
              Quote this
            </Button>
          )}
        </div>
      )}
      {!readOnly && !editing && (
        <footer className="mt-3 flex flex-wrap items-center gap-1.5">
          {onReply && (
            <Button size="sm" variant="ghost" icon={<IconReply />} onClick={onReply}>
              Reply
            </Button>
          )}
          {onQuote && (
            <Button size="sm" variant="ghost" onClick={() => onQuote(post.body)}>
              Quote
            </Button>
          )}
          {onAnswer && (
            <Button size="sm" variant="ghost" icon={<IconCheck />} onClick={onAnswer}>
              {isAnswer ? "Not the answer" : "Mark as the answer"}
            </Button>
          )}
          {top && teach && (
            <Button
              size="sm"
              variant="ghost"
              icon={<IconPin />}
              onClick={() => void flag.run({ post: post.id, pinned: !post.pinned })}
            >
              {post.pinned ? "Unpin" : "Pin"}
            </Button>
          )}
          <span className="ml-auto flex">
            {mine && (
              <IconButton size="sm" variant="ghost" label="Edit your post" onClick={() => setEditing(true)}>
                <IconPencil />
              </IconButton>
            )}
            {(mine || teach) && (
              <IconButton size="sm" variant="ghost" label="Remove this post" onClick={() => setRemoving(true)}>
                <IconTrash />
              </IconButton>
            )}
          </span>
        </footer>
      )}
      <Dialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="Remove this post?"
        footer={
          <>
            <Button variant="soft" onClick={() => setRemoving(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={remove.pending}
              onClick={async () => {
                if (await remove.run({ post: post.id })) setRemoving(false);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <Text>
          {top ? "Its replies are hidden with it. This can't be undone." : "This can't be undone."}
          {post.sent_at !== null && " Others see it until the change reaches them."}
        </Text>
      </Dialog>
    </article>
  );
}

/** Title (optional) and text. `onSave` returning false keeps what was typed. */
export function PostForm({
  start = { title: "", body: "" },
  withTitle,
  label,
  pending,
  rows = 4,
  hint,
  value,
  onValue,
  onCancel,
  onSave,
}: {
  start?: { title: string; body: string };
  withTitle: boolean;
  label: string;
  pending: boolean;
  rows?: number;
  hint?: string;
  /** the text, when the form's owner keeps it (a quote lands in it) */
  value?: string;
  onValue?: (v: string) => void;
  onCancel?: () => void;
  onSave: (v: { title: string; body: string }) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(start.title);
  const [own, setOwn] = useState(start.body);
  const body = value ?? own;
  const setBody = onValue ?? setOwn;
  const tooLong = body.length > COURSE_LIMITS.post;
  const ok = body.trim() && !tooLong && (!withTitle || title.trim());
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok || pending) return;
        if (await onSave({ title: title.trim(), body })) {
          setTitle("");
          setBody("");
        }
      }}
    >
      {withTitle && (
        <TextField
          label="Title"
          placeholder="Your question in one line"
          maxLength={COURSE_LIMITS.title}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      )}
      <RichEditor
        label={withTitle ? "Text" : undefined}
        placeholder={withTitle ? undefined : "Write…"}
        rows={rows}
        value={body}
        onChange={setBody}
        hint={hint}
      />
      {tooLong && <Text variant="error">{`That's too long: at most ${COURSE_LIMITS.post} characters.`}</Text>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={!ok} loading={pending}>
          {label}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Says where a post goes, before it is written. */
export const reach = (c: CourseRow) =>
  c.online_at
    ? "Everybody in the course can read it."
    : c.role === "teach"
      ? "Your students get it with the next course file you share."
      : "Your instructor gets it with your next hand-in file, and the class with the course file after that.";

/** One conversation, with the box to answer in. */
export function ThreadView({ id, readOnly, compact }: { id: string; readOnly: boolean; compact?: boolean }) {
  const { data, error } = useCourseQuery("thread", { post: id });
  const flag = useCourseAction("flagPost");
  const send = useCourseAction("post");
  const { ask, dialog } = useName();
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  if (error) return <Callout tone="warn">{error}</Callout>;
  if (data === undefined) return <Loading label="Opening the conversation…" />;
  if (!data) return <EmptyState title="This post was removed" />;
  const { course, post, item, replies } = data;
  const mayAnswer = !readOnly && (course.role === "teach" || post.author_id === course.me_id);
  const write = () => {
    const area = box.current?.querySelector("textarea");
    area?.focus();
    area?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const quote = (author: string) => (words: string) => {
    setText((t) => (t.trim() ? `${t.trimEnd()}\n\n` : "") + quoteText(author, words));
    write();
  };
  const where = anchorText(post.anchor);
  const place = item && (
    <Link href={to.item(course.id, item, post.anchor ? post.id : undefined)}>
      {`${item.name}${where ? `, ${where}` : ""}`}
    </Link>
  );
  return (
    <div className="grid gap-3.5">
      <PostCard
        post={post}
        course={course}
        top
        readOnly={readOnly}
        onReply={write}
        onQuote={quote(post.author)}
        place={compact ? where : place}
      />
      {replies.length > 0 && (
        <div className="grid gap-3.5 min-[700px]:ml-8">
          <Heading level={2} className="text-[1.05rem]!">
            {plural(replies.length, "reply", "replies")}
          </Heading>
          {replies.map((r) => (
            <PostCard
              key={r.id}
              post={r}
              course={course}
              isAnswer={r.id === post.answer_id}
              readOnly={readOnly}
              onQuote={quote(r.author)}
              onAnswer={
                mayAnswer
                  ? () => void flag.run({ post: post.id, answer: r.id === post.answer_id ? null : r.id })
                  : undefined
              }
            />
          ))}
        </div>
      )}
      {!readOnly && (
        <div ref={box} className="min-[700px]:ml-8">
          <Card>
            <PostForm
              withTitle={false}
              label="Reply"
              pending={send.pending}
              hint={reach(course)}
              value={text}
              onValue={setText}
              onSave={(v) =>
                new Promise((done) =>
                  ask(async (name) => {
                    const r = await send.run({ course: course.id, parent: post.id, body: v.body, name });
                    if (r) toast(course.online_at ? "Reply added." : "Reply saved in this browser.");
                    done(!!r);
                  }),
                )
              }
            />
          </Card>
        </div>
      )}
      {dialog}
    </div>
  );
}

/** What was said about one reading or assignment, and the box to ask about it. */
export function ItemPosts({
  course,
  item,
  posts,
  readOnly,
  anchorNow,
  onJump,
}: {
  course: CourseRow;
  item: { id: string; name: string };
  posts: CoursePostRow[];
  readOnly: boolean;
  /** a video: the moment a new post would be about */
  anchorNow?: () => CourseAnchor | null;
  /** go to the place a post points at */
  onJump?: (p: CoursePostRow) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<{ anchor: CourseAnchor | null } | null>(null);
  const send = useCourseAction("post");
  const { ask, dialog } = useName();
  const toast = useToast();
  const tops = posts.filter((p) => !p.parent_id);
  return (
    <Card
      title="Class discussion"
      subtitle="Everybody in the course can read this."
      actions={
        !readOnly &&
        !writing && (
          <Button size="sm" variant="soft" onClick={() => setWriting({ anchor: anchorNow?.() ?? null })}>
            Ask something
          </Button>
        )
      }
    >
      {writing && (
        <div className="mb-4 grid gap-2 border-b border-line pb-4">
          {writing.anchor && (
            <span className="flex flex-wrap items-center gap-2">
              <Pill tone="blue">{`About the moment ${anchorText(writing.anchor)}`}</Pill>
              <Button size="sm" variant="ghost" onClick={() => setWriting({ anchor: null })}>
                About the whole video instead
              </Button>
            </span>
          )}
          <PostForm
            withTitle={!writing.anchor}
            label="Post"
            rows={3}
            pending={send.pending}
            hint={reach(course)}
            onCancel={() => setWriting(null)}
            onSave={(v) =>
              new Promise((done) =>
                ask(async (name) => {
                  const r = await send.run({ course: course.id, item: item.id, ...v, anchor: writing.anchor, name });
                  if (r) {
                    toast(course.online_at ? "Posted." : "Post saved in this browser.");
                    setWriting(null);
                  }
                  done(false);
                }),
              )
            }
          />
        </div>
      )}
      {tops.length ? (
        <ul className="m-0 list-none p-0">
          {tops.map((p) => {
            const n = posts.filter((x) => x.parent_id === p.id).length;
            const where = anchorText(p.anchor);
            return (
              <li key={p.id} className="flex items-start gap-3 border-t border-line-2 py-3 first:border-t-0">
                <Avatar name={p.author} teacher={p.teacher} />
                <div className="min-w-0 flex-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-3 text-left text-[0.98rem]! text-ink! whitespace-normal!"
                    onClick={() => setOpen(p.id)}
                  >
                    {p.title || excerpt(p.body, 110)}
                  </Button>
                  <Text variant="hint" as="div" className="flex flex-wrap items-center gap-x-2">
                    <span>{`${p.author}, ${ago(p.created_at)}`}</span>
                    <span>{n ? plural(n, "reply", "replies") : "No replies yet"}</span>
                    {p.answer_id && <Pill tone="green">Answered</Pill>}
                  </Text>
                </div>
                {where && (
                  <Button size="sm" variant="soft" onClick={() => onJump?.(p)} disabled={!onJump}>
                    {where}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        !writing && (
          <EmptyState icon={<NavDiscussion />} title="Nobody has asked anything yet">
            If something puzzled you, it puzzled others too.
          </EmptyState>
        )
      )}
      <ThreadDialog id={open} onClose={() => setOpen(null)} readOnly={readOnly} />
      {dialog}
    </Card>
  );
}

export function ThreadDialog({ id, onClose, readOnly }: { id: string | null; onClose: () => void; readOnly: boolean }) {
  return (
    <Dialog open={id !== null} onClose={onClose} title="Conversation" size="wide">
      {id && <ThreadView id={id} readOnly={readOnly} compact />}
    </Dialog>
  );
}
