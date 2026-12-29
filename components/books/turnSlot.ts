import { createContext } from "react";

/** The layer over an open book's right page where BookPage draws its turning sheet (the page itself scrolls, so it would
 *  cut the sheet off). null outside an OpenBook. */
export const TurnSlot = createContext<HTMLElement | null>(null);
