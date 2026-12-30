"use client";
// What a practice screen gives its question cards: the calculator toggle and where each topic belongs
// (`practice.places`: subject + topic name) so the card's foot can show them without passing props down every type.

import { createContext, useContext } from "react";

export type QuestionSessionContextValue = {
  calculator: { open: boolean; toggle: () => void } | null;
  reviewed?: ((questionId: string) => { done: boolean; toggle: () => void } | null) | null;
  place: (topicId: string) => { subject: string; topic: string } | null;
};

const QuestionSessionContext = createContext<QuestionSessionContextValue>({
  calculator: null,
  reviewed: null,
  place: () => null,
});

export const QuestionSessionProvider = QuestionSessionContext.Provider;

export const useQuestionSession = () => useContext(QuestionSessionContext);
