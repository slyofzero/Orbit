"use client";
// Returning marks without the internet: one feedback file per student. Several at once come in one zip, with a file
// for each student in it, because nobody should get somebody else's marks.

import { useState } from "react";
import { zipSync } from "fflate";
import { Button, useToast } from "@/components/ui";
import { IconDownload } from "@/components/icons";
import { useCourses } from "@/components/courses/CoursesProvider";
import { packCourseFile, slug } from "@/lib/courses/file";
import type { Sent } from "@/lib/courses/logic";
import { downloadBlob } from "@/lib/download";

export function FeedbackButton({
  course,
  students,
  label,
  size = "md",
  variant = "primary",
}: {
  course: string;
  students?: string[]; // left out = everybody with returned marks
  label: string;
  size?: "sm" | "md";
  variant?: "primary" | "soft";
}) {
  const { api } = useCourses();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const all = await api.call("buildFeedback", { course, students });
      if (!all.length) return toast("Nothing is returned yet: mark the work, then return it.", "error");
      const packed = all.map((f, i) => ({
        name: `${slug(f.file.course.name)}-feedback-${slug(f.file.student.name)}${all.length > 1 ? `-${i + 1}` : ""}.zip`,
        bytes: packCourseFile(f),
      }));
      if (packed.length === 1) downloadBlob(packed[0].name, new Blob([packed[0].bytes], { type: "application/zip" }));
      else {
        const outer = zipSync(Object.fromEntries(packed.map((p) => [p.name, [p.bytes, { level: 0 }]])));
        downloadBlob(
          `${slug(all[0].file.course.name)}-feedback-all.zip`,
          new Blob([outer as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
        );
      }
      await api.call("markSent", {
        marks: all.flatMap((f) => f.file.marks.map((m): Sent => [m.submission_id, m.updated_at])),
      });
      toast(
        packed.length === 1
          ? `Saved. Send ${packed[0].name} to ${all[0].file.student.name}, and to nobody else.`
          : `Saved ${packed.length} feedback files in one zip. Unpack it and send each student their own.`,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "The files couldn't be saved.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant={variant} size={size} icon={<IconDownload />} loading={busy} onClick={() => void save()}>
      {label}
    </Button>
  );
}
