"use client";
// Reusable "Send to <Agent>" button that sits beside CopyButton in Orbit's AI prompt dialogs.
// Hidden when Local Agent is off so it never adds clutter for users who copy-paste manually.

import { useState } from "react";
import { IconPlug } from "@/components/icons";
import { Button, useToast } from "@/components/ui";
import { agentConfigFromSettings, agentDisplayName, sendChatMessage } from "@/lib/agent";
import { useQuery } from "@/lib/db/client";

export function SendToAgentButton({
  prompt,
  onReply,
  disabled,
}: {
  prompt: string | (() => string);
  onReply: (reply: string) => void;
  disabled?: boolean;
}) {
  const settings = useQuery("settings.all").data;
  const toast = useToast();
  const [sending, setSending] = useState(false);

  if (!settings || settings.agent_enabled !== "on") return null;

  const config = agentConfigFromSettings(settings);
  const label = agentDisplayName(config);

  const run = async () => {
    setSending(true);
    try {
      const text = typeof prompt === "function" ? prompt() : prompt;
      const reply = await sendChatMessage(config, [{ role: "user", content: text }]);
      if (!reply.trim()) {
        toast(`${label} returned an empty reply.`, "error");
        return;
      }
      onReply(reply);
      toast(`Received reply from ${label}.`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : `Failed to reach ${label}.`, "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <Button variant="soft" icon={<IconPlug />} loading={sending} disabled={disabled} onClick={() => void run()}>
      {`Send to ${label}`}
    </Button>
  );
}
