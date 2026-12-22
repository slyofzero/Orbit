// The files a course travels in when it isn't online, and the shapes the online copy uses too (lib/courses/service.ts):
//
//   orbit-course    the instructor → the class: the shared items, their questions and PDFs, and the class's posts.
//                   Never a draft, never one student's answers or marks, and never the right answers of an assignment
//                   whose results come later.
//   orbit-handin    a student → the instructor: their submitted work and their posts.
//   orbit-feedback  the instructor → one student: marks and comments that were returned.
//
// On disk each is a zip with `<format>.json` and a `files/` folder (PDFs, pictures), or just the .json when there are no
// files. Everything read back is untrusted: `read…` checks every field and refuses the whole file on any error.
// Building them: lib/courses/logic.ts. Tests: scripts/checks/courses.ts.

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { isIsoDate } from "@/lib/dates";
import { MAX_IMAGE_BYTES, imageHashes } from "@/lib/images";
import { LIMITS } from "@/lib/questionFile";
import { COURSE_LIMITS as L, MAX_PDF_BYTES, isCode, isId, isPdf, webUrl } from "@/lib/courses/rules";
import type { StoredFile } from "@/lib/courses/store";
import type {
  CourseAnchor,
  CourseAnswer,
  CourseAttachment,
  CourseItemRow,
  CourseMarkRow,
  CoursePostRow,
  CourseQuestionRow,
  CourseSubmissionRow,
  QuestionBody,
  QuestionKey,
  QuestionMark,
} from "@/types/platform/courses";

export const COURSE_FILE_VERSION = 1;

/** A course as a card shows it before you join. */
export interface CourseCard {
  id: string;
  code: string;
  name: string;
  about: string | null;
  teacher: string;
  owner_id: string;
}
export type SharedItem = Omit<CourseItemRow, "course_id" | "gone_at" | "created_at">;
export type SharedQuestion = Omit<CourseQuestionRow, "course_id">;
export type SharedPost = Omit<CoursePostRow, "course_id" | "sent_at">;
export type SharedSubmission = Omit<CourseSubmissionRow, "course_id" | "sent_at">;
export type SharedMark = Omit<CourseMarkRow, "course_id" | "sent_at">;

export interface CourseFile {
  format: "orbit-course";
  version: number;
  revision: number;
  saved_at: number;
  course: CourseCard;
  items: SharedItem[];
  questions: SharedQuestion[];
  posts: SharedPost[];
}
export interface HandinFile {
  format: "orbit-handin";
  version: number;
  saved_at: number;
  course: { id: string; name: string };
  student: { id: string; name: string };
  submissions: SharedSubmission[];
  posts: SharedPost[];
}
export interface FeedbackFile {
  format: "orbit-feedback";
  version: number;
  saved_at: number;
  course: { id: string; name: string };
  student: { id: string; name: string };
  marks: SharedMark[];
}
export type AnyCourseFile = CourseFile | HandinFile | FeedbackFile;

export interface Packed {
  file: AnyCourseFile;
  files: StoredFile[];
}
export type ReadFile = { ok: true; file: AnyCourseFile; files: StoredFile[] } | { ok: false; errors: string[] };

// ---------------------------------------------------------------------------------------------------- checking fields

