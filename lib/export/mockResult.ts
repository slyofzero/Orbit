// A finished mock attempt as one Markdown text for an AI chat (issue #185): a ready-to-paste coaching prompt, then the
// score, then every question with its options, your answer, the correct one, the marks, the time and the explanation.
// Everything the AI needs is in the text (AGENTS.md rule 9), so it works pasted into any web chat. Pure; the review
// screen (components/exam/AttemptReview.tsx) copies it or saves it as a .md file.

import { todayIST } from "@/lib/dates";
import { gradeResponse, isScored, type AttemptData } from "@/lib/exam";
import type { QuestionDetail } from "@/lib/questions";
import type {
  QuestionCodeRow,
  QuestionMcqRow,
  QuestionMsqRow,
  QuestionNatRow,
  QuestionStrRow,
  QuestionType,
} from "@/types/tables";

/** Per question: where it sits in the bank and how many pictures it has (they can't be pasted as text). */
export type QuestionNames = Record<string, { subject: string; topic: string; figures: number }>;

const TYPE_NAME: Record<QuestionType, string> = {
  mcq: "MCQ (one correct option)",
  msq: "MSQ (one or more correct options)",
  nat: "Numerical answer",
  str: "Typed answer",
  code: "Code",
};

const num = (n: number) => String(Math.round(n * 100) / 100);
const letter = (i: number) => String.fromCharCode(65 + i);
const letters = (xs: readonly number[]) => (xs.length ? xs.map(letter).join(", ") : "");

