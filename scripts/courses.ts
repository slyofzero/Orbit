// Writes public/courses/index.json, the list of courses published with the site (lib/courses/shelf.ts), so students can
// open one with its five letters. Put the file that Share → Save the course file made in public/courses/ first, then:
// bun run courses
// A file that can't be opened stops the run and nothing is written.
//
// 🔴 Everything in public/ is public, and stays in the history of the repository: publish only what anybody may read.
// Answers that students see right away are in the file, and so are the names and posts of the class's discussion.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCourseFile } from "@/lib/courses/file";
import type { ShelfCourse } from "@/lib/courses/shelf";
import { hashImage } from "@/lib/images";

const FOLDER = join(import.meta.dir, "..", "public", "courses");
const errors: string[] = [];
const courses: ShelfCourse[] = [];
const names = readdirSync(FOLDER)
  .filter((f) => /\.(zip|json)$/.test(f) && f !== "index.json")
  .sort();
for (const file of names) {
  if (!/^[A-Za-z0-9._-]+$/.test(file)) {
    errors.push(`${file}: use only letters, digits, dots and dashes in the name.`);
    continue;
  }
  const r = await readCourseFile(new Uint8Array(readFileSync(join(FOLDER, file))), hashImage);
  if (!r.ok) errors.push(...r.errors.map((e) => `${file}: ${e}`));
  else if (r.file.format !== "orbit-course")
    errors.push(`${file}: this is a hand-in or feedback file. Never publish it.`);
  else {
    const { id, code, name, teacher, about } = r.file.course;
    const twice = courses.find((c) => c.code === code || c.id === id);
    if (twice) errors.push(`${file}: is the same course as ${twice.file}, or has the same code. Keep the newer one.`);
    courses.push({ id, code, name, teacher, about, file, revision: r.file.revision });
    if (r.file.posts.length)
      console.log(`note   ${file}: holds ${r.file.posts.length} posts with their writers' names.`);
    if (r.file.questions.some((q) => q.answer)) console.log(`note   ${file}: holds right answers anybody can read.`);
  }
}
if (errors.length) {
  for (const e of errors) console.log("ERROR  " + e);
  console.log("\nNothing was written. Fix the files above and run it again.");
  process.exit(1);
}
writeFileSync(join(FOLDER, "index.json"), JSON.stringify({ courses }, null, 2) + "\n");
for (const c of courses) console.log(`${c.code}  ${c.file}  ${c.name}`);
console.log(`\npublic/courses/index.json: ${courses.length} courses.`);
