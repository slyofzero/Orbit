// The one door between Courses and anything online. The screens and the logic never see what is behind it:
//   * lib/courses/memoryService.ts   a pretend server in this tab: the sample course, and the tests
//   * lib/courses/backendService.ts  Orbit's own backend (app/api/courses, docs/FIREBASE_SETUP.md), when it has its key
//   * `offService` below             nothing online: courses travel as files (lib/courses/file.ts)
// What travels has the same shapes as the files, and is checked the same way on arrival. lib/courses/sync.ts moves
// things between it and this browser's copy.

import type { CourseCard, CourseFile, SharedMark, SharedPost, SharedSubmission } from "@/lib/courses/file";
import type { StoredFile } from "@/lib/courses/store";
import type { QuestionKey } from "@/types/platform/courses";

export interface CourseUser {
  id: string;
  name: string;
}
export type SignIn = { username: string; password: string; create: boolean };
/** `recovery`: a new account's code for a forgotten password. It is shown once and never again. */
export type SignedIn = { user: CourseUser; recovery: string | null };

export type OnlineProblem = "offline" | "quota" | "denied" | "signed-out" | "gone" | "off" | "other";
/** `message` is shown to the user as it is. */
export class OnlineError extends Error {
  constructor(
    readonly kind: OnlineProblem,
    message: string,
  ) {
    super(message);
  }
}
export const ONLINE_MESSAGES: Record<OnlineProblem, string> = {
  offline: "There's no internet right now. Your work is safe in this browser and goes out once you are back online.",
  quota:
    "The free online space has used up what it may do today. Your work is safe in this browser. It starts again tomorrow, or send a file instead.",
  denied: "The online course said no. You may have been removed from it, or you are signed in with another account.",
  "signed-out": "Sign in first.",
  gone: "This course isn't online any more.",
  off: "Online courses aren't connected yet. Files work without it.",
  other: "Something went wrong online. Your work is safe in this browser. Try again in a moment.",
};
export const onlineError = (kind: OnlineProblem, message = ONLINE_MESSAGES[kind]) => new OnlineError(kind, message);

export interface OnlineMember {
  id: string;
  name: string;
}
/** Server time (ms) of the newest thing in a batch: ask from there next time. */
export type Batch<T> = (rows: T[], at: number) => void;
export type Stop = () => void;
export type Failed = (e: OnlineError) => void;

/** Where a course's PDFs and pictures are kept. Apart from the rest, so they can move to another place later. */
export interface CourseFileStore {
  /** Does nothing when the file is already there. */
  put(course: string, f: StoredFile, progress?: (part: number) => void): Promise<void>;
  get(course: string, hash: string, progress?: (part: number) => void): Promise<StoredFile>;
  list(course: string): Promise<{ hash: string; size: number }[]>;
  remove(course: string, hash: string): Promise<void>;
}

export interface CourseService {
  kind: "off" | "sample" | "online";
  user(): CourseUser | null;
  /** Called at once with who is signed in (null = nobody), then at every change. */
  onUser(fn: (u: CourseUser | null) => void): Stop;
  signIn(how: SignIn): Promise<SignedIn>;
  /** A new password with the recovery code, which is used up: `recovery` is the next one. */
  recover(how: { username: string; code: string; password: string }): Promise<SignedIn>;
  signOut(): Promise<void>;

  /** A course by its five letters, or null. */
  find(code: string): Promise<CourseCard | null>;
  join(course: CourseCard, name: string): Promise<void>;
  leave(course: string): Promise<void>;
  /** The shared course, with the class's posts up to `postsAt` (server time): `watchPosts` goes on from there. */
  load(course: string): Promise<{ file: CourseFile; postsAt: number }>;
  loadKeys(course: string): Promise<Record<string, QuestionKey>>;
  /** `keys`: right answers students must not get; they go where only the instructor can read them. Revision 0 makes the
   *  empty course that files are put into; it does nothing when the course is there. */
  publish(file: CourseFile, keys: Record<string, QuestionKey>, postsAt: number): Promise<void>;
  /** Takes the course and everything in it off the server. */
  unpublish(course: string): Promise<void>;
  removeMember(course: string, member: string): Promise<void>;

  watchRevision(course: string, fn: (revision: number) => void, failed: Failed): Stop;
  watchPosts(course: string, since: number, fn: Batch<SharedPost>, failed: Failed): Stop;
  watchWork(course: string, since: number, fn: Batch<SharedSubmission>, failed: Failed): Stop;
  watchMarks(course: string, since: number, fn: Batch<SharedMark>, failed: Failed): Stop;
  members(course: string): Promise<OnlineMember[]>;

  sendPosts(course: string, posts: SharedPost[]): Promise<void>;
  sendWork(course: string, work: SharedSubmission[]): Promise<void>;
  sendMarks(course: string, marks: SharedMark[]): Promise<void>;

  files: CourseFileStore;
}

const no = () => Promise.reject(onlineError("off"));
/** No online part: everything it is asked is refused with a clear reason. */
export const offService: CourseService = {
  kind: "off",
  user: () => null,
  onUser: (fn) => {
    fn(null);
    return () => undefined;
  },
  signIn: no,
  recover: no,
  signOut: () => Promise.resolve(),
  find: no,
  join: no,
  leave: () => Promise.resolve(),
  load: no,
  loadKeys: no,
  publish: no,
  unpublish: no,
  removeMember: no,
  watchRevision: () => () => undefined,
  watchPosts: () => () => undefined,
  watchWork: () => () => undefined,
  watchMarks: () => () => undefined,
  members: no,
  sendPosts: no,
  sendWork: no,
  sendMarks: no,
  files: { put: no, get: no, list: no, remove: no },
};
