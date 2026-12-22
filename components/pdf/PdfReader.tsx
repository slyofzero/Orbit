"use client";
// Orbit's PDF reader, for any part of the app (Courses now, Papers later): pages with selectable words, zoom, find,
// full screen, highlights with four labels, boxes around figures, comments, and a notes panel. It draws and reports;
// the notes themselves belong to whoever uses it (`marks` in, `onAdd` / `onChange` / `onRemove` out).
// pdf.js is fetched the first time a PDF opens (lib/pdf.ts). Only pages near the view are drawn (PdfPage.tsx).

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button, Callout, IconButton, Loading, Text, TextField, useToast } from "@/components/ui";
import {
  IconChevronLeft,
  IconChevronRight,
  IconCrop,
  IconFitWidth,
  IconFullscreen,
  IconFullscreenExit,
  IconLines,
  IconMinus,
  IconPlus,
  IconSearch,
  IconX,
} from "@/components/icons";
import { cx } from "@/components/utils";
import {
  byPlace,
  findInPage,
  inRect,
  loadPdfJs,
  mergeRects,
  notesAsText,
  openPdf,
  pdfProblem,
  stepZoom,
  tidyQuote,
  type PageRect,
} from "@/lib/pdf";
import { NotesPanel } from "@/components/pdf/NotesPanel";
import { PdfPage, type PageSize } from "@/components/pdf/PdfPage";
import { MARK_LABELS, labelOf, type MarkLabel, type NewMark, type ReaderMark } from "@/components/pdf/types";

/** Pages this far (px) above and below the view are drawn ahead. */
const AHEAD = 900;
/** The space around the pages. */
const PAD = 16;
/** Smaller than this (a part of the page) is a stray click, not a box. */
const MIN_BOX = 0.012;

interface Selected {
  x: number; // within the scrolled content
  y: number;
  page: number;
  rects: PageRect[];
  quote: string;
}

export interface PdfReaderProps {
  bytes: Uint8Array;
  title: string;
  marks: ReaderMark[];
  /** Saves a new mark; false (or a throw) keeps the form open. */
  onAdd?: (m: NewMark) => Promise<boolean>;
  onChange?: (id: string, next: { label: MarkLabel; body: string }) => void;
  onRemove?: (id: string) => void;
  /** Opens a class comment's conversation. */
  onOpenClass?: (id: string) => void;
  /** Comments can go to the class too. */
  canClass?: boolean;
  summary?: string;
  onSummary?: (text: string) => void;
  /** Looking only: nothing can be marked or written. */
  readOnly?: boolean;
  startPage?: number | null;
  onPage?: (page: number) => void;
  /** Jump to a mark; a new `key` jumps again. */
  goTo?: { id: string; key: number } | null;
  className?: string;
}

export function PdfReader(props: PdfReaderProps) {
  const { bytes } = props;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [first, setFirst] = useState<PageSize | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ wrong: boolean; give: (password: string) => void } | null>(null);
  const [password, setPassword] = useState("");

  useEffect(() => {
    let live = true;
    let close: (() => void) | null = null;
    setDoc(null);
    setProblem(null);
    setAsk(null);
    void (async () => {
      const pdfjs = await loadPdfJs();
      if (!live) return;
      const task = openPdf(pdfjs, bytes);
      close = () => void task.destroy();
      task.onPassword = (give: (p: string) => void, reason: number) =>
        live && setAsk({ wrong: reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD, give });
      const d = await task.promise;
      const v = (await d.getPage(1)).getViewport({ scale: 1 });
      if (!live) return;
      setAsk(null);
      setFirst({ width: v.width, height: v.height });
      setDoc(d);
    })().catch((e) => live && setProblem(pdfProblem(e)));
    return () => {
      live = false;
      close?.();
    };
  }, [bytes]);

  if (problem)
    return (
      <Callout tone="warn" title="This PDF can't be shown">
        {problem}
      </Callout>
    );
  if (ask)
    return (
      <form
        className="grid max-w-md gap-3 rounded-lg border border-line bg-sheet p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setAsk(null);
          ask.give(password);
        }}
      >
        <Text>This PDF is locked. Type its password to open it. It isn't saved anywhere.</Text>
        <TextField
          autoFocus
          type="password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={ask.wrong ? "That isn't the password." : undefined}
        />
        <div>
          <Button type="submit" variant="primary" disabled={!password}>
            Open
          </Button>
        </div>
      </form>
    );
  if (!doc || !first) return <Loading size="panel" label="Opening the PDF…" />;
  return <Reader {...props} doc={doc} first={first} />;
}