const MAX_ERRORS = 12;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Collects what is wrong, with where it is. Each getter returns something usable, so checking can go on. */
export class Check {
  errors: string[] = [];
  say(where: string, what: string) {
    if (this.errors.length < MAX_ERRORS) this.errors.push(`${where}: ${what}`);
  }
  obj(v: unknown, where: string): Obj {
    if (isObj(v)) return v;
    this.say(where, "should be an object.");
    return {};
  }
  list(v: unknown, where: string, max: number): unknown[] {
    if (!Array.isArray(v)) return (this.say(where, "should be a list."), []);
    if (v.length > max) return (this.say(where, `has ${v.length} entries; at most ${max} are allowed.`), []);
    return v;
  }
  text(v: unknown, where: string, max: number, empty = false): string {
    if (typeof v !== "string") return (this.say(where, "should be text."), "");
    if (!empty && !v.trim()) this.say(where, "is empty.");
    if (v.length > max) this.say(where, `is longer than ${max} characters.`);
    return v;
  }
  textOrNull(v: unknown, where: string, max: number): string | null {
    return v === null || v === undefined ? null : this.text(v, where, max, true);
  }
  num(v: unknown, where: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
    if (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max) return v;
    this.say(where, `should be a number${min === 0 ? " that isn't negative" : ""}.`);
    return min;
  }
  numOrNull(v: unknown, where: string, min = 0): number | null {
    return v === null || v === undefined ? null : this.num(v, where, min);
  }
  id(v: unknown, where: string): string {
    if (isId(v)) return v;
    this.say(where, "isn't a valid id.");
    return "";
  }
  idOrNull(v: unknown, where: string): string | null {
    return v === null || v === undefined ? null : this.id(v, where);
  }
  one<T extends string>(v: unknown, where: string, of: readonly T[]): T {
    if ((of as readonly unknown[]).includes(v)) return v as T;
    this.say(where, `should be one of: ${of.join(", ")}.`);
    return of[0];
  }
  bool(v: unknown, where: string): boolean {
    if (typeof v === "boolean") return v;
    this.say(where, "should be true or false.");
    return false;
  }
  url(v: unknown, where: string): string | null {
    if (v === null || v === undefined) return null;
    const u = typeof v === "string" ? webUrl(v) : null;
    if (!u) this.say(where, "isn't a web address starting with http:// or https://.");
    return u;
  }
  date(v: unknown, where: string): string | null {
    if (v === null || v === undefined) return null;
    if (typeof v === "string" && isIsoDate(v)) return v;
    this.say(where, "isn't a date like 2026-12-21.");
    return null;
  }
  hash(v: unknown, where: string): string | null {
    if (v === null || v === undefined) return null;
    if (typeof v === "string" && /^h[0-9a-f]{32}$/.test(v)) return v;
    this.say(where, "isn't a file name Orbit gives.");
    return null;
  }
}

// --------------------------------------------------------------------------------------------------- one thing at a time

export function readAnswer(c: Check, v: unknown, w: string): CourseAnswer {
  const o = c.obj(v, w);
  return {
    choice:
      o.choice === null || o.choice === undefined
        ? null
        : c
            .list(o.choice, `${w}.choice`, LIMITS.maxOptions)
            .map((x) => c.num(x, `${w}.choice`, 0, LIMITS.maxOptions - 1)),
    typed: c.textOrNull(o.typed, `${w}.typed`, L.code),
  };
}
function byId<T>(
  c: Check,
  v: unknown,
  w: string,
  read: (x: unknown, w: string) => T,
  most: number = L.questions,
): Record<string, T> {
  const o = c.obj(v, w);
  const keys = Object.keys(o);
  if (keys.length > most) c.say(w, `has more than ${most} entries.`);
  // no inherited names: a plain object with "__proto__" as a key would change what it is
  return Object.fromEntries(
    keys.slice(0, most).flatMap((k) => (isId(k) && k !== "__proto__" ? [[k, read(o[k], `${w}.${k}`)]] : [])),
  );
}

export function readKey(
  c: Check,
  v: unknown,
  w: string,
  type: CourseQuestionRow["type"],
  options: number,
): QuestionKey {
  const o = c.obj(v, w);
  const key: QuestionKey = { explanation: c.textOrNull(o.explanation, `${w}.explanation`, LIMITS.explanation) };
  if (type === "mcq") key.correct = c.num(o.correct, `${w}.correct`, 0, options - 1);
  if (type === "msq")
    key.correct = c.list(o.correct, `${w}.correct`, options).map((x) => c.num(x, `${w}.correct`, 0, options - 1));
  if (type === "nat") {
    key.value = c.num(o.value, `${w}.value`, -Number.MAX_VALUE, Number.MAX_VALUE);
    key.tolerance = c.num(o.tolerance ?? 0, `${w}.tolerance`);
  }
  if (type === "str")
    key.accepted = c
      .list(o.accepted, `${w}.accepted`, LIMITS.accepted)
      .map((x) => c.text(x, `${w}.accepted`, LIMITS.acceptedText));
  return key;
}

