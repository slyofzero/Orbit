export const BOOK_COLOURS = ["brick", "pond", "leaf-dark", "plum", "indigo", "wood"] as const;
export type BookColour = (typeof BOOK_COLOURS)[number];

const QUESTION_DYES: Record<BookColour, string> = {
  brick: "#84302f",
  pond: "#1f566f",
  "leaf-dark": "#2a5845",
  plum: "#65355a",
  indigo: "#37386f",
  wood: "#6b3f24",
};

/** The deep cloth dye (`--dye`) for a subject's question card, matching the subject's book colour. */
export function questionDye(subjectIndex: number): string {
  return QUESTION_DYES[bookLook(subjectIndex).colour];
}

export type BookLook = {
  colour: BookColour;
  height: number;
};

const BOOK_HEIGHTS = [0.88, 0.74, 0.94, 0.7, 0.82, 0.96, 0.78, 0.9, 0.72, 0.85] as const;

/** Deterministic colour and height (0 to 1) per subject index. Adjacent books never share a colour. */
export function bookLook(index: number): BookLook {
  const safe = Math.max(0, Math.floor(Number.isFinite(index) ? index : 0));
  return {
    colour: BOOK_COLOURS[safe % BOOK_COLOURS.length],
    height: BOOK_HEIGHTS[safe % BOOK_HEIGHTS.length],
  };
}

/** Number of books that fit on one shelf board for a given container width. Always between 4 and 9. */
export function perBoard(width: number): number {
  const safeWidth = Number.isFinite(width) ? width : 900;
  if (safeWidth < 900) {
    return Math.max(4, Math.min(8, Math.floor((safeWidth - 50) / 72)));
  }
  return Math.max(6, Math.min(9, Math.floor((safeWidth - 50) / 98)));
}

/** Split a list of books into boards of `size` items each. */
export function splitBoards<T>(items: readonly T[], size: number): T[][] {
  const step = Math.max(1, Math.floor(Number.isFinite(size) ? size : 1));
  const boards: T[][] = [];
  for (let i = 0; i < items.length; i += step) {
    boards.push(items.slice(i, i + step));
  }
  return boards;
}
