// What the PDF reader shows and hands back. It knows nothing about courses or papers: whoever uses it keeps the notes.

import type { PageRect } from "@/lib/pdf";

export type MarkLabel = "key" | "method" | "result" | "question";
export const MARK_LABELS: { value: MarkLabel; name: string; ink: string }[] = [
  { value: "key", name: "Key point", ink: "var(--hi)" },
  { value: "method", name: "Method", ink: "var(--green)" },
  { value: "result", name: "Result", ink: "var(--blue)" },
  { value: "question", name: "Question", ink: "var(--pink)" },
];
export const labelOf = (l: MarkLabel) => MARK_LABELS.find((x) => x.value === l)!;

/** One mark on the pages, with its card in the notes panel. */
export interface ReaderMark {
  id: string;
  /** note = only yours · class = a comment everybody in the course can read */
  kind: "note" | "class";
  label: MarkLabel | null; // notes only
  page: number;
  rects: PageRect[];
  quote: string | null; // null = a box (Mark area)
  body: string;
  author?: string; // class only
  teacher?: boolean;
  replies?: number;
  own: boolean; // may be changed or removed here
}
/** A new mark, before it is saved. */
export interface NewMark {
  kind: "note" | "class";
  label: MarkLabel;
  page: number;
  rects: PageRect[];
  quote: string | null;
  body: string;
}