export function readQuestion(c: Check, v: unknown, w: string): SharedQuestion {
  const o = c.obj(v, w);
  const type = c.one(o.type, `${w}.type`, ["mcq", "msq", "nat", "str", "code"] as const);
  const b = c.obj(o.body, `${w}.body`);
  const body: QuestionBody = {};
  if (type === "mcq" || type === "msq") {
    body.options = c
      .list(b.options, `${w}.options`, LIMITS.maxOptions)
      .map((x) => c.text(x, `${w}.options`, LIMITS.option));
    if (body.options.length < LIMITS.minOptions) c.say(`${w}.options`, "needs at least two options.");
  }
  if (type === "str") {
    body.match = c.one(b.match, `${w}.match`, ["exact", "list", "set"] as const);
    body.case_sensitive = c.bool(b.case_sensitive ?? false, `${w}.case_sensitive`);
  }
  if (type === "code") body.starter = c.textOrNull(b.starter, `${w}.starter`, LIMITS.starter);
  const marks = c.num(o.marks, `${w}.marks`, 0, 1000);
  if (marks <= 0) c.say(`${w}.marks`, "should be more than 0.");
  return {
    id: c.id(o.id, `${w}.id`),
    item_id: c.id(o.item_id, `${w}.item_id`),
    type,
    stem: c.text(o.stem, `${w}.stem`, LIMITS.text),
    marks,
    negative_marks: c.num(o.negative_marks ?? 0, `${w}.negative_marks`, 0, 1000),
    body,
    answer:
      o.answer === null || o.answer === undefined
        ? null
        : readKey(c, o.answer, `${w}.answer`, type, body.options?.length ?? 0),
    position: c.num(o.position, `${w}.position`, -1e9, 1e9),
    updated_at: c.num(o.updated_at, `${w}.updated_at`),
  };
}

export function readItem(c: Check, v: unknown, w: string): SharedItem {
  const o = c.obj(v, w);
  const kind = c.one(o.kind, `${w}.kind`, ["pdf", "video", "link", "page", "assignment"] as const);
  const item: SharedItem = {
    id: c.id(o.id, `${w}.id`),
    name: c.text(o.name, `${w}.name`, L.title),
    kind,
    topic: c.text(o.topic, `${w}.topic`, L.topic, true),
    on_date: c.date(o.on_date, `${w}.on_date`),
    note: c.textOrNull(o.note, `${w}.note`, L.note),
    url: c.url(o.url, `${w}.url`),
    from_sec: c.numOrNull(o.from_sec, `${w}.from_sec`),
    to_sec: c.numOrNull(o.to_sec, `${w}.to_sec`),
    file_hash: c.hash(o.file_hash, `${w}.file_hash`),
    file_name: c.textOrNull(o.file_name, `${w}.file_name`, 255),
    file_size: c.numOrNull(o.file_size, `${w}.file_size`),
    attachments: c.list(o.attachments ?? [], `${w}.attachments`, L.attachments).map((a, i): CourseAttachment => {
      const at = `${w}.attachments[${i}]`;
      const x = c.obj(a, at);
      return {
        kind: c.one(x.kind, `${at}.kind`, ["pdf", "link"] as const),
        name: c.text(x.name, `${at}.name`, 255),
        hash: c.hash(x.hash, `${at}.hash`),
        size: c.numOrNull(x.size, `${at}.size`),
        url: c.url(x.url, `${at}.url`),
      };
    }),
    results: c.one(o.results ?? "later", `${w}.results`, ["now", "later"] as const),
    position: c.num(o.position, `${w}.position`, -1e9, 1e9),
    shared_at: c.num(o.shared_at, `${w}.shared_at`),
    updated_at: c.num(o.updated_at, `${w}.updated_at`),
  };
  if ((kind === "video" || kind === "link") && !item.url) c.say(`${w}.url`, "is missing.");
  if (kind === "pdf" && !item.file_hash && !item.url) c.say(w, "has neither a PDF nor its address.");
  return item;
}

export function readAnchor(c: Check, v: unknown, w: string): CourseAnchor | null {
  if (v === null || v === undefined) return null;
  const o = c.obj(v, w);
  const a: CourseAnchor = {};
  if (o.file !== undefined) a.file = c.hash(o.file, `${w}.file`) ?? undefined;
  if (o.page !== undefined) a.page = c.num(o.page, `${w}.page`, 1, 100_000);
  if (o.quote !== undefined) a.quote = c.text(o.quote, `${w}.quote`, L.quote, true);
  if (o.sec !== undefined) a.sec = c.num(o.sec, `${w}.sec`);
  if (o.rects !== undefined)
    a.rects = c.list(o.rects, `${w}.rects`, 400).map((r) => {
      const x = c.list(r, `${w}.rects`, 5).map((n) => c.num(n, `${w}.rects`, 0, 100_000));
      if (x.length !== 5) c.say(`${w}.rects`, "should have five numbers each.");
      return x as [number, number, number, number, number];
    });
  return a;
}

