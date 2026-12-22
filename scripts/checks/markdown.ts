// check.ts section: markdown. Run: bun run check
import { needsBlock, parseInline, parseMarkdown, tableCells } from "@/lib/markdown";
import { ok } from "@/scripts/checks/helpers";

console.log("markdown: inline");
{
  const j = (s: string) => JSON.stringify(parseInline(s));
  const J = (v: unknown) => JSON.stringify(v);
  ok(j("plain") === J([{ t: "text", v: "plain" }]), "plain text");
  ok(
    j("a $x^2$ b") ===
      J([
        { t: "text", v: "a " },
        { t: "math", v: "x^2", display: false },
        { t: "text", v: " b" },
      ]),
    "inline maths",
  );
  ok(j("$$\\int_0^1 x$$") === J([{ t: "math", v: "\\int_0^1 x", display: true }]), "display maths inline");
  ok(j("costs \\$5") === J([{ t: "text", v: "costs $5" }]), "escaped dollar");
  ok(j("one $ alone") === J([{ t: "text", v: "one $ alone" }]), "unclosed $ stays text");
  ok(j("$\\$x$") === J([{ t: "math", v: "\\$x", display: false }]), "escaped $ inside maths");
  ok(
    j("**b** *i* ++u++ ~~s~~") ===
      J([
        { t: "strong", c: [{ t: "text", v: "b" }] },
        { t: "text", v: " " },
        { t: "em", c: [{ t: "text", v: "i" }] },
        { t: "text", v: " " },
        { t: "u", c: [{ t: "text", v: "u" }] },
        { t: "text", v: " " },
        { t: "del", c: [{ t: "text", v: "s" }] },
      ]),
    "bold, italic, underline, strike",
  );
  ok(
    j("*a **b** c*") ===
      J([
        {
          t: "em",
          c: [
            { t: "text", v: "a " },
            { t: "strong", c: [{ t: "text", v: "b" }] },
            { t: "text", v: " c" },
          ],
        },
      ]),
    "bold nested in italic",
  );
  ok(j("2 * 3 * 4") === J([{ t: "text", v: "2 * 3 * 4" }]), "spaced asterisks stay text");
  ok(j("snake_case_name") === J([{ t: "text", v: "snake_case_name" }]), "underscores inside words stay text");
  ok(j("`a*b*c`") === J([{ t: "code", v: "a*b*c" }]), "code span is literal");
  ok(
    j("[site](https://x.org)") === J([{ t: "link", href: "https://x.org", c: [{ t: "text", v: "site" }] }]),
    "safe link",
  );
  ok(
    j("[bad](javascript:alert(1))").includes('"t":"text"') && !j("[bad](javascript:alert(1))").includes('"link"'),
    "unsafe link stays text",
  );
  ok(j("![g](img:h12ab)") === J([{ t: "img", src: "img:h12ab", alt: "g" }]), "image reference");
  ok(
    j("![g](img:h12ab 50%)") === J([{ t: "img", src: "img:h12ab", alt: "g", width: 50 }]),
    "image size: a percentage after the address",
  );
  ok(
    !j("![g](img:h12ab 500%)").includes('"img"') && !j("![g](img:h12ab big)").includes('"img"'),
    "image size: only 10-100%",
  );
  ok(!j("![x](data:image/png;base64,AAA)").includes('"img"'), "base64 image refused");
  ok(j("<b>hi</b>") === J([{ t: "text", v: "<b>hi</b>" }]), "raw HTML stays text");
  ok(j("a\nb") === J([{ t: "text", v: "a" }, { t: "br" }, { t: "text", v: "b" }]), "line break");
  ok(
    j("Linear algebra (2026)") === J([{ t: "text", v: "Linear algebra (2026)" }]) && j("") === "[]",
    "plain text fast path",
  );
  ok(
    j("a\\*b") === J([{ t: "text", v: "a*b" }]) && j("x+y") === J([{ t: "text", v: "x+y" }]),
    "fast path still sees \\ and +",
  );
}

