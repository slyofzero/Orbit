"use client";
// Opening files from Orbit's Courses, whatever they are: a course (a student adds or updates it), hand-in files (the
// instructor takes in as many as there are) or feedback (the student gets their marks). Every file is checked fully
// before anything is saved (lib/courses/file.ts); a file that fails says why, and the others still open.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Dialog, FileInput, Text, useToast } from "@/components/ui";
import { useCourses } from "@/components/courses/CoursesProvider";
import { readCourseFile } from "@/lib/courses/file";
import { hashImage } from "@/lib/images";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import type { CoursesApi } from "@/lib/courses/sync";

export interface Opened {
  name: string; // the file's
  ok: boolean;
  text: string;
  go?: string; // where to look at it
}

export async function openCourseBytes(api: CoursesApi, name: string, bytes: Uint8Array): Promise<Opened> {
  const r = await readCourseFile(bytes, hashImage);
  if (!r.ok) return { name, ok: false, text: r.errors.slice(0, 3).join(" ") };
  try {
    if (r.file.format === "orbit-course") {
      const a = await api.call("applyCourse", { file: r.file, files: r.files });
      const more = [
        a.newItems ? plural(a.newItems, "new thing", "new things") : "",
        a.newPosts ? plural(a.newPosts, "new post", "new posts") : "",
      ]
        .filter(Boolean)
        .join(" and ");
      if (a.status === "own")
        return {
          name,
          ok: true,
          text: `"${a.name}" is your own course, so there is nothing to add.`,
          go: to.content(a.course),
        };
      const text = {
        new: `Added "${a.name}".`,
        updated: `Updated "${a.name}"${more ? `: ${more}` : ""}. Your answers, notes and posts are still there.`,
        same: `You already have this version of "${a.name}".`,
        older: `You have a newer version of "${a.name}", so it stays as it is${a.newPosts ? ` (${more} added)` : ""}.`,
      }[a.status];
      return { name, ok: true, text, go: to.week(a.course) };
    }
    if (r.file.format === "orbit-handin") {
      const c = await api.call("course", { course: r.file.course.id });
      if (c?.role !== "teach")
        return {
          name,
          ok: false,
          text: `This is ${r.file.student.name}'s work for "${r.file.course.name}". Only that course's instructor can open it.`,
        };
      for (const f of r.files) await api.call("putFile", f);
      const h = await api.call("applyHandin", { course: c.id, file: r.file });
      const parts = [
        h.newWork ? plural(h.newWork, "assignment", "assignments") : "",
        h.updatedWork ? plural(h.updatedWork, "changed assignment", "changed assignments") : "",
        h.newPosts ? plural(h.newPosts, "post", "posts") : "",
      ].filter(Boolean);
      return {
        name,
        ok: true,
        text: `${h.student}: ${parts.length ? parts.join(", ") : "nothing new, this was opened before"}.`,
        go: to.work(c.id),
      };
    }
    for (const f of r.files) await api.call("putFile", f);
    const f = await api.call("applyFeedback", { file: r.file });
    return {
      name,
      ok: true,
      text: f.marks
        ? `${plural(f.marks, "marked assignment", "marked assignments")} in "${f.name}".`
        : `You already have this feedback for "${f.name}".`,
      go: to.assignments(f.course),
    };
  } catch (e) {
    return { name, ok: false, text: e instanceof Error ? e.message : "This file couldn't be opened." };
  }
}

/** The drop zone and what came of each file. */
export function OpenFiles({
  title = "Drop a course file here",
  description = "The .zip or .json file your instructor sent you. Feedback files open here too.",
  multiple = false,
  onOpened,
}: {
  title?: string;
  description?: string;
  multiple?: boolean;
  /** one good file and somewhere to go: called instead of showing the list */
  onOpened?: (o: Opened) => void;
}) {
  const { api } = useCourses();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Opened[]>([]);
  const open = async (files: File[]) => {
    if (!files.length || busy) return;
    setBusy(true);
    const out: Opened[] = [];
    for (const f of files) {
      out.push(await openCourseBytes(api, f.name, new Uint8Array(await f.arrayBuffer())));
      setDone([...out]);
    }
    setBusy(false);
    if (out.length === 1 && out[0].ok && onOpened) onOpened(out[0]);
  };
  return (
    <div className="grid gap-3" aria-busy={busy}>
      <FileInput
        files={[]}
        onChange={(f) => void open(f)}
        multiple={multiple}
        accept=".zip,.json"
        title={busy ? "Opening…" : title}
        description={description}
      />
      {done.length > 0 && !(done.length === 1 && done[0].ok && onOpened) && (
        <div aria-live="polite" className="grid gap-2">
          {done.map((d, i) => (
            <Callout
              key={i}
              tone={d.ok ? "success" : "warn"}
              compact
              title={d.ok ? undefined : `${d.name} wasn't opened.`}
            >
              {d.text}
            </Callout>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Open a file" as a button with a dialog, for pages that aren't about files. */
export function OpenFileButton({ label = "Open a file", size = "md" }: { label?: string; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <>
      <Button variant="soft" size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Open a course file">
        {open && (
          <OpenFiles
            onOpened={(o) => {
              setOpen(false);
              toast(o.text);
              if (o.go) router.push(o.go);
            }}
          />
        )}
        <Text variant="hint" className="mt-3">
          Opening a newer version of a course you already have updates it. Your own work stays.
        </Text>
      </Dialog>
    </>
  );
}