export function readPost(c: Check, v: unknown, w: string): SharedPost {
  const o = c.obj(v, w);
  const deleted = c.numOrNull(o.deleted_at, `${w}.deleted_at`);
  return {
    id: c.id(o.id, `${w}.id`),
    item_id: c.idOrNull(o.item_id, `${w}.item_id`),
    parent_id: c.idOrNull(o.parent_id, `${w}.parent_id`),
    title: c.text(o.title ?? "", `${w}.title`, L.title, true),
    body: c.text(o.body, `${w}.body`, L.post, deleted !== null),
    author_id: c.id(o.author_id, `${w}.author_id`),
    author: c.text(o.author, `${w}.author`, L.person),
    teacher: c.bool(o.teacher ?? false, `${w}.teacher`),
    anchor: readAnchor(c, o.anchor, `${w}.anchor`),
    created_at: c.num(o.created_at, `${w}.created_at`),
    updated_at: c.num(o.updated_at, `${w}.updated_at`),
    deleted_at: deleted,
    pinned: c.bool(o.pinned ?? false, `${w}.pinned`),
    answer_id: c.idOrNull(o.answer_id, `${w}.answer_id`),
    flags_at: c.num(o.flags_at ?? 0, `${w}.flags_at`),
  };
}

export function readSubmission(c: Check, v: unknown, w: string): SharedSubmission {
  const o = c.obj(v, w);
  const item_id = c.id(o.item_id, `${w}.item_id`);
  const student_id = c.id(o.student_id, `${w}.student_id`);
  return {
    id: `${item_id}~${student_id}`,
    item_id,
    student_id,
    student: c.text(o.student, `${w}.student`, L.person),
    answers: byId(c, o.answers, `${w}.answers`, (x, at) => readAnswer(c, x, at)),
    started_at: c.num(o.started_at, `${w}.started_at`),
    submitted_at: c.num(o.submitted_at, `${w}.submitted_at`),
    updated_at: c.num(o.updated_at, `${w}.updated_at`),
  };
}

/** Right answers by question id. What type each question is shows only in the shape of its key. */
export function readKeys(c: Check, v: unknown, w: string, most: number = L.questions): Record<string, QuestionKey> {
  return byId(
    c,
    v,
    w,
    (x, at): QuestionKey => {
      const k = c.obj(x, at);
      const type = Array.isArray(k.correct)
        ? "msq"
        : k.correct !== undefined
          ? "mcq"
          : k.accepted !== undefined
            ? "str"
            : k.value !== undefined
              ? "nat"
              : "code";
      return readKey(c, x, at, type, LIMITS.maxOptions);
    },
    most,
  );
}

export function readMark(c: Check, v: unknown, w: string): SharedMark {
  const o = c.obj(v, w);
  const item_id = c.id(o.item_id, `${w}.item_id`);
  const student_id = c.id(o.student_id, `${w}.student_id`);
  return {
    submission_id: `${item_id}~${student_id}`,
    item_id,
    student_id,
    marks: byId(c, o.marks, `${w}.marks`, (x, at): QuestionMark => {
      const m = c.obj(x, at);
      return {
        marks: m.marks === null || m.marks === undefined ? null : c.num(m.marks, `${at}.marks`, -1000, 1000),
        feedback: c.textOrNull(m.feedback, `${at}.feedback`, L.comment),
      };
    }),
    feedback: c.textOrNull(o.feedback, `${w}.feedback`, L.comment),
    // what kind of question a key is for is known only where the questions are: kept as plain, checked values
    keys: o.keys === null || o.keys === undefined ? null : readKeys(c, o.keys, `${w}.keys`),
    returned_at: c.num(o.returned_at, `${w}.returned_at`),
    updated_at: c.num(o.updated_at, `${w}.updated_at`),
  };
}

export function readCard(c: Check, v: unknown, w: string): CourseCard {
  const o = c.obj(v, w);
  const code = typeof o.code === "string" && isCode(o.code) ? o.code : (c.say(`${w}.code`, "isn't five letters."), "");
  return {
    id: c.id(o.id, `${w}.id`),
    code,
    name: c.text(o.name, `${w}.name`, L.name),
    about: c.textOrNull(o.about, `${w}.about`, L.about),
    teacher: c.text(o.teacher, `${w}.teacher`, L.person),
    owner_id: c.id(o.owner_id, `${w}.owner_id`),
  };
}

function once(c: Check, ids: string[], what: string) {
  if (new Set(ids).size !== ids.length) c.say(what, "has the same id twice.");
}

// ------------------------------------------------------------------------------------------------------- whole files