console.log("markdown: blocks");
{
  const kinds = (s: string) =>
    parseMarkdown(s)
      .map((b) => b.t)
      .join(",");
  ok(kinds("# Title\n\nText") === "h,p", "heading + paragraph");
  ok(kinds("- a\n- b\n\n1. x\n2. y") === "ul,ol", "bullet and numbered lists");
  ok(kinds("> quoted\n> more") === "quote", "quote");
  ok(kinds("```py\nx = 1\n```") === "code", "fenced code");
  ok(kinds("Evaluate:\n$$\n\\int x\\,dx\n$$\nDone") === "p,math,p", "multi-line display maths");
  ok(kinds("$$x^2$$") === "math", "one-line display maths");
  ok(kinds("---") === "hr", "divider");
  const ol = parseMarkdown("3. c\n4. d")[0];
  ok(ol.t === "ol" && ol.start === 3 && ol.items.length === 2, "numbered list keeps its start");
  const code = parseMarkdown("```\n**not bold**\n```")[0];
  ok(code.t === "code" && code.v === "**not bold**", "code block is literal");
}

console.log("markdown: tables");
{
  const J = (v: unknown) => JSON.stringify(v);
  const src =
    "Consider:\n\n| id | name | salary |\n|---|:---:|---:|\n| E001 | **Oliver** | 45000 |\n| E002 | Jack | $3 \\| 4$ |\nAfter";
  const bs = parseMarkdown(src);
  ok(bs.map((b) => b.t).join(",") === "p,table,p", "table between paragraphs");
  const tb = bs[1];
  ok(tb.t === "table" && tb.head.length === 3 && tb.rows.length === 2, "table has its header and rows");
  ok(tb.t === "table" && J(tb.align) === J([null, "center", "right"]), "colons set the alignment");
  ok(tb.t === "table" && tb.rows[0][1][0].t === "strong", "cells take inline markdown");
  ok(tb.t === "table" && tb.rows[1][2][0].t === "math", "a | inside maths stays in its cell");
  ok(J(tableCells("| a \\| b | `x|y` |")) === J(["a | b", "`x|y`"]), "escaped | and | in code stay in the cell");
  ok(J(tableCells("a | b")) === J(["a", "b"]), "row without outer pipes");
  const ragged = parseMarkdown("| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |")[0];
  ok(ragged.t === "table" && ragged.rows[0].length === 2 && ragged.rows[1].length === 2, "rows fit the header width");
  ok(
    parseMarkdown("Text\n| a | b |\n|---|---|\n| 1 | 2 |")
      .map((b) => b.t)
      .join(",") === "p,table",
    "table right after a line",
  );
  ok(parseMarkdown("a | b\nc | d")[0].t === "p", "pipes without a rule stay text");
  ok(parseMarkdown("| a | b |\n|---|").map((b) => b.t)[0] === "p", "rule with the wrong column count stays text");
  ok(parseMarkdown("---")[0].t === "hr", "a lone --- is still a divider");
}

