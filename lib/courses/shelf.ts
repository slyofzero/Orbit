// Course files published with the site itself (public/courses/): anybody with the course's five letters gets the file
// from there, with no account and no server. The list is public/courses/index.json, made by `bun run courses`
// (scripts/courses.ts). Everything there is public, answers included when the instructor lets students see them.

import { isCode, isId } from "@/lib/courses/rules";

export interface ShelfCourse {
  id: string;
  code: string;
  name: string;
  teacher: string;
  about: string | null;
  file: string; // its name in public/courses/
  revision: number;
}

export function readShelf(json: unknown): ShelfCourse[] {
  const list = (json as { courses?: unknown } | null)?.courses;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (c): c is ShelfCourse =>
      !!c &&
      isId(c.id) &&
      typeof c.code === "string" &&
      isCode(c.code) &&
      typeof c.name === "string" &&
      typeof c.teacher === "string" &&
      typeof c.file === "string" &&
      /^[A-Za-z0-9._-]+\.(zip|json)$/.test(c.file) &&
      typeof c.revision === "number",
  );
}

export async function shelfCourse(code: string): Promise<ShelfCourse | null> {
  const r = await fetch("/courses/index.json", { cache: "no-cache" });
  if (!r.ok) return null;
  return readShelf(await r.json()).find((c) => c.code === code) ?? null;
}
export async function shelfFile(c: ShelfCourse): Promise<Uint8Array> {
  const r = await fetch(`/courses/${c.file}`, { cache: "no-cache" });
  if (!r.ok) throw new Error("The course file isn't there any more. Ask your instructor for a new link.");
  return new Uint8Array(await r.arrayBuffer());
}
