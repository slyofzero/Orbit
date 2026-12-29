// check.ts section: books. Run: bun run check
import { BOOK_COLOURS, bookLook, perBoard, splitBoards } from "@/lib/books";
import { ok } from "@/scripts/checks/helpers";

console.log("books");
{
  let steady = true;
  let noEqualNeighbours = true;
  let validHeight = true;
  let validColour = true;
  let prevColour: string | null = null;

  for (let i = 0; i < 60; i++) {
    const first = bookLook(i);
    const second = bookLook(i);
    if (first.colour !== second.colour || first.height !== second.height) {
      steady = false;
    }
    if (!BOOK_COLOURS.includes(first.colour)) {
      validColour = false;
    }
    if (first.height <= 0 || first.height > 1) {
      validHeight = false;
    }
    if (prevColour !== null && first.colour === prevColour) {
      noEqualNeighbours = false;
    }
    prevColour = first.colour;
  }

  ok(steady, "bookLook returns steady colour and height for 60 books");
  ok(validColour && validHeight, "bookLook returns valid colours and heights in (0, 1]");
  ok(noEqualNeighbours, "bookLook never gives neighbours the same colour for 60 books");

  let boundsOk = true;
  for (let width = 300; width <= 1600; width += 10) {
    const count = perBoard(width);
    if (!Number.isInteger(count) || count < 4 || count > 9) {
      boundsOk = false;
    }
  }
  ok(boundsOk, "perBoard stays between 4 and 9 for widths 300 to 1600");

  const items = Array.from({ length: 23 }, (_, i) => `book-${i}`);
  let boardsHoldAll = true;
  for (const size of [4, 6, 7, 8, 9]) {
    const boards = splitBoards(items, size);
    const flat = boards.flat();
    if (flat.length !== items.length) {
      boardsHoldAll = false;
    }
    const seen = new Set(flat);
    if (seen.size !== items.length || flat.some((id, idx) => id !== items[idx])) {
      boardsHoldAll = false;
    }
    if (boards.some((b, idx) => b.length === 0 || b.length > size || (idx < boards.length - 1 && b.length !== size))) {
      boardsHoldAll = false;
    }
  }
  ok(boardsHoldAll, "boards hold every book once in order");
  ok(splitBoards([], 6).length === 0, "empty books list returns zero boards");
}
