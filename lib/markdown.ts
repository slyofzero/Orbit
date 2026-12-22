// A small, safe markdown + LaTeX parser. Produces a tree that components/ui/Rich.tsx renders
// as React elements: raw HTML in the text is never interpreted, so imported content can't inject markup.
//
// Inline:  **bold**  *italic* or _italic_  ++underline++  ~~strike~~  `code`
//          $inline maths$  $$display maths$$  [text](https://â¦)  ![alt](img:<hash> or https://â¦)
//          \x escapes a special character (e.g. \$ for a dollar sign, \* for an asterisk)
//          a picture's size goes after its address: ![alt](img:<hash> 50%), from 10% to 100% of the line
//          a single line break inside a paragraph is kept as a line break
// Blocks:  # / ## / ### headings Â· - or * bullet lists Â· 1. numbered lists Â· > quotes
//          ``` fenced code ``` Â· $$ display maths $$ (may span lines) Â· --- divider
//          a line that starts with ``` opens a code block whatever follows, up to the next ``` (same line or a
//          later one): ```sql select 1```, or ```sql select … on one line and … ``` on another. On such a loose
//          fence the word after ``` is the language only when it is a known one, so ```select 1``` keeps "select"
// Links only allow https://, http://, mailto: and #anchors; pictures only img:<hash>, https:// and http://.

export type Inline =
  | { t: "text"; v: string }
  | { t: "br" }
  | { t: "strong" | "em" | "u" | "del"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "math"; v: string; display: boolean }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "img"; src: string; alt: string; width?: number }; // width = percent of the line, 10 to 100

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: 1 | 2 | 3; c: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; start: number; items: Inline[][] }
  | { t: "quote"; c: Block[] }
  | { t: "code"; lang: string; v: string; wrap?: boolean } // wrap: from a one-line fence, so its long line wraps
  | { t: "math"; v: string }
  | { t: "hr" }
  | { t: "table"; align: ("left" | "center" | "right" | null)[]; head: Inline[][]; rows: Inline[][][] };

const ESCAPABLE = "\\`*_{}[]()#+-.!$~|<>";

/** A link address that is safe to open, or null. */
export function safeHref(url: string): string | null {
  const u = url.trim();
  return /^(https?:\/\/|mailto:)/i.test(u) || /^#[\w-]*$/.test(u) ? u : null;
}

/** A picture source that is allowed, or null. */
export function safeImageSrc(src: string): string | null {
  const s = src.trim();
  return /^img:[A-Za-z0-9_-]+$/.test(s) || /^https?:\/\/\S+$/i.test(s) ? s : null;
}

// ---------------------------------------------------------------------------
// inline

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** Index of the closing `fence` for maths, skipping escaped characters; -1 if none. */
function findMathClose(src: string, from: number, fence: string): number {
  for (let j = from; j < src.length; j++) {
    if (src[j] === "\\") {
      j++;
      continue;
    }
    if (src.startsWith(fence, j)) return j;
  }
  return -1;
}

/** The code span opened by the run of backticks at src[from]: it closes on the next run of the same length
 *  (`a`, ``a ` b``, ```a```). Returns the run length and where the closing run starts, or null when it never
 *  closes or holds nothing. */
function codeSpan(src: string, from: number): { n: number; end: number } | null {
  let n = 0;
  while (src[from + n] === "`") n++;
  let j = from + n;
  while (j < src.length) {
    const at = src.indexOf("`", j);
    if (at < 0) return null;
    let m = 0;
    while (src[at + m] === "`") m++;
    if (m === n) return at > from + n && src.slice(from + n, at).trim() ? { n, end: at } : null;
    j = at + m;
  }
  return null;
}

/** Index of the closing emphasis delimiter, skipping escapes and code spans; -1 if none.
 *  A single `*` never closes on a `**`. */
function findDelimClose(src: string, from: number, d: string): number {
  for (let j = from; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\\") {
      j++;
      continue;
    }
    if (ch === "`") {
      const span = codeSpan(src, j);
      if (span) {
        j = span.end + span.n - 1;
        continue;
      }
    }
    if (d === "*" && src.startsWith("**", j)) {
      j++;
      continue;
    }
    if (src.startsWith(d, j)) return j;
  }
  return -1;
}

