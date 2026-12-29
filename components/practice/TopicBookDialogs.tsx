"use client";
// Lazy-loaded dialogs opened from inside the Practice shelf's open book: Add a question and Edit with JSON.

import { QuestionEditDialog } from "@/components/manage/QuestionEditDialog";
import { QuestionEditor } from "@/components/manage/QuestionEditor";
import { useQuery } from "@/lib/db/client";

export function AddQuestionDialog({ onClose }: { onClose: () => void }) {
  const { data } = useQuery("manage.overview");
  if (!data) return null;
  return <QuestionEditor overview={data} id={null} onClose={onClose} onSaved={() => {}} />;
}

export function EditTopicJsonDialog({ topicId, onClose }: { topicId: string; onClose: () => void }) {
  return <QuestionEditDialog bank="practice" initial={[topicId]} onClose={onClose} />;
}
