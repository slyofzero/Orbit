// What the browser (lib/courses/backendService.ts) and Orbit's backend (lib/courses/server/api.ts) agree on.

import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import type { SharedMark, SharedPost, SharedSubmission } from "@/lib/courses/file";

export const COURSES_API = "/api/courses/";
/** Every request carries this header. Another website can't add it, so it can't act in a signed-in student's name. */
export const API_HEADER = "x-orbit-courses";
/** Says who is signed in, for the screens. The one that proves it is out of reach of scripts. */
export const USER_COOKIE = "orbit_user";
export const SESSION_COOKIE = "orbit_session";

/** PDFs travel and are kept in pieces: a Firestore document holds 1 MiB. */
export const PIECE = 900_000;
/** Vercel takes and gives 4.5 MB in one go, so a packed course has to stay under it. */
export const MAX_PACKED = 4_000_000;
const MAX_UNPACKED = 60_000_000;
/** One request with work, marks or posts holds at most this many of them, and about this many characters. */
export const PER_SEND = 50;
export const SEND_SIZE = 2_000_000;
/** The answers of one hand-in, or the marks of one, as text. */
export const MAX_ROW = 900_000;

export const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 200;

export const pack = (value: unknown): Uint8Array => gzipSync(strToU8(JSON.stringify(value)));
/** Throws when it isn't something `pack` made, or would come out far too big. */
export function unpack(b: Uint8Array): unknown {
  // the last four bytes of a gzip say how much comes out
  if (b.length < 18 || new DataView(b.buffer, b.byteOffset, b.length).getUint32(b.length - 4, true) > MAX_UNPACKED)
    throw new Error("That can't be unpacked.");
  return JSON.parse(strFromU8(gunzipSync(b)));
}

/** Asks for what is newer. `n` is the counter of the last answer: while it is the same, nothing changed. -1 = look. */
export interface Ask {
  at: number;
  id?: string; // goes on after exactly this one: the rest of a long answer
  n: number;
}
export interface Page<T> {
  rows: T[];
  at: number; // server time of the newest
  n: number;
  more?: { at: number; id: string };
}
export interface SyncAsk {
  course: string;
  /** not from what the backend remembers of the last few seconds */
  fresh?: boolean;
  posts?: Ask;
  work?: Ask;
  marks?: Ask;
}
export interface SyncAnswer {
  revision: number;
  posts?: Page<SharedPost>;
  work?: Page<SharedSubmission>;
  marks?: Page<SharedMark>;
}
