"use client";
// Lets a screen switch on the Edit, Fix with AI and Suspend buttons of every question under it.
// A screen wraps its questions in <EditQuestionHost> (components/manage/EditQuestionHost.tsx);
// mock exams and reviews stay without it. `useEditQuestion()` still returns only `edit` (or null) for other screens.

import { createContext, useContext } from "react";

export type QuestionTools = {
  edit: (id: string) => void;
  fix: (id: string) => void;
  suspend: (id: string) => void;
};

/** Opens the editor, Fix with AI or Suspend dialog for the question with this id; null = none on this screen. */
export const EditQuestionContext = createContext<QuestionTools | null>(null);

export const useQuestionTools = () => useContext(EditQuestionContext);

export const useEditQuestion = (): ((id: string) => void) | null => useContext(EditQuestionContext)?.edit ?? null;
