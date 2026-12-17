"use client";
// /chat: talk directly to a local AI agent (Claude, Antigravity, OpenAI-compatible, or Ollama).

import { Suspense } from "react";
import { Page } from "@/components/app/Page";
import { AgentChat } from "@/components/chat/AgentChat";

export default function ChatPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <AgentChat />
      </Suspense>
    </Page>
  );
}
