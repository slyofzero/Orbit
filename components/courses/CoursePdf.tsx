"use client";
// A PDF of a course in Orbit's reader: finds the file (this browser, the online course, or its web address), turns the
// student's private notes and the class's comments into marks on the pages, and saves what they add.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, EmptyState, Loading, useToast } from "@/components/ui";
import { IconExternal } from "@/components/icons";
import { PdfReader, type NewMark, type ReaderMark } from "@/components/pdf";
import { useName } from "@/components/courses/bits";
import { useCourseAction, useCourses } from "@/components/courses/CoursesProvider";
import { ThreadDialog } from "@/components/courses/Posts";
import { asOnline, openFile } from "@/lib/courses/sync";
import { MAX_PDF_BYTES, hostOf, isPdf } from "@/lib/courses/rules";
import type { ItemPage } from "@/lib/courses/logic";

type Loaded =
  | { state: "loading"; part: number | null }
  | { state: "ready"; bytes: Uint8Array }
  | { state: "elsewhere"; url: string } // the site doesn't let another site read it
  | { state: "problem"; message: string };

/** Reads a PDF from its own address. Most sites refuse that (CORS); then it opens in a new tab instead. */
async function fromWeb(url: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_PDF_BYTES * 4) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    return isPdf(bytes) ? bytes : null;
  } catch {
    return null;
  }
}

export function CoursePdf({
  page,
  file,
  readOnly,
  goTo = null,
}: {
  page: ItemPage;
  file: { hash: string | null; url: string | null; name: string };
  readOnly: boolean;
  /** a post's id: go to the place it is about (a new `key` goes again) */
  goTo?: { id: string; key: number } | null;
}) {
  const { api } = useCourses();
  const toast = useToast();
  const { course, item } = page;
  const [got, setGot] = useState<Loaded>({ state: "loading", part: null });
  const [again, setAgain] = useState(0);
  const save = useCourseAction("saveNote");
  const remove = useCourseAction("removeNote");
  const restore = useCourseAction("restoreNote");
  const keep = useCourseAction("keepPlace");
  const post = useCourseAction("post");
  const { ask, dialog } = useName();
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setGot({ state: "loading", part: null });
    (async () => {
      if (file.hash) {
        const f = await openFile(api, course.id, file.hash, (part) => live && setGot({ state: "loading", part }));
        if (live) setGot({ state: "ready", bytes: f.bytes });
      } else if (file.url) {
        const bytes = await fromWeb(file.url);
        if (live) setGot(bytes ? { state: "ready", bytes } : { state: "elsewhere", url: file.url });
      } else if (live) setGot({ state: "problem", message: "This reading has no file." });
    })().catch((e) => live && setGot({ state: "problem", message: asOnline(e).message }));
    return () => {
      live = false;
    };
  }, [api, course.id, file.hash, file.url, again]);

  // several PDFs in one assignment: each shows only its own marks
  const main = file.hash === item.file_hash;
  const here = useCallback((f: string | undefined) => (f ? f === file.hash : main), [file.hash, main]);
  const marks = useMemo<ReaderMark[]>(
    () => [
      ...page.notes
        .filter((n) => n.anchor.page && here(n.anchor.file))
        .map(
          (n): ReaderMark => ({
            id: n.id,
            kind: "note",
            label: n.label,
            page: n.anchor.page!,
            rects: n.anchor.rects ?? [],
            quote: n.anchor.quote ?? null,
            body: n.body,
            own: true,
          }),
        ),
      ...page.posts
        .filter((p) => !p.parent_id && p.anchor?.page && here(p.anchor.file))
        .map(
          (p): ReaderMark => ({
            id: p.id,
            kind: "class",
            label: null,
            page: p.anchor!.page!,
            rects: p.anchor!.rects ?? [],
            quote: p.anchor!.quote ?? null,
            body: p.body,
            author: p.author,
            teacher: p.teacher,
            replies: page.posts.filter((r) => r.parent_id === p.id).length,
            own: false,
          }),
        ),
    ],
    [page.notes, page.posts, here],
  );

  const add = async (m: NewMark): Promise<boolean> => {
    const anchor = {
      ...(file.hash && !main ? { file: file.hash } : {}),
      page: m.page,
      rects: m.rects,
      ...(m.quote ? { quote: m.quote } : {}),
    };
    if (m.kind === "note") return !!(await save.run({ item: item.id, label: m.label, anchor, body: m.body }));
    return new Promise((done) =>
      ask(async (name) => {
        const r = await post.run({ course: course.id, item: item.id, body: m.body, anchor, name });
        if (r) toast(course.online_at ? "Your class can read that comment now." : "Comment saved in this browser.");
        done(!!r);
      }),
    );
  };

  // the page is remembered a moment after it settles, not at every scroll
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryWait = useRef<{ t: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  useEffect(
    () => () => {
      if (wait.current) clearTimeout(wait.current);
      if (summaryWait.current) {
        clearTimeout(summaryWait.current.t);
        summaryWait.current.run(); // leaving mid-sentence keeps the sentence
      }
    },
    [],
  );
  const [summary, setSummary] = useState(page.state?.summary ?? "");

  if (got.state === "loading")
    return (
      <Loading
        label={got.part === null ? "Opening the PDF…" : `Downloading the PDF: ${Math.round(got.part * 100)}%`}
        className="min-h-[50vh]"
      />
    );
  if (got.state === "elsewhere")
    return (
      <EmptyState
        icon={<IconExternal />}
        title="This one opens on its own site"
        action={
          <Button variant="primary" iconAfter={<IconExternal />} href={got.url}>
            Open the PDF
          </Button>
        }
      >
        {`${hostOf(got.url)} doesn't let other pages show its files, so highlights aren't possible here. You can still discuss it below.`}
      </EmptyState>
    );
  if (got.state === "problem")
    return (
      <Callout tone="warn" title="The PDF couldn't be opened">
        <div className="grid justify-items-start gap-3">
          <span>{got.message}</span>
          <Button size="sm" variant="soft" onClick={() => setAgain(again + 1)}>
            Try again
          </Button>
        </div>
      </Callout>
    );
  return (
    <>
      <PdfReader
        bytes={got.bytes}
        title={file.name}
        marks={marks}
        readOnly={readOnly}
        canClass={!item.gone_at}
        onAdd={add}
        onChange={(id, next) => {
          const n = page.notes.find((x) => x.id === id);
          if (n) void save.run({ item: item.id, id, label: next.label, anchor: n.anchor, body: next.body });
        }}
        onRemove={async (id) => {
          const n = await remove.run({ id });
          if (n) toast("Note removed.", "neutral", { label: "Undo", onClick: () => void restore.run(n) });
        }}
        onOpenClass={setOpen}
        summary={summary}
        onSummary={
          readOnly || !main
            ? undefined
            : (text) => {
                setSummary(text);
                if (summaryWait.current) clearTimeout(summaryWait.current.t);
                const run = () => {
                  summaryWait.current = null;
                  void keep.run({ item: item.id, summary: text });
                };
                summaryWait.current = { t: setTimeout(run, 600), run };
              }
        }
        startPage={goTo || !main ? null : page.state?.page}
        goTo={goTo}
        onPage={(p) => {
          if (readOnly || !main) return;
          if (wait.current) clearTimeout(wait.current);
          wait.current = setTimeout(() => void keep.run({ item: item.id, page: p }), 1200);
        }}
      />
      <ThreadDialog id={open} onClose={() => setOpen(null)} readOnly={readOnly} />
      {dialog}
    </>
  );
}
