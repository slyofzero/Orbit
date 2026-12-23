"use client";
// /courses/c/reading?course=…&item=…: a PDF, a video, an article or a page, with the class's posts about it.

import { useEffect, useRef, useState } from "react";
import { Button, Card, EmptyState, IconButton, Pill, Rich, Text, TextArea, VideoClip, useToast } from "@/components/ui";
import { IconCheck, IconExternal, IconPencil, IconTrash } from "@/components/icons";
import { CoursePage, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { CoursePdf } from "@/components/courses/CoursePdf";
import { ItemPosts } from "@/components/courses/Posts";
import { COURSE_LIMITS, KIND_LABEL, hostOf } from "@/lib/courses/rules";
import { to } from "@/lib/courses/routes";
import { formatDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import { playerTime, videoDefaults, youtubeId } from "@/lib/video";
import type { ItemPage } from "@/lib/courses/logic";
import type { CourseNoteRow } from "@/types/platform/courses";

export function ReadingPage() {
  const course = useParam("course");
  const id = useParam("item");
  const at = useParam("at");
  const list = useCourseQuery("course", { course });
  const { data, error } = useCourseQuery("item", { item: id });
  const tick = useCourseAction("tick");
  const readOnly = data?.course.role === "teach";
  const i = data?.item;
  const done = !!data?.state?.done_at;
  return (
    <CoursePage
      course={list.data}
      loading={list.loading || (data === undefined && !error)}
      error={error ?? (data === null ? "Your instructor took this out of the course, or hasn't shared it." : null)}
      back={{ href: to.readings(course), label: "Readings" }}
      title={i?.name ?? ""}
      sub={
        i && (
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone="blue">{KIND_LABEL[i.kind]}</Pill>
            {i.topic && <span>{i.topic}</span>}
            {i.on_date && <span>{`For ${formatDate(i.on_date)}`}</span>}
          </span>
        )
      }
      actions={
        data &&
        !readOnly && (
          <Button
            variant={done ? "soft" : "primary"}
            icon={<IconCheck />}
            aria-pressed={done}
            onClick={() => void tick.run({ item: id, done: !done })}
          >
            {done ? "Done" : "Mark as done"}
          </Button>
        )
      }
    >
      {data && <Body key={data.item.id} page={data} readOnly={!!readOnly} at={at} />}
    </CoursePage>
  );
}

const TheNote = ({ text }: { text: string | null }) =>
  text ? (
    <Card title="From your instructor">
      <Rich text={text} block />
    </Card>
  ) : null;

function Body({ page, readOnly, at }: { page: ItemPage; readOnly: boolean; at: string }) {
  const { item, course, posts } = page;
  const [jump, setJump] = useState(at ? { id: at, key: 1 } : null);
  const reader = useRef<HTMLDivElement>(null);
  if (item.kind === "video") return <VideoReading page={page} readOnly={readOnly} at={at} />;
  const discussion = (
    <ItemPosts
      course={course}
      item={item}
      posts={posts}
      readOnly={readOnly || !!item.gone_at}
      onJump={
        item.kind === "pdf"
          ? (p) => {
              setJump((j) => ({ id: p.id, key: (j?.key ?? 0) + 1 }));
              reader.current?.scrollIntoView({ block: "start" });
            }
          : undefined
      }
    />
  );
  if (item.kind === "pdf")
    return (
      <div className="grid gap-5">
        <TheNote text={item.note} />
        <div ref={reader} className="min-w-0 scroll-mt-4">
          <CoursePdf
            page={page}
            file={{ hash: item.file_hash, url: item.url, name: item.file_name ?? item.name }}
            readOnly={readOnly}
            goTo={jump}
          />
        </div>
        {discussion}
      </div>
    );
  if (item.kind === "link")
    return (
      <div className="grid max-w-[860px] gap-5">
        <TheNote text={item.note} />
        <Card>
          <div className="grid justify-items-start gap-3">
            <Text className="font-bold">{hostOf(item.url ?? "")}</Text>
            <Text variant="muted">
              It opens in a new tab, because most sites don't allow being shown inside another app. Come back here to
              tick it off or to talk about it.
            </Text>
            {item.url && (
              <Button variant="primary" iconAfter={<IconExternal />} href={item.url}>
                Open the page
              </Button>
            )}
          </div>
        </Card>
        {discussion}
      </div>
    );
  return (
    <div className="grid max-w-[860px] gap-5">
      <Card>
        <Rich text={item.note ?? ""} block />
      </Card>
      {discussion}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------- video

function VideoReading({ page, readOnly, at }: { page: ItemPage; readOnly: boolean; at: string }) {
  const { item, course, posts, notes } = page;
  const settings = useQuery("settings.all").data; // speed and captions, as chosen in Settings
  const id = youtubeId(item.url ?? "");
  const now = useRef(item.from_sec ?? 0);
  const startPost = posts.find((p) => p.id === at && p.anchor?.sec != null);
  const [seek, setSeek] = useState<{ sec: number; key: number } | null>(null);
  const jump = (sec: number) => setSeek((s) => ({ sec, key: (s?.key ?? 0) + 1 }));
  const part = item.from_sec || item.to_sec;
  return (
    <div className="grid items-start gap-5 min-[1080px]:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
      <div className="grid min-w-0 gap-5">
        {id ? (
          <VideoClip
            videoId={id}
            url={item.url!}
            title={item.name}
            from={startPost?.anchor?.sec ?? item.from_sec}
            to={startPost ? null : item.to_sec}
            autoPlay={false}
            defaults={videoDefaults(settings)}
            seekTo={seek}
            onTime={(sec) => (now.current = sec)}
          />
        ) : (
          <EmptyState title="This video's address doesn't work" />
        )}
        {part ? (
          <span>
            <Pill tone="hi">
              {`Watch this part: ${playerTime(item.from_sec ?? 0)} to ${item.to_sec ? playerTime(item.to_sec) : "the end"}`}
            </Pill>
          </span>
        ) : null}
        <TheNote text={item.note} />
        <ItemPosts
          course={course}
          item={item}
          posts={posts}
          readOnly={readOnly || !!item.gone_at}
          anchorNow={() => ({ sec: Math.floor(now.current) })}
          onJump={(p) => p.anchor?.sec != null && jump(p.anchor.sec)}
        />
      </div>
      <VideoNotes item={item.id} notes={notes} readOnly={readOnly} now={now} onJump={jump} />
    </div>
  );
}

/** Private notes, each at a moment. The moment is caught when the typing starts, not when it ends. */
function VideoNotes({
  item,
  notes,
  readOnly,
  now,
  onJump,
}: {
  item: string;
  notes: CourseNoteRow[];
  readOnly: boolean;
  now: { current: number };
  onJump: (sec: number) => void;
}) {
  const save = useCourseAction("saveNote");
  const remove = useCourseAction("removeNote");
  const restore = useCourseAction("restoreNote");
  const toast = useToast();
  const [text, setText] = useState("");
  const [sec, setSec] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  // the button shows the moment the note would get, moving with the video until typing starts
  const [shown, setShown] = useState(Math.floor(now.current));
  useEffect(() => {
    const t = setInterval(() => setShown(Math.floor(now.current)), 500);
    return () => clearInterval(t);
  }, [now]);
  const sorted = [...notes].sort((a, b) => (a.anchor.sec ?? 0) - (b.anchor.sec ?? 0));
  const add = async () => {
    const body = text.trim();
    if (!body) return;
    if (await save.run({ item, label: "key", anchor: { sec: sec ?? Math.floor(now.current) }, body })) {
      setText("");
      setSec(null);
    }
  };
  return (
    <Card title="Your notes" subtitle="Only you see these. They stay in this browser.">
      {readOnly ? (
        <Text variant="hint">Students write their own notes here.</Text>
      ) : (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <TextArea
            label={`Note at ${playerTime(sec ?? shown)}`}
            rows={2}
            maxLength={COURSE_LIMITS.comment}
            placeholder="What happens here?"
            value={text}
            onChange={(e) => {
              if (sec === null && e.target.value) setSec(Math.floor(now.current));
              if (!e.target.value) setSec(null);
              setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void add();
            }}
          />
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" variant="primary" disabled={!text.trim()} loading={save.pending}>
              Add note
            </Button>
            <Text variant="hint">Enter adds it.</Text>
          </div>
        </form>
      )}
      <ul className="m-0 mt-3 list-none p-0">
        {sorted.map((n) => (
          <li key={n.id} className="flex items-start gap-2 border-t border-line-2 py-2.5">
            <Button size="sm" variant="soft" className="tabular-nums" onClick={() => onJump(n.anchor.sec ?? 0)}>
              {playerTime(n.anchor.sec ?? 0)}
            </Button>
            {editing?.id === n.id ? (
              <form
                className="grid flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const body = editing.body.trim();
                  if (body && (await save.run({ item, id: n.id, label: n.label, anchor: n.anchor, body })))
                    setEditing(null);
                }}
              >
                <TextArea
                  autoFocus
                  aria-label="Your note"
                  rows={2}
                  maxLength={COURSE_LIMITS.comment}
                  value={editing.body}
                  onChange={(e) => setEditing({ id: n.id, body: e.target.value })}
                />
                <span className="flex gap-2">
                  <Button type="submit" size="sm" variant="primary" disabled={!editing.body.trim()}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </span>
              </form>
            ) : (
              <>
                <div className="min-w-0 flex-1 pt-1">
                  <Rich text={n.body} block />
                </div>
                <IconButton
                  size="sm"
                  variant="ghost"
                  label="Edit note"
                  onClick={() => setEditing({ id: n.id, body: n.body })}
                >
                  <IconPencil />
                </IconButton>
                <IconButton
                  size="sm"
                  variant="ghost"
                  label="Remove note"
                  onClick={async () => {
                    const gone = await remove.run({ id: n.id });
                    if (gone)
                      toast("Note removed.", "neutral", { label: "Undo", onClick: () => void restore.run(gone) });
                  }}
                >
                  <IconTrash />
                </IconButton>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