console.log("markdown: needsBlock");
{
  ok(!needsBlock("plain option"), "plain text stays inline");
  ok(!needsBlock("$x^2$"), "inline maths stays inline");
  ok(!needsBlock("1. only I"), "one line is never a list");
  ok(!needsBlock("line one\nline two"), "one paragraph over two lines stays inline");
  ok(needsBlock("```sql\nselect *\n  from t\n```"), "fenced code needs block");
  ok(needsBlock("```sql\r\nselect 1\r\n```"), "fenced code with CRLF needs block");
  ok(needsBlock("Pick:\n- a\n- b"), "text with a list needs block");
}
console.log("markdown: any ``` … ``` is code");
{
  const kinds = (s: string) =>
    parseMarkdown(s)
      .map((b) => b.t)
      .join(",");
  const one = (s: string) => JSON.stringify(parseMarkdown(s));
  const J = (v: unknown) => JSON.stringify(v);
  ok(
    one("```sql select s.name from   student s ```") ===
      J([{ t: "code", lang: "sql", v: "select s.name from   student s", wrap: true }]),
    "one-line ```sql fence is a code block, kept as written",
  );
  ok(
    one("```select 1```") === J([{ t: "code", lang: "", v: "select 1", wrap: true }]),
    "an unknown first word stays code, not a language",
  );
  ok(one("```py```") === J([{ t: "code", lang: "", v: "py", wrap: true }]), "one word is code");
  // the issue's option: opener and closer share lines with code
  const loose = parseMarkdown(
    '```sql select s.rollNo from student s where EXISTS (select *   \nfrom prerequisite p   \nwhere p.courseId = "324" and   \nEXISTS (select *   from enrollment e) ```',
  );
  ok(
    J(loose) ===
      J([
        {
          t: "code",
          lang: "sql",
          v: 'select s.rollNo from student s where EXISTS (select *\nfrom prerequisite p\nwhere p.courseId = "324" and\nEXISTS (select *   from enrollment e)',
          wrap: true,
        },
      ]),
    "a fence opened and closed mid-line over several lines is one code block",
  );
  ok(kinds("```sql select 1\nfrom t```\nAfter") === "code,p", "text after the block is its own paragraph");
  ok(kinds("```sql select 1``` then text") === "code,p", "text after a closing ``` on the same line follows");
  ok(kinds("Intro\n```sql select 1\nfrom t```") === "p,code", "a loose fence ends the paragraph above it");
  ok(kinds("```not closed\nmore") === "p", "a loose opener without a closing ``` is text");
  ok(kinds("```\nopen to the end") === "code", "a lone ``` still runs to the end");
  ok(kinds("```py\nx = 1\nprint(x)```") === "code", "a usual fence may close at a line end");
  const strict = parseMarkdown("```sql\nx\n```")[0];
  ok(strict.t === "code" && strict.lang === "sql" && !("wrap" in strict), "a usual fence does not wrap");
  ok(kinds("use ```x``` here") === "p", "a fence inside a sentence stays in the paragraph");
  ok(needsBlock("```sql select 1```"), "a one-line fence needs block");
  ok(needsBlock("```sql select *\nfrom t ```"), "a loose multi-line fence needs block");
  ok(!needsBlock("use `x` here"), "inline code stays inline");
}

console.log("markdown: inline backtick runs");
{
  const J = (v: unknown) => JSON.stringify(v);
  const j = (s: string) => JSON.stringify(parseInline(s));
  ok(
    j("use ```x = 1``` here") ===
      J([
        { t: "text", v: "use " },
        { t: "code", v: "x = 1" },
        { t: "text", v: " here" },
      ]),
    "``` pairs with ``` inline, no stray backticks",
  );
  ok(j("``a ` b``") === J([{ t: "code", v: "a ` b" }]), "a shorter run inside a longer one is code");
  ok(j("`a`") === J([{ t: "code", v: "a" }]), "single backticks unchanged");
  ok(j("``` alone") === J([{ t: "text", v: "``` alone" }]), "an unclosed run stays literal");
}

console.log("markdown: tables beside code blocks");
{
  const kinds = (s: string) =>
    parseMarkdown(s)
      .map((b) => b.t)
      .join(",");
  ok(
    kinds("Look:\n```sql select 1```\n| a | b |\n|---|---|\n| 1 | 2 |") === "p,code,table",
    "a table after a loose fence",
  );
  ok(kinds("| a | b |\n|---|---|\n| 1 | 2 |\n```\nx\n```") === "table,code", "a fence right after a table");
  ok(kinds("```\n| a | b |\n|---|---|\n```") === "code", "a table inside a fence stays code");
}
