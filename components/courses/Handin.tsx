"use client";
// Handing in without the internet: everything the student finished and wrote, in one file for the instructor. Saving
// it is not the same as handing it in, and the words here never say it is.

import { useState } from "react";
import { Button, Callout, Dialog, Text, useToast } from "@/components/ui";
import { IconDownload } from "@/components/icons";
import { useCourseQuery, useCourses } from "@/components/courses/CoursesProvider";
import { packCourseFile, slug } from "@/lib/courses/file";
import { postVersion, type Sent } from "@/lib/courses/logic";
import { plural } from "@/lib/courses/words";
import { downloadBlob } from "@/lib/download";

export function useHandin(course: string) {
  const { api } = useCourses();
  const toast = useToast();
  return async () => {
    try {
      const h = await api.call("buildHandin", { course });
      const name = `${slug(h.file.course.name)}-handin-${slug(h.file.student.name)}.zip`;
      downloadBlob(name, new Blob([packCourseFile(h)], { type: "application/zip" }));
      await api.call("markSent", {
        submissions: h.file.submissions.map((x): Sent => [x.id, x.updated_at]),
        posts: h.file.posts.map(postVersion),
      });
      toast(`Saved ${name}. It isn't handed in until you send that file to your instructor.`);
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "The file couldn't be saved.", "error");
      return false;
    }
  };
}

export function HandinButton({ course, variant = "primary" }: { course: string; variant?: "primary" | "soft" }) {
  const [open, setOpen] = useState(false);
  const save = useHandin(course);
  const { data } = useCourseQuery("outbox", { course });
  const work = data?.submissions.length ?? 0;
  const posts = data?.posts.length ?? 0;
  const fresh = [
    work ? plural(work, "finished assignment", "finished assignments") : "",
    posts ? plural(posts, "post", "posts") : "",
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <>
      <Button variant={fresh ? variant : "soft"} icon={<IconDownload />} onClick={() => setOpen(true)}>
        Hand in
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Hand in your work"
        footer={
          <>
            <Button variant="soft" onClick={() => setOpen(false)}>
              Not now
            </Button>
            <Button
              variant="primary"
              icon={<IconDownload />}
              onClick={async () => {
                if (await save()) setOpen(false);
              }}
            >
              Save the hand-in file
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Text block>
            {
              "1. Save the file. It holds every assignment you finished and everything you posted in this course.\n2. **Send it to your instructor**, the way you usually send them things.\n3. They open it in their Orbit. Your marks come back as a file too: open that one here."
            }
          </Text>
          <Text>{fresh ? `New since the last file: ${fresh}.` : "Nothing is new since the last file you saved."}</Text>
          <Callout tone="info">
            Your private notes and highlights are never in the file. Sending it twice does no harm.
          </Callout>
        </div>
      </Dialog>
    </>
  );
}