/** Matches `[text](url)` starting at a `[`. Brackets in the text may nest. */
function matchBracketLink(src: string, open: number): { text: string; url: string; end: number } | null {
  let depth = 0;
  for (let j = open; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\\") {
      j++;
      continue;
    }
    if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) {
      if (src[j + 1] !== "(") return null;
      const close = src.indexOf(")", j + 2);
      if (close === -1) return null;
      return { text: src.slice(open + 1, j), url: src.slice(j + 2, close), end: close + 1 };
    }
  }
  return null;
}

const EMPHASIS: [string, "strong" | "u" | "del" | "em"][] = [
  ["**", "strong"],
  ["++", "u"],
  ["~~", "del"],
  ["*", "em"],
  ["_", "em"],
];

export function parseInline(src: string): Inline[] {
  // fast path: no character that could start formatting, maths, a link or a line break → plain text
  if (!/[\\`*_$[!~+\n]/.test(src)) return src ? [{ t: "text", v: src }] : [];
  const out: Inline[] = [];
  let buf = "";
  const push = (n: Inline) => {
    if (buf) out.push({ t: "text", v: buf });
    buf = "";
    out.push(n);
  };

  let i = 0;
  outer: while (i < src.length) {
    const c = src[i];

    if (c === "\\" && i + 1 < src.length && ESCAPABLE.includes(src[i + 1])) {
      buf += src[i + 1];
      i += 2;
      continue;
    }
    if (c === "\n") {
      push({ t: "br" });
      i++;
      continue;
    }

    if (c === "`") {
      const span = codeSpan(src, i);
      if (span) {
        const v = src.slice(i + span.n, span.end);
        push({ t: "code", v: span.n > 1 ? v.trim() : v });
        i = span.end + span.n;
        continue;
      }
      while (src[i] === "`") buf += src[i++]; // an unclosed run stays literal as a whole
      continue;
    }

    if (c === "$") {
      const display = src[i + 1] === "$";
      const fence = display ? "$$" : "$";
      const start = i + fence.length;
      const end = findMathClose(src, start, fence);
      if (end > start) {
        push({ t: "math", v: src.slice(start, end), display });
        i = end + fence.length;
        continue;
      }
      buf += fence;
      i = start;
      continue;
    }

    if (c === "!" && src[i + 1] === "[") {
      const m = matchBracketLink(src, i + 1);
      const p = m?.url.trim().match(/^(\S+)(?:\s+(\d{1,3})%)?$/); // the address, then an optional size
      const s = p && safeImageSrc(p[1]);
      const width = p?.[2] ? Number(p[2]) : undefined;
      if (m && s && (width === undefined || (width >= 10 && width <= 100))) {
        push({ t: "img", src: s, alt: m.text, ...(width ? { width } : {}) });
        i = m.end;
        continue;
      }
    }

    if (c === "[") {
      const m = matchBracketLink(src, i);
      const h = m && safeHref(m.url);
      if (m && h) {
        push({ t: "link", href: h, c: parseInline(m.text) });
        i = m.end;
        continue;
      }
    }

    for (const [d, t] of EMPHASIS) {
      if (!src.startsWith(d, i)) continue;
      if (d === "_" && isWordChar(src[i - 1])) break; // snake_case stays text
      const start = i + d.length;
      const end = findDelimClose(src, start, d);
      if (end <= start) break;
      const inner = src.slice(start, end);
      if (/^\s|\s$/.test(inner)) break; // "2 * 3 * 4" stays text
      if (d === "_" && isWordChar(src[end + 1])) break;
      push({ t, c: parseInline(inner) });
      i = end + d.length;
      continue outer;
    }

    buf += c;
    i++;
  }
  if (buf) out.push({ t: "text", v: buf });
  return out;
}

// ---------------------------------------------------------------------------
// blocks

/** Language names a loose fence may start with (```sql select 1```). Any other first word is code. */
const FENCE_LANGS = new Set(
  "sql mysql postgresql sqlite python py c cpp c++ java javascript js typescript ts r bash sh shell json yaml html css go rust text plaintext".split(
    " ",
  ),
);