function Reader({
  doc,
  first,
  title,
  marks: marksIn,
  onAdd,
  onChange,
  onRemove,
  onOpenClass,
  canClass = false,
  summary,
  onSummary,
  readOnly = false,
  startPage,
  onPage,
  goTo,
  className,
}: PdfReaderProps & { doc: PDFDocumentProxy; first: PageSize }) {
  const toast = useToast();
  const shell = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pages = doc.numPages;
  const canMark = !readOnly && !!onAdd;

  const marks = useMemo(() => [...marksIn].sort(byPlace), [marksIn]);

  // ------------------------------------------------------------------------------------------------ size and zoom
  const [sizes, setSizes] = useState<Record<number, PageSize>>({});
  const onSize = useCallback((p: number, s: PageSize) => setSizes((m) => ({ ...m, [p]: s })), []);
  const [fit, setFit] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = scroller.current!;
    const look = new ResizeObserver(() => setWidth(el.clientWidth));
    look.observe(el);
    return () => look.disconnect();
  }, []);
  const fitted = Math.min(2.2, Math.max(0.2, (width - PAD * 2) / first.width));
  const scale = Math.round((fit ? fitted : zoom) * 1000) / 1000;

  // zooming keeps the same words under the eye
  const keep = useRef<{ page: number; part: number } | null>(null);
  const page$ = (n: number) => content.current?.querySelector<HTMLElement>(`[data-page="${n}"]`) ?? null;
  const here = () => {
    const top = scroller.current!.scrollTop + 40;
    for (let n = 1; n <= pages; n++) {
      const el = page$(n);
      if (el && el.offsetTop + el.offsetHeight > top) return { page: n, part: (top - el.offsetTop) / el.offsetHeight };
    }
    return { page: pages, part: 0 };
  };
  const zoomTo = (z: number | "fit") => {
    keep.current = here();
    if (z === "fit") setFit(true);
    else {
      setFit(false);
      setZoom(z);
    }
  };
  useEffect(() => {
    const k = keep.current;
    keep.current = null;
    const el = k && page$(k.page);
    if (k && el) scroller.current!.scrollTop = el.offsetTop + k.part * el.offsetHeight - 40;
  }, [scale]);

  // ---------------------------------------------------------------------------------------- which pages, and where
  const [near, setNear] = useState<ReadonlySet<number>>(new Set([1]));
  useEffect(() => {
    const look = new IntersectionObserver(
      (entries) =>
        setNear((was) => {
          const now = new Set(was);
          for (const e of entries) {
            const n = Number((e.target as HTMLElement).dataset.page);
            if (e.isIntersecting) now.add(n);
            else now.delete(n);
          }
          return now;
        }),
      { root: scroller.current, rootMargin: `${AHEAD}px 0px` },
    );
    for (const el of content.current!.querySelectorAll("[data-page]")) look.observe(el);
    return () => look.disconnect();
  }, [pages]);

  const [page, setPage] = useState(1);
  const [pageText, setPageText] = useState("1");
  const tellPage = useRef(onPage);
  tellPage.current = onPage;
  const onScroll = () => {
    const now = here();
    const n = now.part > 0.6 && now.page < pages ? now.page + 1 : now.page;
    if (n === page) return;
    setPage(n);
    setPageText(String(n));
  };
  useEffect(() => {
    const t = setTimeout(() => tellPage.current?.(page), 800);
    return () => clearTimeout(t);
  }, [page]);
  const scrollToPage = useCallback(
    (n: number, part = 0, smooth = false) => {
      const el = page$(Math.min(pages, Math.max(1, n)));
      if (el)
        scroller.current!.scrollTo({
          top: el.offsetTop + part * el.offsetHeight - (part ? 90 : PAD / 2),
          behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto",
        });
    },
    [pages],
  );
  // where you left off, once the width is known
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !width) return;
    started.current = true;
    if (startPage && startPage > 1) requestAnimationFrame(() => scrollToPage(startPage));
  }, [width, startPage, scrollToPage]);

  // ------------------------------------------------------------------------------------------------------- scanned?
  const [empty, setEmpty] = useState<Record<number, boolean>>({});
  const onNoText = useCallback((p: number, e: boolean) => setEmpty((m) => (m[p] === e ? m : { ...m, [p]: e })), []);
  const [scanSeen, setScanSeen] = useState(false);
  const scanned = !scanSeen && !!empty[page];

  // --------------------------------------------------------------------------------------------------------- finding
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState(""); // the query once typing stopped
  const [hits, setHits] = useState<{ page: number; n: number }[]>([]);
  const [hit, setHit] = useState(0);
  const [searching, setSearching] = useState(false);
  const texts = useRef(new Map<number, string[]>());
  useEffect(() => {
    const t = setTimeout(() => setAsked(finding ? query : ""), 250);
    return () => clearTimeout(t);
  }, [query, finding]);
  useEffect(() => {
    let live = true;
    setHits([]);
    setHit(0);
    if (!asked.trim()) return setSearching(false);
    setSearching(true);
    void (async () => {
      const found: { page: number; n: number }[] = [];
      for (let p = 1; p <= pages && live; p++) {
        let items = texts.current.get(p);
        if (!items) {
          const c = await (await doc.getPage(p)).getTextContent();
          items = c.items.flatMap((i) => ("str" in i ? [i.str] : []));
          texts.current.set(p, items);
        }
        const n = findInPage(items, asked).length;
        for (let i = 0; i < n; i++) found.push({ page: p, n: i });
        if (n || p % 25 === 0) setHits([...found]); // show them while a long PDF is still being searched
      }
      if (live) {
        setHits(found);
        setSearching(false);
      }
    })().catch(() => live && setSearching(false));
    return () => {
      live = false;
    };
  }, [asked, doc, pages]);
  const at = hits[hit] ?? null;
  const atKey = at ? `${at.page}-${at.n}-${asked}` : "";
  useEffect(() => {
    if (at && !near.has(at.page)) scrollToPage(at.page);
    // only when the match changes, not when pages come and go
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atKey]);
  const lastHit = useRef("");
  const onHitAt = useCallback(
    (p: number, top: number) => {
      const key = `${atKey}`;
      if (lastHit.current === key) return;
      lastHit.current = key;
      scrollToPage(p, top);
    },
    [atKey, scrollToPage],
  );
  const step = (dir: 1 | -1) => hits.length && setHit((h) => (h + dir + hits.length) % hits.length);

  // ------------------------------------------------------------------------------------------------- picking words
  const [picked, setPicked] = useState<Selected | null>(null);
  const readSelection = useCallback(() => {
    if (!canMark) return;
    const s = window.getSelection();
    const area = content.current;
    if (!s || s.isCollapsed || !s.rangeCount || !area || !area.contains(s.anchorNode) || !area.contains(s.focusNode))
      return setPicked(null);
    const range = s.getRangeAt(0);
    const quote = tidyQuote(s.toString());
    if (!quote) return setPicked(null);
    const frames = [...area.querySelectorAll<HTMLElement>("[data-page]")]
      .filter((el) => range.intersectsNode(el))
      .map((el) => ({ n: Number(el.dataset.page), box: el.getBoundingClientRect() }));
    const rects: PageRect[] = [];
    for (const r of range.getClientRects()) {
      const f = frames.find(
        (x) =>
          r.left >= x.box.left - 2 &&
          r.right <= x.box.right + 2 &&
          r.top >= x.box.top - 2 &&
          r.bottom <= x.box.bottom + 2,
      );
      // a page's own box shows up when the selection runs over its end: not words
      if (!f || r.height > f.box.height * 0.5) continue;
      rects.push([
        f.n,
        (r.left - f.box.left) / f.box.width,
        (r.top - f.box.top) / f.box.height,
        r.width / f.box.width,
        r.height / f.box.height,
      ]);
    }
    const merged = mergeRects(rects).slice(0, 400);
    if (!merged.length) return setPicked(null);
    const last = merged[merged.length - 1];
    const el = page$(last[0])!;
    setPicked({
      page: merged[0][0],
      rects: merged,
      quote: quote.slice(0, 4000),
      x: el.offsetLeft + (last[1] + last[3] / 2) * el.offsetWidth,
      y: el.offsetTop + (last[2] + last[4]) * el.offsetHeight + 8,
    });
  }, [canMark]);
  useEffect(() => {
    if (!canMark) return;
    let t: ReturnType<typeof setTimeout>;
    // also covers a selection made with the keyboard or a phone's handles
    const onSel = () => {
      clearTimeout(t);
      t = setTimeout(readSelection, 180);
    };
    document.addEventListener("selectionchange", onSel);
    return () => {
      clearTimeout(t);
      document.removeEventListener("selectionchange", onSel);
    };
  }, [canMark, readSelection]);
  const drop = () => {
    window.getSelection()?.removeAllRanges();
    setPicked(null);
  };

  // ----------------------------------------------------------------------------------------------------- the notes
  const [panel, setPanel] = useState(false);
  const wide = width > 900;
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    // beside the pages when there is room and something to show
    if (opened || !width) return;
    setOpened(true);
    if (wide && (marks.length > 0 || !!onSummary)) setPanel(true);
  }, [width, wide, opened, marks.length, onSummary]);
  const [draft, setDraft] = useState<NewMark | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [found, setFound] = useState<{ id: string; key: number } | null>(null);
  const highlight = async (label: MarkLabel) => {
    if (!picked || !onAdd) return;
    const p = picked;
    drop();
    await onAdd({ kind: "note", label, page: p.page, rects: p.rects, quote: p.quote, body: "" });
  };
  const comment = () => {
    if (!picked) return;
    setDraft({ kind: "note", label: "key", page: picked.page, rects: picked.rects, quote: picked.quote, body: "" });
    setPanel(true);
    drop();
  };
  const saveDraft = async (d: NewMark) => {
    const ok = await onAdd!(d).catch(() => false);
    if (ok) setDraft(null);
    return ok;
  };
  const jump = useCallback(
    (m: ReaderMark) => {
      const r = m.rects[0];
      scrollToPage(m.page, r ? r[2] : 0);
      setFound({ id: m.id, key: Date.now() });
      setCurrent(m.id);
      if (scroller.current!.parentElement!.clientWidth < 760) setPanel(false); // the panel covers the page there
    },
    [scrollToPage],
  );
  const goKey = goTo?.key;
  useEffect(() => {
    const m = goTo && marks.find((x) => x.id === goTo.id);
    if (m && width) requestAnimationFrame(() => jump(m));
    // jumps once per key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goKey, !!width]);

  // ------------------------------------------------------------------------------------------- drawing a box
  const [boxing, setBoxing] = useState(false);
  const [box, setBox] = useState<PageRect | null>(null);
  const from = useRef<{ page: number; x: number; y: number } | null>(null);
  const spot = (e: PointerEvent, only?: number) => {
    const el = only
      ? page$(only)
      : (document.elementsFromPoint(e.clientX, e.clientY).find((x) => x instanceof HTMLElement && x.dataset.page) as
          | HTMLElement
          | undefined);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return {
      page: Number(el.dataset.page),
      x: clamp((e.clientX - b.left) / b.width),
      y: clamp((e.clientY - b.top) / b.height),
    };
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!boxing || e.button !== 0) return;
    const s = spot(e);
    if (!s) return;
    e.preventDefault();
    from.current = s;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const a = from.current;
    const b = a && spot(e, a.page);
    if (a && b) setBox([a.page, Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y)]);
  };
  const onUp = (e: PointerEvent) => {
    if (from.current) {
      from.current = null;
      const b = box;
      setBox(null);
      if (!b || b[3] < MIN_BOX || b[4] < MIN_BOX) return;
      setBoxing(false);
      setDraft({ kind: "note", label: "key", page: b[0], rects: mergeRects([b]), quote: null, body: "" });
      setPanel(true);
      return;
    }
    // a click on a mark opens its card
    if (boxing || !window.getSelection()?.isCollapsed) return;
    const s = spot(e);
    const m = s && [...marks].reverse().find((x) => x.rects.some((r) => inRect(r, s.page, s.x, s.y)));
    if (!m) return setCurrent(null);
    setCurrent(m.id);
    setPanel(true);
  };

  // ------------------------------------------------------------------------------------------- full screen, keys
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    keep.current = here();
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (full) setFull(false);
    else if (shell.current?.requestFullscreen)
      shell.current.requestFullscreen().catch(() => toast("This browser doesn't allow full screen here.", "neutral"));
    else setFull(true); // phones without it: fill the window instead
  };
  const findBox = useRef<HTMLInputElement>(null);
  const openFind = () => {
    setFinding(true);
    requestAnimationFrame(() => findBox.current?.select());
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      return openFind();
    }
    if (e.key !== "Escape") return;
    // one thing at a time, the newest first; the browser itself leaves full screen
    if (picked) drop();
    else if (boxing) setBoxing(false);
    else if (draft) setDraft(null);
    else if (finding) setFinding(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const tool = "max-[560px]:hidden";
  return (
    <div
      ref={shell}
      onKeyDown={onKey}
      className={cx(
        "@container flex min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-sheet-2 text-ink",
        full ? "fixed inset-0 z-50 h-dvh rounded-none border-0" : "h-[max(460px,calc(100dvh-190px))]",
        className,
      )}
    >
      <div
        role="toolbar"
        aria-label="PDF tools"
        className="flex flex-none flex-wrap items-center gap-1 border-b border-line bg-sheet px-2 py-1.5"
      >
        <IconButton
          size="sm"
          variant="ghost"
          label="Previous page"
          disabled={page <= 1}
          onClick={() => scrollToPage(page - 1)}
        >
          <IconChevronLeft />
        </IconButton>
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.round(Number(pageText));
            if (n >= 1 && n <= pages) scrollToPage(n);
            else setPageText(String(page));
          }}
        >
          <TextField
            aria-label={`Page, of ${pages}`}
            inputMode="numeric"
            className="w-14 [&_input]:px-1.5! [&_input]:py-1! [&_input]:text-center"
            value={pageText}
            onChange={(e) => setPageText(e.target.value)}
            onBlur={() => setPageText(String(page))}
          />
          <span className="text-[0.88rem] whitespace-nowrap text-gray">{`of ${pages}`}</span>
        </form>
        <IconButton
          size="sm"
          variant="ghost"
          label="Next page"
          disabled={page >= pages}
          onClick={() => scrollToPage(page + 1)}
        >
          <IconChevronRight />
        </IconButton>
        <span aria-hidden="true" className={cx("mx-1 h-5 w-px bg-line", tool)} />
        <IconButton size="sm" variant="ghost" label="Zoom out" onClick={() => zoomTo(stepZoom(scale, -1))}>
          <IconMinus />
        </IconButton>
        <span
          className={cx("min-w-11 text-center text-[0.85rem] tabular-nums", tool)}
        >{`${Math.round(scale * 100)}%`}</span>
        <IconButton size="sm" variant="ghost" label="Zoom in" onClick={() => zoomTo(stepZoom(scale, 1))}>
          <IconPlus />
        </IconButton>
        <IconButton
          size="sm"
          variant="ghost"
          label="Fit the page to the width"
          aria-pressed={fit}
          onClick={() => zoomTo("fit")}
        >
          <IconFitWidth />
        </IconButton>
        <span className="mx-auto" />
        <IconButton
          size="sm"
          variant="ghost"
          label="Find in this PDF"
          aria-pressed={finding}
          onClick={() => (finding ? setFinding(false) : openFind())}
        >
          <IconSearch />
        </IconButton>
        {canMark && (
          <Button
            size="sm"
            variant={boxing ? "primary" : "ghost"}
            aria-pressed={boxing}
            icon={<IconCrop />}
            onClick={() => {
              drop();
              setBoxing(!boxing);
            }}
          >
            Mark area
          </Button>
        )}
        <Button
          size="sm"
          variant={panel ? "soft" : "ghost"}
          aria-pressed={panel}
          icon={<IconLines />}
          onClick={() => setPanel(!panel)}
        >
          {marks.length ? `Notes (${marks.length})` : "Notes"}
        </Button>
        <IconButton size="sm" variant="ghost" label={full ? "Leave full screen" : "Full screen"} onClick={toggleFull}>
          {full ? <IconFullscreenExit /> : <IconFullscreen />}
        </IconButton>
      </div>
      {finding && (
        <form
          role="search"
          className="flex flex-none flex-wrap items-center gap-2 border-b border-line bg-sheet px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            step(1);
          }}
        >
          <TextField
            ref={findBox}
            aria-label="Find in this PDF"
            placeholder="Find a word or a phrase"
            className="min-w-28 flex-1"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span aria-live="polite" className="text-[0.85rem] text-gray">
            {!asked.trim()
              ? ""
              : hits.length
                ? `${hit + 1} of ${hits.length}${searching ? "+" : ""}, page ${at!.page}`
                : searching
                  ? "Looking…"
                  : "Nothing found"}
          </span>
          <IconButton size="sm" variant="ghost" label="Previous match" disabled={!hits.length} onClick={() => step(-1)}>
            <IconChevronLeft />
          </IconButton>
          <IconButton size="sm" variant="ghost" label="Next match" disabled={!hits.length} onClick={() => step(1)}>
            <IconChevronRight />
          </IconButton>
          <IconButton size="sm" variant="ghost" label="Close find" onClick={() => setFinding(false)}>
            <IconX />
          </IconButton>
        </form>
      )}
      {boxing && (
        <div className="flex-none border-b border-line bg-accent-soft px-3 py-2">
          <Text variant="small">Drag a box around a figure, a table or a formula. Esc stops.</Text>
        </div>
      )}
      {scanned && (
        <div className="flex flex-none items-center gap-2 border-b border-line bg-amber-soft px-3 py-2">
          <Text variant="small" className="flex-1">
            {`This page is a picture (a scan, perhaps), so its words can't be selected or found.${canMark ? " **Mark area** still works." : ""}`}
          </Text>
          <IconButton size="sm" variant="ghost" label="Got it" onClick={() => setScanSeen(true)}>
            <IconX />
          </IconButton>
        </div>
      )}
      <div className="relative flex min-h-0 flex-1">
        <div
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label={title}
          onScroll={onScroll}
          className="relative min-w-0 flex-1 overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
        >
          <div
            ref={content}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            className={cx(
              "relative grid w-max min-w-full gap-4",
              boxing && "pdf-drawing cursor-crosshair touch-none select-none",
            )}
            style={{ padding: PAD }}
          >
            {width > 0 &&
              Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <PdfPage
                  key={n}
                  doc={doc}
                  page={n}
                  size={sizes[n] ?? first}
                  scale={scale}
                  near={near.has(n)}
                  marks={marks}
                  found={found}
                  query={asked}
                  hit={at?.page === n ? at.n : null}
                  onSize={onSize}
                  onHitAt={onHitAt}
                  onNoText={onNoText}
                />
              ))}
            {box && page$(box[0]) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute z-10 border-2 border-accent bg-accent/15"
                style={{
                  left: page$(box[0])!.offsetLeft + box[1] * page$(box[0])!.offsetWidth,
                  top: page$(box[0])!.offsetTop + box[2] * page$(box[0])!.offsetHeight,
                  width: box[3] * page$(box[0])!.offsetWidth,
                  height: box[4] * page$(box[0])!.offsetHeight,
                }}
              />
            )}
            {picked && (
              <div
                role="toolbar"
                aria-label="Highlight the selected words"
                className="absolute z-20 flex w-max max-w-[min(340px,calc(100cqw-24px))] flex-wrap items-center gap-1 rounded-md border border-line bg-sheet p-1.5 shadow-lg"
                style={{
                  top: picked.y,
                  left: Math.max(8, Math.min(picked.x - 165, (scroller.current?.scrollLeft ?? 0) + width - 350)),
                }}
                // pressing a button must not lose the selection first
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onPointerUp={(e) => e.stopPropagation()}
              >
                {MARK_LABELS.map((l) => (
                  <Button
                    key={l.value}
                    size="sm"
                    variant="ghost"
                    icon={<span className="size-3 rounded-full" style={{ background: labelOf(l.value).ink }} />}
                    onClick={() => void highlight(l.value)}
                  >
                    {l.name}
                  </Button>
                ))}
                <Button size="sm" variant="soft" onClick={comment}>
                  Comment
                </Button>
              </div>
            )}
          </div>
        </div>
        {panel && (
          <aside
            aria-label="Notes"
            className="w-[320px] flex-none border-l border-line @max-[760px]:absolute @max-[760px]:inset-0 @max-[760px]:z-30 @max-[760px]:w-full @max-[760px]:border-l-0"
          >
            <NotesPanel
              doc={doc}
              marks={marks}
              summary={summary}
              onSummary={onSummary}
              draft={draft}
              onDraft={setDraft}
              onSave={saveDraft}
              onChange={onChange}
              onRemove={onRemove}
              onOpenClass={onOpenClass}
              onJump={jump}
              onClose={() => setPanel(false)}
              canClass={canClass}
              readOnly={!canMark}
              current={current}
              copyText={() =>
                notesAsText(
                  title,
                  summary ?? "",
                  marks
                    .filter((m) => m.kind === "note")
                    .map((m) => ({ page: m.page, label: labelOf(m.label!).name, quote: m.quote, body: m.body })),
                )
              }
            />
          </aside>
        )}
      </div>
    </div>
  );
}