/** Checks the parsed JSON of any of the three files. */
export function readCourseJson(input: unknown): { file: AnyCourseFile | null; errors: string[] } {
  const c = new Check();
  const o = isObj(input) ? input : {};
  const formats = ["orbit-course", "orbit-handin", "orbit-feedback"];
  if (!formats.includes(o.format as string))
    return { file: null, errors: ["This isn't a course file, a hand-in file or a feedback file from Orbit."] };
  if (typeof o.version !== "number" || o.version > COURSE_FILE_VERSION)
    return { file: null, errors: ["This file was made by a newer Orbit. Reload Orbit and try again."] };
  const saved_at = c.num(o.saved_at, "saved_at");
  let file: AnyCourseFile;
  if (o.format === "orbit-course") {
    const course = readCard(c, o.course, "course");
    const items = c.list(o.items, "items", L.items).map((x, i) => readItem(c, x, `items[${i}]`));
    const questions = c
      .list(o.questions, "questions", L.items * 20)
      .map((x, i) => readQuestion(c, x, `questions[${i}]`));
    const posts = c.list(o.posts ?? [], "posts", L.posts).map((x, i) => readPost(c, x, `posts[${i}]`));
    once(
      c,
      items.map((i) => i.id),
      "items",
    );
    once(
      c,
      questions.map((q) => q.id),
      "questions",
    );
    once(
      c,
      posts.map((p) => p.id),
      "posts",
    );
    const assignments = new Set(items.filter((i) => i.kind === "assignment").map((i) => i.id));
    questions.forEach((q, i) => {
      if (!assignments.has(q.item_id)) c.say(`questions[${i}]`, "belongs to no assignment in this file.");
    });
    file = {
      format: "orbit-course",
      version: 1,
      revision: c.num(o.revision, "revision"),
      saved_at,
      course,
      items,
      questions,
      posts,
    };
  } else {
    const cr = c.obj(o.course, "course");
    const st = c.obj(o.student, "student");
    const course = { id: c.id(cr.id, "course.id"), name: c.text(cr.name, "course.name", L.name) };
    const student = { id: c.id(st.id, "student.id"), name: c.text(st.name, "student.name", L.person) };
    const mine = (id: string, at: string) => {
      if (id !== student.id) c.say(at, "belongs to somebody else than the student this file is for.");
    };
    if (o.format === "orbit-handin") {
      const submissions = c
        .list(o.submissions, "submissions", L.items)
        .map((x, i) => readSubmission(c, x, `submissions[${i}]`));
      const posts = c.list(o.posts ?? [], "posts", L.posts).map((x, i) => readPost(c, x, `posts[${i}]`));
      submissions.forEach((s, i) => mine(s.student_id, `submissions[${i}]`));
      posts.forEach((p, i) => {
        mine(p.author_id, `posts[${i}]`);
        if (p.teacher) c.say(`posts[${i}]`, "says it is from the instructor.");
      });
      once(
        c,
        posts.map((p) => p.id),
        "posts",
      );
      file = { format: "orbit-handin", version: 1, saved_at, course, student, submissions, posts };
    } else {
      const marks = c.list(o.marks, "marks", L.items).map((x, i) => readMark(c, x, `marks[${i}]`));
      marks.forEach((m, i) => mine(m.student_id, `marks[${i}]`));
      file = { format: "orbit-feedback", version: 1, saved_at, course, student, marks };
    }
  }
  return c.errors.length ? { file: null, errors: c.errors } : { file, errors: [] };
}

/** The `files/` names a file's content uses: PDFs and pictures. */
export function filesUsed(f: AnyCourseFile): string[] {
  const texts: (string | null)[] = [];
  const pdfs: (string | null)[] = [];
  if (f.format === "orbit-course") {
    texts.push(f.course.about);
    for (const i of f.items) {
      texts.push(i.note);
      pdfs.push(i.file_hash, ...i.attachments.map((a) => a.hash));
    }
    for (const q of f.questions) texts.push(q.stem, ...(q.body.options ?? []), q.answer?.explanation ?? null);
  }
  if (f.format !== "orbit-feedback") for (const p of f.posts) texts.push(p.body);
  else
    for (const m of f.marks) {
      texts.push(m.feedback, ...Object.values(m.marks).map((x) => x.feedback));
      texts.push(...Object.values(m.keys ?? {}).map((k) => k.explanation));
    }
  return [...new Set([...pdfs.filter((h): h is string => !!h), ...imageHashes(texts)])];
}

const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
/** The kinds of file a course can carry. (No SVG: it can hold scripts.) */
export const carries = (mime: string) => mime in EXT;