/** "1 h 12 min", "8 min", "40 s" */
export function durationText(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

/** A stored time (ms) as an Indian-time date and time; display only. */
const when = (ms: number) =>
  new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** A code block that a backtick run inside `code` can't close early. */
function fence(code: string, lang = ""): string {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((r) => r.length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${code}\n${f}`;
}

/** The correct answer of a question, in words. */
export function correctAnswerText(type: QuestionType, d: QuestionDetail): string {
  switch (type) {
    case "mcq":
      return letter((d as QuestionMcqRow).correct);
    case "msq":
      return letters((d as QuestionMsqRow).correct);
    case "nat": {
      const { value, tolerance } = d as QuestionNatRow;
      return tolerance > 0
        ? `${value} (anything from ${+(value - tolerance).toFixed(6)} to ${+(value + tolerance).toFixed(6)})`
        : String(value);
    }
    case "str": {
      const { accepted, case_sensitive } = d as QuestionStrRow;
      return `${accepted.join(" or ")}${case_sensitive ? " (capital letters matter)" : ""}`;
    }
    case "code":
      return "Not marked automatically: the model solution, if any, is in the explanation.";
  }
}

export const MOCK_RESULT_PROMPT = [
  "You are my exam coach. Below is the full result of a mock test I just finished: every question with its options, my answer, the correct answer, the marks I got, how long I spent on it and the official explanation.",
  "",
  "Help me find out *why* I lose marks. Work like this:",
  "",
  "1. Start with a short overview: the score, and which subjects and topics went well or badly.",
  "2. Then go through the questions I got **wrong**, one at a time, most costly first. For each, show the question briefly and ask me why I chose my answer. **Wait for my reply** before you explain anything.",
  "3. After my reply, tell me what went wrong and name the kind of mistake: concept gap, misread the question, calculation slip, careless error, guess, ran out of time, or another kind if none fits. Then explain the right way to solve it, briefly.",
  "4. After the wrong ones, ask about the questions I **left unanswered** (why I skipped them) and any right answer where I spent much longer than the others (was it a lucky guess?).",
  "5. End with a summary: my mistakes grouped by kind, the topics to revise first, and two or three habits to change in the next test.",
  "",
  "Some questions have a figure that isn't included here; if you need it, ask me to describe it. Don't invent anything about a question that isn't in the text below.",
].join("\n");

/** The whole text: prompt, summary, sections and every question. */
export function mockResultToText(data: AttemptData, names: QuestionNames): string {
  const a = data.attempt;
  if (!a) return "";
  const graded = data.items.map((x) => ({ ...x, grade: gradeResponse(x.question, x.detail, x.item) }));
  const scored = graded.filter((g) => isScored(g.question.type));
  const right = scored.filter((g) => g.grade.verdict === "correct").length;
  const wrong = scored.filter((g) => g.grade.verdict === "incorrect").length;
  const time = graded.reduce((n, g) => n + g.item.time_ms, 0);
  const status =
    a.status === "submitted"
      ? "Submitted"
      : a.status === "failed"
        ? `Failed (${a.failed_reason ?? "a rule of the test was broken"}): not scored`
        : a.status === "abandoned"
          ? "Quit before the end: not scored"
          : "Still in progress";

  const out: string[] = [
    MOCK_RESULT_PROMPT,
    "",
    "---",
    "",
    `# Mock test result: ${data.mock?.name ?? "Mock test"}`,
    "",
  ];
  out.push(`- **Taken:** ${when(a.started_at)} (Indian time)`);
  out.push(`- **Status:** ${status}`);
  if (a.status === "submitted") out.push(`- **Score:** ${num(a.score ?? 0)} out of ${num(a.max_score ?? 0)}`);
  out.push(
    `- **Questions:** ${graded.length} (${right} right, ${wrong} wrong, ${scored.length - right - wrong} not answered${
      graded.length > scored.length ? `, ${graded.length - scored.length} code not marked` : ""
    })`,
  );
  out.push(`- **Time on questions:** ${durationText(time)}`);

  if (a.sections.length > 1) {
    out.push(
      "",
      "## Sections",
      "",
      "| Section | Questions | Right | Wrong | Marks |",
      "| --- | --- | --- | --- | --- |",
    );
    a.sections.forEach((s, k) => {
      const rows = graded.filter((g) => g.item.section === k);
      const sc = rows.filter((g) => isScored(g.question.type));
      const marks = sc.reduce((n, g) => n + (g.grade.marks ?? 0), 0);
      const max = sc.reduce((n, g) => n + g.question.marks, 0);
      out.push(
        `| ${s.name} | ${rows.length} | ${sc.filter((g) => g.grade.verdict === "correct").length} | ${
          sc.filter((g) => g.grade.verdict === "incorrect").length
        } | ${num(marks)} / ${num(max)} |`,
      );
    });
  }

  out.push("", "## Questions");
  graded.forEach((g, i) => {
    const q = g.question;
    const n = names[q.id];
    const where = [a.sections.length > 1 ? a.sections[g.item.section]?.name : null, n && `${n.subject} › ${n.topic}`]
      .filter(Boolean)
      .join(" · ");
    out.push("", `### Q${i + 1}${where ? ` · ${where}` : ""}`, "");
    out.push(
      `${TYPE_NAME[q.type]} · ${num(q.marks)} ${q.marks === 1 ? "mark" : "marks"}${
        q.negative_marks > 0 ? ` · −${num(q.negative_marks)} if wrong` : " · no negative marking"
      } · id \`${q.id}\``,
    );
    const result =
      g.grade.marks === null
        ? "Not marked (code)"
        : g.grade.verdict === "correct"
          ? `**Right** (+${num(g.grade.marks)})`
          : g.grade.verdict === "incorrect"
            ? `**Wrong** (${g.grade.marks < 0 ? `−${num(-g.grade.marks)}` : "0"})`
            : g.item.visited
              ? "**Not answered** (opened, left blank)"
              : "**Not answered** (never opened)";
    out.push(
      "",
      `Result: ${result} · Time spent: ${durationText(g.item.time_ms)}${g.item.marked ? " · I marked it for review" : ""}`,
    );
    out.push("", "**Question**", "", q.stem);
    if (n && n.figures > 0)
      out.push("", `*(This question has ${n.figures === 1 ? "a figure" : `${n.figures} figures`} not included here.)*`);
    if (q.type === "mcq" || q.type === "msq") {
      const d = g.detail as QuestionMcqRow | QuestionMsqRow;
      out.push("", "**Options**", "", ...d.options.map((o, k) => `${letter(k)}. ${o}`));
    }
    const mine =
      q.type === "mcq" || q.type === "msq"
        ? letters(g.item.choice ?? [])
        : q.type === "code"
          ? (g.item.typed ?? "").trim()
            ? `\n\n${fence(g.item.typed ?? "")}`
            : ""
          : (g.item.typed ?? "").trim();
    out.push("", `**My answer:** ${mine || "(none)"}`);
    if (q.type === "code") {
      const starter = (g.detail as QuestionCodeRow).starter;
      if (starter) out.push("", "**Starter code**", "", fence(starter));
    }
    out.push("", `**Correct answer:** ${correctAnswerText(q.type, g.detail)}`);
    if (q.explanation) out.push("", "**Explanation**", "", q.explanation);
  });
  return out.join("\n") + "\n";
}

/** The file name for the saved copy: "mock-result-<name>-<YYYY-MM-DD>.md" (the date in Indian time). */
export function mockResultFileName(name: string, startedAt: number): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "mock";
  return `mock-result-${slug}-${todayIST(startedAt)}.md`;
}