type Fence = { lang: string; v: string; wrap: boolean; next: number };

/** The code block that starts at lines[i], or null. A line that starts with ``` opens one, and it runs to the next
 *  ``` wherever that is: on the same line or a later one, at the end of a line or not. A ``` alone (or with only a
 *  language) is the usual fence and may stay open to the end of the text; any other opener needs its closing ```,
 *  else it is plain text. Text after the closing ``` stays in lines[next] to be read as its own line.
 *  The code is kept as written (only spaces at line ends and blank first / last lines go). A loose fence's code
 *  wraps: it usually lost its line breaks somewhere and would otherwise scroll as one long line. */
function fenceAt(lines: string[], i: number): Fence | null {
  const t = lines[i].trim();
  if (!t.startsWith("```")) return null;
  const strict = RE.fence.exec(t);
  const pieces: string[] = [];
  let k = i;
  let from = strict ? null : t.slice(3); // the text after the opening ``` on the first line
  if (strict) k++;
  let closed = false;
  while (k < lines.length) {
    const line = from ?? lines[k];
    const at = line.indexOf("```");
    if (at >= 0) {
      pieces.push(line.slice(0, at));
      const rest = line.slice(at + 3);
      closed = true;
      if (rest.trim()) lines[k] = rest;
      else k++;
      break;
    }
    pieces.push(line);
    from = null;
    k++;
  }
  if (!closed && !strict) return null;
  let body = pieces.join("\n");
  let lang = strict ? strict[1] : "";
  if (!strict) {
    const first = /^([^\s`]+)\s+([\s\S]*)$/.exec(body);
    if (first && FENCE_LANGS.has(first[1].toLowerCase())) {
      lang = first[1];
      body = first[2];
    }
  }
  const out = body.split("\n").map((l) => l.trimEnd());
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  if (!strict) {
    if (!out.length) return null; // ``` ``` with nothing inside: plain text
    out[0] = out[0].trimStart();
  }
  return { lang, v: out.join("\n"), wrap: !strict, next: k };
}

const RE = {
  fence: /^```\s*([\w+#.-]*)\s*$/,
  heading: /^(#{1,3})\s+(.+)$/,
  hr: /^(-{3,}|\*{3,}|_{3,})$/,
  ul: /^\s*[-*+]\s+(.*)$/,
  ol: /^\s*(\d{1,9})[.)]\s+(.*)$/,
  tableRule: /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/,
};

/** The cells of a table row: split on | that is not escaped and not inside `code` or $maths$. */
export function tableCells(line: string): string[] {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  const cells: string[] = [];
  let buf = "";
  let tick = 0; // length of the open backtick run, 0 when outside code
  let dollar = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === "\\" && i + 1 < t.length) {
      // \| becomes a plain | inside the cell; other escapes are kept for the inline parser
      buf += t[i + 1] === "|" ? "|" : c + t[i + 1];
      i++;
      continue;
    }
    if (c === "`" && !dollar) {
      let n = 1;
      while (t[i + n] === "`") n++;
      if (!tick) tick = n;
      else if (n === tick) tick = 0;
      buf += t.slice(i, i + n);
      i += n - 1;
      continue;
    }
    if (c === "$" && !tick) dollar = !dollar;
    if (c === "|" && !tick && !dollar) {
      cells.push(buf.trim());
      buf = "";
      continue;
    }
    buf += c;
  }
  if (buf.trim() || !line.trim().endsWith("|")) cells.push(buf.trim());
  return cells;
}

/** True when lines[i] is a table header: it has a | and the next line is a |---| rule with as many columns. */
function isTableStart(lines: string[], i: number): boolean {
  const head = lines[i];
  const rule = lines[i + 1];
  if (rule === undefined || !head.includes("|") || (!rule.includes("|") && !head.trim().startsWith("|"))) return false;
  const r = rule.trim();
  if (!r.includes("-") || !RE.tableRule.test(r)) return false;
  return tableCells(head).length === tableCells(r).length;
}

function startsBlock(lines: string[], i: number): boolean {
  const line = lines[i];
  const t = line.trim();
  return (
    (t.startsWith("```") && !!fenceAt([...lines], i)) ||
    t.startsWith("$$") ||
    RE.heading.test(t) ||
    RE.hr.test(t) ||
    t.startsWith(">") ||
    RE.ul.test(line) ||
    RE.ol.test(line) ||
    isTableStart(lines, i)
  );
}

function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (t === "") {
      i++;
      continue;
    }

    const fence = fenceAt(lines, i);
    if (fence) {
      out.push(
        fence.wrap
          ? { t: "code", lang: fence.lang, v: fence.v, wrap: true }
          : { t: "code", lang: fence.lang, v: fence.v },
      );
      i = fence.next;
      continue;
    }

    if (t.startsWith("$$")) {
      const after = t.slice(2);
      const close = after.indexOf("$$");
      if (close >= 0) {
        if (after.slice(close + 2).trim() === "" && after.slice(0, close).trim()) {
          out.push({ t: "math", v: after.slice(0, close).trim() });
          i++;
          continue;
        }
      } else {
        const body = [after];
        let j = i + 1;
        let closed = false;
        while (j < lines.length) {
          const k = lines[j].indexOf("$$");
          if (k >= 0) {
            body.push(lines[j].slice(0, k));
            closed = lines[j].slice(k + 2).trim() === "";
            j++;
            break;
          }
          body.push(lines[j++]);
        }
        const v = body.join("\n").trim();
        if (closed && v) {
          out.push({ t: "math", v });
          i = j;
          continue;
        }
      }
      // not a clean maths block: falls through to a paragraph
    }

    if (isTableStart(lines, i)) {
      const align = tableCells(lines[i + 1]).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : null,
      );
      const width = align.length;
      const fit = (cells: string[]) => Array.from({ length: width }, (_, k) => parseInline(cells[k] ?? "")); // extra cells dropped, missing ones empty
      const head = fit(tableCells(lines[i]));
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim() !== "" && lines[i].includes("|"))
        rows.push(fit(tableCells(lines[i++])));
      out.push({ t: "table", align, head, rows });
      continue;
    }

    const h = RE.heading.exec(t);
    if (h) {
      out.push({ t: "h", level: h[1].length as 1 | 2 | 3, c: parseInline(h[2]) });
      i++;
      continue;
    }

    if (RE.hr.test(t)) {
      out.push({ t: "hr" });
      i++;
      continue;
    }

    if (t.startsWith(">")) {
      const inner: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) inner.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push({ t: "quote", c: parseBlocks(inner) });
      continue;
    }

    if (RE.ul.test(line)) {
      const items: Inline[][] = [];
      let m: RegExpExecArray | null;
      while (i < lines.length && (m = RE.ul.exec(lines[i]))) {
        items.push(parseInline(m[1]));
        i++;
      }
      out.push({ t: "ul", items });
      continue;
    }

    const ol = RE.ol.exec(line);
    if (ol) {
      const items: Inline[][] = [];
      let m: RegExpExecArray | null;
      while (i < lines.length && (m = RE.ol.exec(lines[i]))) {
        items.push(parseInline(m[2]));
        i++;
      }
      out.push({ t: "ol", start: Number(ol[1]), items });
      continue;
    }

    // paragraph: this line, plus following lines until a blank line or another block starts
    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() !== "" && !startsBlock(lines, i)) para.push(lines[i++]);
    out.push({ t: "p", c: parseInline(para.map((l) => l.trim()).join("\n")) });
  }
  return out;
}

export function parseMarkdown(src: string): Block[] {
  // (parseBlocks may rewrite a line in place: the text after a closing ```; this array is its own copy)
  return parseBlocks(src.replace(/\r\n?/g, "\n").split("\n"));
}

/** True when a short text (an MCQ/MSQ option) needs block rendering (`<Rich block>`): it holds a ``` code block,
 *  or it spans lines and holds more than one plain paragraph (e.g. a list). Other one-line text stays inline, so an
 *  option like "1. only I" is never turned into a numbered list. */
export function needsBlock(src: string): boolean {
  const blocks = parseMarkdown(src);
  if (blocks.some((b) => b.t === "code")) return true;
  if (!/\r|\n/.test(src)) return false;
  return blocks.length > 1 || (blocks.length === 1 && blocks[0].t !== "p");
}
