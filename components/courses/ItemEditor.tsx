"use client";
// /courses/teach/c/item?course=…&kind=… (a new thing) or &item=… (an existing one): asks only what that kind needs.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Callout,
  Card,
  DatePicker,
  FileInput,
  Heading,
  IconButton,
  Pill,
  RadioGroup,
  Rich,
  RichEditor,
  Segmented,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { IconArrowDown, IconArrowUp, IconCopy, IconEye, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { useImageAdder } from "@/components/utils";
import { CoursePage, KindIcon, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery, useCourses } from "@/components/courses/CoursesProvider";
import { QuestionForm } from "@/components/courses/QuestionForm";
import { ofFile } from "@/lib/courses/questions";
import { fileProblem } from "@/lib/courses/file";
import {
  COURSE_LIMITS,
  KIND_LABEL,
  MAX_PDF_BYTES,
  groupByTopic,
  readTime,
  sizeText,
  webUrl,
} from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { hashImage } from "@/lib/images";
import { TYPE_LABEL, moveIn } from "@/lib/manage";
import { fileImageBytes, parseQuestionFile } from "@/lib/questionFile";
import { playerTime, youtubeId } from "@/lib/video";
import type { ItemInput, QuestionInput } from "@/lib/courses/logic";
import type { StoredFile } from "@/lib/courses/store";
import type { CourseAttachment, CourseItemKind, ResultsWhen } from "@/types/platform/courses";

interface Draft {
  name: string;
  topic: string;
  on_date: string | null;
  note: string;
  url: string;
  from: string;
  to: string;
  source: "file" | "web";
  pdf: { hash: string; name: string; size: number } | null;
  attachments: CourseAttachment[];
  results: ResultsWhen;
  questions: QuestionInput[];
}

const TITLES: Record<CourseItemKind, string> = {
  pdf: "Add a PDF",
  video: "Add a video",
  link: "Add an article",
  page: "Write a page",
  assignment: "New assignment",
};
const isKind = (k: string): k is CourseItemKind => k in KIND_LABEL;

export function ItemEditorPage() {
  const course = useParam("course");
  const id = useParam("item");
  const asked = useParam("kind");
  const content = useCourseQuery("content", { course });
  const existing = useCourseQuery("item", { item: id, edit: true });
  const loading = content.loading || (!!id && existing.loading);
  const kind: CourseItemKind = existing.data?.item.kind ?? (isKind(asked) ? asked : "page");
  const items = content.data?.items ?? [];
  const lastTopic = [...items].sort((a, b) => b.created_at - a.created_at || b.position - a.position)[0]?.topic ?? "";
  const start = useMemo<Draft | null>(() => {
    if (loading) return null;
    const i = existing.data?.item;
    return {
      name: i?.name ?? "",
      topic: i?.topic ?? lastTopic,
      on_date: i?.on_date ?? null,
      note: i?.note ?? "",
      url: i?.url ?? "",
      from: i?.from_sec ? playerTime(i.from_sec) : "",
      to: i?.to_sec ? playerTime(i.to_sec) : "",
      source: i?.url && !i.file_hash ? "web" : "file",
      pdf: i?.file_hash ? { hash: i.file_hash, name: i.file_name ?? "file.pdf", size: i.file_size ?? 0 } : null,
      attachments: i?.attachments ?? [],
      results: i?.results ?? "later",
      questions:
        existing.data?.questions.map(({ id, type, stem, marks, negative_marks, body, answer }) => ({
          id,
          type,
          stem,
          marks,
          negative_marks,
          body,
          answer,
        })) ?? [],
    };
    // the first full answer only: later ones (a save elsewhere) must not wipe what is being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, existing.data?.item.id]);
  const gone = !!id && !loading && !existing.data;
  return (
    <CoursePage
      course={content.data?.course}
      loading={loading}
      error={content.error ?? (gone ? "That was removed from the course." : null)}
      back={{ href: to.content(course), label: "Content" }}
      title={existing.data ? existing.data.item.name : TITLES[kind]}
      sub={
        existing.data ? (
          <Pill tone={existing.data.item.shared_at ? "green" : "hi"}>
            {existing.data.item.shared_at ? "Shared" : "Draft: only you can see it"}
          </Pill>
        ) : (
          "It starts as a draft that only you can see."
        )
      }
      actions={
        existing.data?.item.shared_at && (
          <Button variant="ghost" icon={<IconEye />} href={to.item(course, existing.data.item)}>
            See it as a student
          </Button>
        )
      }
    >
      {start && (
        <Editor
          key={id || kind}
          course={course}
          id={id || null}
          kind={kind}
          start={start}
          shared={!!existing.data?.item.shared_at}
          handedIn={items.find((i) => i.id === id)?.handedIn ?? 0}
          topics={groupByTopic(items)
            .map((g) => g.topic)
            .filter(Boolean)}
        />
      )}
    </CoursePage>
  );
}

function Editor({
  course,
  id,
  kind,
  start,
  shared,
  handedIn,
  topics,
}: {
  course: string;
  id: string | null;
  kind: CourseItemKind;
  start: Draft;
  shared: boolean;
  handedIn: number;
  topics: string[];
}) {
  const { api } = useCourses();
  const addImage = useImageAdder();
  const router = useRouter();
  const toast = useToast();
  const save = useCourseAction("saveItem");
  const share = useCourseAction("shareItems");
  const [d, setD] = useState(start);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const [errors, setErrors] = useState<Partial<Record<"name" | "url" | "from" | "to" | "file" | "body", string>>>({});
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState<{ at: number | null } | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = !saved && JSON.stringify(d) !== JSON.stringify(start);

  // closing the tab with something unsaved asks first
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [dirty]);

  /** Checks a PDF and keeps it; its name fills an empty title. */
  const takePdf = async (file: File): Promise<{ hash: string; name: string; size: number } | null> => {
    setReading(true);
    try {
      if (file.size > MAX_PDF_BYTES) {
        setErrors({ file: fileProblem("application/pdf", new Uint8Array(MAX_PDF_BYTES + 1))! });
        return null;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const problem = fileProblem("application/pdf", bytes) ?? (await tryPdf(bytes));
      if (problem) {
        setErrors({ file: problem });
        return null;
      }
      const f: StoredFile = { hash: await hashImage(bytes), mime: "application/pdf", bytes };
      await api.call("putFile", f);
      setErrors({});
      return { hash: f.hash, name: file.name.slice(0, 250), size: bytes.byteLength };
    } catch {
      setErrors({ file: "This file couldn't be read. Try again." });
      return null;
    } finally {
      setReading(false);
    }
  };

  const check = (): ItemInput | null => {
    const e: typeof errors = {};
    if (!d.name.trim()) e.name = "Give it a title.";
    const url = d.url.trim() ? webUrl(d.url) : null;
    const from = readTime(d.from);
    const till = readTime(d.to);
    if (kind === "video") {
      if (!url || !youtubeId(url)) e.url = "This isn't a YouTube address. Open the video on YouTube and copy its link.";
      if (from === undefined) e.from = "Write it like 2:10.";
      if (till === undefined) e.to = "Write it like 4:30.";
      if (from != null && till != null && till <= from) e.to = "The end comes after the start.";
    }
    if (kind === "link" && !url) e.url = "This isn't a web address. It starts with https://";
    if (kind === "pdf" && d.source === "file" && !d.pdf) e.file = "Choose a PDF.";
    if (kind === "pdf" && d.source === "web" && !url) e.url = "This isn't a web address. It starts with https://";
    if (kind === "page" && !d.note.trim()) e.body = "Write something first.";
    setErrors(e);
    if (Object.keys(e).length) return null;
    const file = kind === "pdf" && d.source === "file" ? d.pdf : null;
    return {
      name: d.name,
      kind,
      topic: d.topic,
      on_date: d.on_date,
      note: d.note.trim() || null,
      url: kind === "video" || kind === "link" || (kind === "pdf" && d.source === "web") ? url : null,
      from_sec: kind === "video" ? (from ?? null) || null : null,
      to_sec: kind === "video" ? (till ?? null) : null,
      file_hash: file?.hash ?? null,
      file_name: file?.name ?? null,
      file_size: file?.size ?? null,
      attachments: kind === "assignment" ? d.attachments : [],
      results: d.results,
    };
  };
  const submit = async (thenShare: boolean) => {
    const item = check();
    if (!item) return;
    const r = await save.run({
      course,
      id: id ?? undefined,
      item,
      questions: kind === "assignment" ? d.questions : [],
    });
    if (!r) return;
    setSaved(true);
    if (thenShare) await share.run({ ids: [r.id], shared: true });
    toast(
      id
        ? shared
          ? "Saved. Students get the change the next time you share the course."
          : "Saved."
        : thenShare
          ? "Added and marked as shared. Students get it the next time you share the course."
          : "Added as a draft.",
    );
    router.push(to.content(course));
  };

  const marks = +d.questions.reduce((n, q) => n + q.marks, 0).toFixed(2);
  const putQuestion = (q: QuestionInput) => {
    setD((x) => ({
      ...x,
      questions: editing?.at == null ? [...x.questions, q] : x.questions.map((y, i) => (i === editing.at ? q : y)),
    }));
    setEditing(null);
  };

  return (
    <form
      className="grid max-w-[860px] gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
    >
      <Card>
        <div className="grid gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-7">
              <KindIcon kind={kind} />
            </span>
            <TextField
              autoFocus={!id}
              className="flex-1"
              label="Title"
              maxLength={COURSE_LIMITS.title}
              value={d.name}
              onChange={(e) => set({ name: e.target.value })}
              error={errors.name}
            />
          </div>

          {kind === "pdf" && (
            <>
              <Segmented
                label="Where the PDF comes from"
                value={d.source}
                onChange={(source) => set({ source })}
                segments={[
                  { value: "file", label: "From this computer" },
                  { value: "web", label: "By its web address" },
                ]}
              />
              {d.source === "file" ? (
                <div className="grid gap-2">
                  {d.pdf && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone="red">PDF</Pill>
                      <Text as="span" className="font-semibold">
                        {d.pdf.name}
                      </Text>
                      <Text as="span" variant="hint">
                        {sizeText(d.pdf.size)}
                      </Text>
                    </div>
                  )}
                  <FileInput
                    accept=".pdf,application/pdf"
                    files={[]}
                    title={reading ? "Reading…" : d.pdf ? "Drop another PDF to replace it" : "Drop a PDF here"}
                    description={`Up to ${MAX_PDF_BYTES / 1024 / 1024} MB. Bigger ones make everybody wait and fill the free space, so save a smaller copy or use a web address.`}
                    error={errors.file}
                    onChange={async ([f]) => {
                      const pdf = f && (await takePdf(f));
                      if (pdf) setD((x) => ({ ...x, pdf, name: x.name || pdf.name.replace(/\.pdf$/i, "") }));
                    }}
                  />
                </div>
              ) : (
                <TextField
                  label="Address of the PDF"
                  placeholder="https://…"
                  inputMode="url"
                  value={d.url}
                  onChange={(e) => set({ url: e.target.value })}
                  error={errors.url}
                  hint="It opens inside Orbit when the site allows it, and in a new tab when it doesn't."
                />
              )}
            </>
          )}

          {kind === "video" && (
            <>
              <TextField
                label="YouTube link"
                placeholder="https://www.youtube.com/watch?v=…"
                inputMode="url"
                value={d.url}
                onChange={(e) => set({ url: e.target.value })}
                error={errors.url}
              />
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Start at (optional)"
                  placeholder="2:10"
                  value={d.from}
                  onChange={(e) => set({ from: e.target.value })}
                  error={errors.from}
                />
                <TextField
                  label="Stop at (optional)"
                  placeholder="8:45"
                  value={d.to}
                  onChange={(e) => set({ to: e.target.value })}
                  error={errors.to}
                />
              </div>
            </>
          )}
          {kind === "link" && (
            <TextField
              label="Web address"
              placeholder="https://…"
              inputMode="url"
              value={d.url}
              onChange={(e) => set({ url: e.target.value })}
              error={errors.url}
            />
          )}

          <div className="grid items-start gap-3 min-[620px]:grid-cols-2">
            <div className="grid gap-2">
              <TextField
                label="Week or topic"
                placeholder="Week 1: Getting started"
                maxLength={COURSE_LIMITS.topic}
                value={d.topic}
                onChange={(e) => set({ topic: e.target.value })}
              />
              {topics.length > 0 && (
                <span className="flex flex-wrap gap-1.5">
                  {topics.slice(-6).map((t) => (
                    <Button
                      key={t}
                      size="sm"
                      variant={t === d.topic ? "primary" : "soft"}
                      onClick={() => set({ topic: t })}
                    >
                      {t}
                    </Button>
                  ))}
                </span>
              )}
            </div>
            <DatePicker
              label={kind === "assignment" ? "Due on (optional)" : "For the class on (optional)"}
              clearable
              value={d.on_date}
              onChange={(on_date) => set({ on_date })}
            />
          </div>

          <RichEditor
            label={
              kind === "page"
                ? "The page"
                : kind === "assignment"
                  ? "What to do (optional)"
                  : "A note for your students (optional)"
            }
            hint={kind === "page" || kind === "assignment" ? undefined : "Why it's worth reading, or what to look for."}
            rows={kind === "page" ? 12 : 3}
            onAddImage={addImage}
            value={d.note}
            onChange={(note) => set({ note })}
          />
          {errors.body && <Text variant="error">{errors.body}</Text>}
        </div>
      </Card>

      {kind === "assignment" && (
        <>
          <Attachments d={d} set={set} takePdf={takePdf} reading={reading} error={errors.file} />
          <Card
            title="Questions"
            subtitle={
              d.questions.length
                ? `${plural(d.questions.length, "question", "questions")}, ${plural(marks, "mark", "marks")} in all`
                : "Leave it empty if there is only something to read or do."
            }
          >
            {handedIn > 0 && (
              <div className="mb-4">
                <Callout
                  tone="warn"
                  title={`${plural(handedIn, "student has", "students have")} already handed this in`}
                >
                  Changing a question changes what their answers are marked against. Removing one drops their answers to
                  it.
                </Callout>
              </div>
            )}
            <ol className="m-0 grid list-none gap-0 p-0">
              {d.questions.map((q, i) => (
                <li
                  key={q.id ?? `n${i}`}
                  className="flex items-start gap-3 border-t border-line-2 py-3 first:border-t-0"
                >
                  <span className="mt-0.5 w-6 flex-none text-right font-display font-bold text-gray">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-3">
                      <Rich text={q.stem} />
                    </div>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      <Pill tone="blue">{TYPE_LABEL[q.type]}</Pill>
                      <Pill>{plural(q.marks, "mark", "marks")}</Pill>
                      {q.type === "code" && <Pill tone="amber">You mark this one</Pill>}
                    </span>
                  </div>
                  <span className="flex flex-none flex-wrap justify-end">
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Edit question ${i + 1}`}
                      onClick={() => setEditing({ at: i })}
                    >
                      <IconPencil />
                    </IconButton>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Copy question ${i + 1}`}
                      onClick={() =>
                        set({
                          questions: [
                            ...d.questions.slice(0, i + 1),
                            { ...q, id: undefined },
                            ...d.questions.slice(i + 1),
                          ],
                        })
                      }
                    >
                      <IconCopy />
                    </IconButton>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Move question ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() => set({ questions: moveIn(d.questions, i, -1) })}
                    >
                      <IconArrowUp />
                    </IconButton>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Move question ${i + 1} down`}
                      disabled={i === d.questions.length - 1}
                      onClick={() => set({ questions: moveIn(d.questions, i, 1) })}
                    >
                      <IconArrowDown />
                    </IconButton>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label={`Remove question ${i + 1}`}
                      onClick={() => {
                        const before = d.questions;
                        set({ questions: before.filter((_, k) => k !== i) });
                        toast(`Removed question ${i + 1}.`, "neutral", {
                          label: "Undo",
                          onClick: () => set({ questions: before }),
                        });
                      }}
                    >
                      <IconTrash />
                    </IconButton>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" icon={<IconPlus />} onClick={() => setEditing({ at: null })}>
                Add a question
              </Button>
              <QuestionFileButton onQuestions={(qs) => setD((x) => ({ ...x, questions: [...x.questions, ...qs] }))} />
            </div>
          </Card>
          {d.questions.length > 0 && (
            <Card title="When do students see the right answers?">
              <RadioGroup
                value={d.results}
                onChange={(results) => set({ results })}
                options={[
                  {
                    value: "later",
                    label: "When I return their marked work",
                    description: "The answers stay with you. Students get them together with their marks.",
                  },
                  {
                    value: "now",
                    label: "Right after they finish",
                    description:
                      "Good for practice. The answers travel inside the course, so **somebody who digs through the file can read them early**.",
                  },
                ]}
              />
            </Card>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" variant="primary" loading={save.pending} disabled={reading}>
          {id ? "Save" : "Add as a draft"}
        </Button>
        {!shared && (
          <Button variant="soft" disabled={save.pending || reading} onClick={() => void submit(true)}>
            {id ? "Save and share" : "Add and share"}
          </Button>
        )}
        <Button variant="ghost" href={to.content(course)}>
          Cancel
        </Button>
        {dirty && <Text variant="hint">Not saved yet</Text>}
      </div>
      {editing && (
        <QuestionForm
          question={editing.at == null ? null : d.questions[editing.at]}
          onSave={putQuestion}
          onClose={() => setEditing(null)}
        />
      )}
    </form>
  );
}

/** Opens the PDF once, so a broken one is refused now and not in front of the class. */
async function tryPdf(bytes: Uint8Array): Promise<string | null> {
  const { loadPdfJs, openPdf, pdfProblem } = await import("@/lib/pdf");
  const pdfjs = await loadPdfJs();
  const task = openPdf(pdfjs, bytes);
  try {
    await task.promise;
    return null;
  } catch (e) {
    return e instanceof Error && e.name === "PasswordException"
      ? "This PDF is locked with a password, so your students couldn't open it. Save a copy without the password."
      : pdfProblem(e);
  } finally {
    void task.destroy();
  }
}

function Attachments({
  d,
  set,
  takePdf,
  reading,
  error,
}: {
  d: Draft;
  set: (p: Partial<Draft>) => void;
  takePdf: (f: File) => Promise<{ hash: string; name: string; size: number } | null>;
  reading: boolean;
  error?: string;
}) {
  const [link, setLink] = useState("");
  const [bad, setBad] = useState(false);
  const full = d.attachments.length >= COURSE_LIMITS.attachments;
  return (
    <Card title="Things to read with it" subtitle="Optional: PDFs and web pages the questions are about.">
      <div className="grid gap-3">
        {d.attachments.map((a, i) => (
          <div key={i} className="flex items-center gap-2.5">
            <KindIcon kind={a.kind === "pdf" ? "pdf" : "link"} />
            <Text as="span" className="min-w-0 flex-1 truncate font-semibold">
              {a.name}
            </Text>
            {a.size !== null && <Text variant="hint">{sizeText(a.size)}</Text>}
            <IconButton
              size="sm"
              variant="ghost"
              label={`Remove ${a.name}`}
              onClick={() => set({ attachments: d.attachments.filter((_, k) => k !== i) })}
            >
              <IconTrash />
            </IconButton>
          </div>
        ))}
        {!full && (
          <div className="grid items-start gap-3 min-[620px]:grid-cols-2">
            <FileInput
              accept=".pdf,application/pdf"
              files={[]}
              title={reading ? "Reading…" : "Drop a PDF here"}
              description={`Up to ${MAX_PDF_BYTES / 1024 / 1024} MB`}
              error={error}
              onChange={async ([f]) => {
                const p = f && (await takePdf(f));
                if (p)
                  set({
                    attachments: [
                      ...d.attachments,
                      { kind: "pdf", name: p.name, hash: p.hash, size: p.size, url: null },
                    ],
                  });
              }}
            />
            <div className="grid gap-2">
              <TextField
                label="Or a web page"
                placeholder="https://…"
                inputMode="url"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setBad(false);
                }}
                error={bad ? "This isn't a web address." : undefined}
              />
              <div>
                <Button
                  size="sm"
                  variant="soft"
                  disabled={!link.trim()}
                  onClick={() => {
                    const url = webUrl(link);
                    if (!url) return setBad(true);
                    set({
                      attachments: [
                        ...d.attachments,
                        {
                          kind: "link",
                          name: url
                            .replace(/^https?:\/\/(www\.)?/, "")
                            .replace(/\/$/, "")
                            .slice(0, 200),
                          hash: null,
                          size: null,
                          url,
                        },
                      ],
                    });
                    setLink("");
                  }}
                >
                  Add the page
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Questions from a question file (the format Practice uses, which an AI chat can write too). */
function QuestionFileButton({ onQuestions }: { onQuestions: (qs: QuestionInput[]) => void }) {
  const { api } = useCourses();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const read = async (file: File) => {
    setErrors([]);
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      return setErrors(["This isn't a question file: it should be the .json that Orbit or an AI chat made."]);
    }
    const r = parseQuestionFile(json);
    if (!r.file) return setErrors(r.errors);
    for (const im of r.file.images) {
      const bytes = fileImageBytes(im);
      if (!fileProblem(im.mime, bytes)) await api.call("putFile", { hash: im.hash, mime: im.mime, bytes });
    }
    onQuestions(r.file.questions.map(ofFile));
    toast(`Added ${plural(r.file.questions.length, "question", "questions")}. Save the assignment to keep them.`);
    setOpen(false);
  };
  if (!open)
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        Add from a question file
      </Button>
    );
  return (
    <div className="grid w-full gap-2 rounded-md border border-line p-3">
      <Heading level={3}>Add from a question file</Heading>
      <FileInput
        accept=".json"
        files={[]}
        description="The same file Practice takes: Manage pack, then Upload, has the prompt that makes one."
        onChange={([f]) => f && void read(f)}
      />
      {errors.length > 0 && (
        <Callout tone="warn" title="Nothing was added">
          {errors.slice(0, 4).join(" ")}
        </Callout>
      )}
      <div>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
    </div>
  );
}
