"use client";
// Basic chat interface for talking to a configured local AI agent (Claude, Antigravity, OpenAI-compatible, or Ollama).

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { IconArrowRight, IconPlug, IconRefresh, IconTrash } from "@/components/icons";
import {
  Button,
  Callout,
  Card,
  CopyButton,
  Dropdown,
  EmptyState,
  Heading,
  Loading,
  Pill,
  Rich,
  Spinner,
  Text,
  TextArea,
  useToast,
} from "@/components/ui";
import {
  AGENT_PRESETS,
  agentConfigFromSettings,
  agentDisplayName,
  pingAgent,
  presetForConfig,
  resolveAgentUrl,
  sendChatMessage,
  type AgentMessage,
  type AgentPresetId,
} from "@/lib/agent";
import { dbCall, useQuery } from "@/lib/db/client";

const PRESET_OPTIONS = AGENT_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
  description: p.description,
}));

const STARTERS = [
  "Help me break down a tough topic into a 30-minute study plan.",
  "Quiz me with 3 short conceptual questions and wait for my answers.",
  "Summarize the key tradeoffs I should watch out for when solving practice problems.",
];

let nextId = 1;
const uid = () => `msg-${Date.now()}-${nextId++}`;

export function AgentChat() {
  const settings = useQuery("settings.all").data;
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const pairedRef = useRef(false);

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, streaming]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  // One-click pairing from `bun run agent:bridge:open` (?pair=<token>&agent=claude|antigravity)
  const pairToken = params.get("pair");
  const pairAgent = params.get("agent");
  useEffect(() => {
    if (!pairToken || !settings || pairedRef.current) return;
    pairedRef.current = true;
    const target = pairAgent === "antigravity" ? "antigravity" : "claude";
    void (async () => {
      const res = await dbCall("settings.setMany", {
        values: {
          agent_enabled: "on",
          agent_connector: "bridge",
          agent_target: target,
          agent_token: pairToken,
        },
      });
      router.replace("/chat");
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      toast("Paired with Orbit's local bridge.", "success");
      const health = await pingAgent({
        enabled: true,
        connector: "bridge",
        target,
        url: settings.agent_url,
        token: pairToken,
        model: settings.agent_model,
      });
      setStatus({ ok: health.ok, message: health.message });
    })();
  }, [pairToken, pairAgent, settings, router, toast]);

  if (!settings) return <Loading label="Opening agent chat…" />;

  const config = agentConfigFromSettings(settings);
  const activePreset = presetForConfig(config.connector, config.target);
  const activeLabel = agentDisplayName(config);
  const endpointUrl = resolveAgentUrl(config);

  const switchPreset = async (id: AgentPresetId) => {
    const preset = AGENT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setStatus(null);
    const res = await dbCall("settings.setMany", {
      values: {
        agent_connector: preset.connector,
        agent_target: preset.target,
      },
    });
    if (!res.ok) toast(res.error, "error");
  };

  const enableAgent = async () => {
    const res = await dbCall("settings.set", { key: "agent_enabled", value: "on" });
    if (!res.ok) toast(res.error, "error");
    else toast("Local agent enabled.", "success");
  };

  const checkHealth = async () => {
    setChecking(true);
    try {
      const res = await pingAgent(config);
      setStatus({ ok: res.ok, message: res.message });
    } finally {
      setChecking(false);
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const send = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || streaming) return;

    const userMsg: AgentMessage = {
      id: uid(),
      role: "user",
      content,
      createdAt: Date.now(),
    };
    const assistantId = uid();
    const assistantPlaceholder: AgentMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      agentLabel: activeLabel,
    };

    const history = [...messages.filter((m) => !m.error), userMsg];
    setMessages([...messages, userMsg, assistantPlaceholder]);
    if (!textOverride) setDraft("");
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const reply = await sendChatMessage(config, history, {
        signal: ctrl.signal,
        onDelta: (partial) => {
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m)));
        },
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: reply || "(No text returned by the agent.)" } : m)),
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId && !m.content ? { ...m, content: "*Stopped.*", error: true } : m)),
        );
      } else {
        const msg = err instanceof Error ? err.message : "Failed to reach local agent.";
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content: msg, error: true } : m)));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-4xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Heading level={1}>Agent chat</Heading>
          <Pill tone={status?.ok ? "green" : config.enabled ? "accent" : "neutral"}>
            <IconPlug className="size-3.5" />
            {activeLabel}
          </Pill>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56 max-[560px]:w-full">
            <Dropdown
              label="Agent connector"
              value={activePreset}
              options={PRESET_OPTIONS}
              onChange={(v) => void switchPreset(v)}
              shape="box"
            />
          </div>
          <Button
            variant="subtle"
            shape="box"
            onClick={() => void checkHealth()}
            loading={checking}
            icon={<IconRefresh />}
          >
            Test
          </Button>
          {messages.length > 0 && (
            <Button
              variant="subtle"
              shape="box"
              onClick={() => {
                stop();
                setMessages([]);
              }}
              icon={<IconTrash />}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {!config.enabled && (
        <Callout tone="info" title="Local agent is currently off">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text variant="small">
              {`Turn on **Local agent** (or configure your endpoint URL & bearer token in **Settings → Local Agent** via \`Ctrl+,\`). Current target: \`${endpointUrl}\`.`}
            </Text>
            <Button variant="primary" size="sm" onClick={() => void enableAgent()}>
              Enable
            </Button>
          </div>
        </Callout>
      )}

      {status && <Callout tone={status.ok ? "success" : "warn"}>{status.message}</Callout>}

      {/* Conversation */}
      <div className="flex flex-1 flex-col gap-3">
        {messages.length === 0 ? (
          <Card className="flex flex-1 flex-col items-center justify-center gap-5 p-6">
            <EmptyState icon={<IconPlug className="size-7" />} title={`Ready to talk to ${activeLabel}`}>
              {`Messages are sent directly from your browser to \`${endpointUrl}\`. Make sure your local bridge or model server is running.`}
            </EmptyState>
            <div className="flex flex-wrap justify-center gap-2">
              {STARTERS.map((prompt) => (
                <Button
                  key={prompt}
                  variant="subtle"
                  size="sm"
                  onClick={() => void send(prompt)}
                  disabled={!config.enabled}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl border border-accent/25 bg-accent-soft/70 px-4 py-3 text-ink">
                    <Rich block text={m.content} />
                  </div>
                </div>
              ) : m.error ? (
                <Callout key={m.id} tone="warn" title={m.agentLabel ?? activeLabel}>
                  {m.content}
                </Callout>
              ) : (
                <Card key={m.id} className="p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Text variant="caption">{m.agentLabel ?? activeLabel}</Text>
                    {m.content && <CopyButton text={m.content} hint="Copy reply" />}
                  </div>
                  {m.content ? (
                    <Rich block text={m.content} />
                  ) : (
                    <div className="flex items-center gap-2 py-1 text-gray">
                      <Spinner label="Thinking…" />
                    </div>
                  )}
                </Card>
              ),
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <Card className="sticky bottom-4 p-3 shadow-lg">
        <div className="flex flex-col gap-2.5">
          <TextArea
            aria-label="Message"
            placeholder={
              config.enabled
                ? `Message ${activeLabel}… (Enter to send, Shift+Enter for a new line)`
                : "Enable Local Agent above to start chatting…"
            }
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={!config.enabled}
          />
          <div className="flex items-center justify-between gap-2">
            <Text variant="hint">Connected to `{endpointUrl}` · `Ctrl+,` for Settings</Text>
            {streaming ? (
              <Button variant="danger" size="sm" onClick={stop}>
                Stop
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                iconAfter={<IconArrowRight />}
                onClick={() => void send()}
                disabled={!config.enabled || !draft.trim()}
              >
                Send
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