/** What a file is called inside a zip. */
export const packName = (f: Pick<StoredFile, "hash" | "mime">) => `${f.hash}.${EXT[f.mime]}`;
/** The file such a name stands for, checked: null when it was damaged or can't be kept. */
export async function unpackFile(
  name: string,
  bytes: Uint8Array,
  hash: (b: Uint8Array) => Promise<string>,
): Promise<StoredFile | null> {
  const m = /^(h[0-9a-f]{32})\.(pdf|png|jpg|gif|webp)$/.exec(name);
  if (!m || (await hash(bytes)) !== m[1] || fileProblem(MIME[m[2]], bytes)) return null;
  return { hash: m[1], mime: MIME[m[2]], bytes };
}

/** The file as bytes to save. */
export function packCourseFile(p: Packed): Uint8Array<ArrayBuffer> {
  const json = strToU8(JSON.stringify(p.file, null, 1));
  const out: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { [`${p.file.format}.json`]: json };
  // PDFs and pictures are packed already: squeezing them again costs seconds and saves nothing
  for (const f of p.files) if (EXT[f.mime]) out[`files/${f.hash}.${EXT[f.mime]}`] = [f.bytes, { level: 0 }];
  return zipSync(out) as Uint8Array<ArrayBuffer>;
}

/** Most a course file may unpack to: stops a small file from filling the memory. */
const MAX_UNPACKED = 400 * 1024 * 1024;
const MAX_ENTRIES = 1000;

/** Reads and checks a saved file: the zip or the bare .json. `hash`: names bytes the way Orbit does (lib/images.ts). */
export async function readCourseFile(bytes: Uint8Array, hash: (b: Uint8Array) => Promise<string>): Promise<ReadFile> {
  const refuse = (...errors: string[]): ReadFile => ({ ok: false, errors });
  let text: string;
  const packed = new Map<string, Uint8Array>();
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let entries: Record<string, Uint8Array>;
    try {
      let total = 0;
      let n = 0;
      entries = unzipSync(bytes, {
        filter: (f) => {
          total += f.originalSize;
          if (++n > MAX_ENTRIES || total > MAX_UNPACKED) throw new Error("too big");
          return true;
        },
      });
    } catch (e) {
      return refuse(
        e instanceof Error && e.message === "too big"
          ? "This file is too big to open."
          : "This file is damaged. Ask for it again, or download it again.",
      );
    }
    const main = Object.keys(entries).find((k) => /^orbit-(course|handin|feedback)\.json$/.test(k));
    if (!main)
      return refuse(
        Object.keys(entries).some((k) => /\.zip$/i.test(k))
          ? "This zip holds other zips. Unpack it first, then open the ones inside."
          : "This zip isn't a course file, a hand-in file or a feedback file from Orbit.",
      );
    text = strFromU8(entries[main]);
    for (const [k, v] of Object.entries(entries)) {
      const m = /^files\/(h[0-9a-f]{32})\.(pdf|png|jpg|gif|webp)$/.exec(k);
      if (m) packed.set(`${m[1]}.${m[2]}`, v);
    }
  } else text = strFromU8(bytes);
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return refuse("This file can't be read. It should be the .zip or .json file that Orbit saved.");
  }
  const r = readCourseJson(json);
  if (!r.file) return refuse(...r.errors);
  const used = new Set(filesUsed(r.file));
  const files: StoredFile[] = [];
  for (const [name, b] of packed) {
    const [h, ext] = name.split(".");
    if (!used.has(h)) continue;
    const mime = MIME[ext];
    if ((await hash(b)) !== h) return refuse("One of the files inside was changed or damaged, so nothing was saved.");
    const problem = fileProblem(mime, b);
    if (problem) return refuse(problem);
    files.push({ hash: h, mime, bytes: b });
  }
  return { ok: true, file: r.file, files };
}

/** Why a file can't be kept, or null. */
export function fileProblem(mime: string, b: Uint8Array): string | null {
  if (!carries(mime)) return "That kind of file can't be used here.";
  if (mime === "application/pdf") {
    if (b.byteLength > MAX_PDF_BYTES)
      return `That PDF is larger than ${MAX_PDF_BYTES / 1024 / 1024} MB. Save a smaller copy, or add it by its web address.`;
    if (!isPdf(b)) return "That file isn't a PDF, or it is damaged.";
  } else if (b.byteLength > MAX_IMAGE_BYTES) return "A picture is larger than 5 MB.";
  return null;
}

/** "Deep Learning!" → "deep-learning". */
export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "course";
