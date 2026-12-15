// Pure validation, request building, and response/stream parsing for local agent connectors.

import { defaultUrlFor, type AgentConfig, type AgentConnectorKind, type AgentMessage } from "@/lib/agent/types";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Validates that a local agent URL is http(s) pointing strictly to loopback (localhost / 127.0.0.1 / ::1). */
export function validateAgentUrl(raw: string): { url: string | null; error: string | null } {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return { url: "", error: null };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: null, error: "Enter a valid URL such as http://127.0.0.1:47821." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { url: null, error: "Only http:// or https:// URLs are supported." };
  }
  if (!LOCAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      url: null,
      error: "For security, Orbit only connects to local addresses (127.0.0.1, localhost, or [::1]).",
    };
  }
  return { url: trimmed, error: null };
}

/** Resolves the effective base URL from config (falling back to the connector default). */
export function resolveAgentUrl(config: Pick<AgentConfig, "connector" | "url">): string {
  const cleaned = config.url.trim().replace(/\/+$/, "");
  return cleaned || defaultUrlFor(config.connector);
}

/** Builds the health-check URL and headers for a given connector. */
export function buildHealthRequest(config: AgentConfig): { endpoint: string; headers: Record<string, string> } {
  const base = resolveAgentUrl(config);
  const headers: Record<string, string> = {};
  if (config.token.trim()) headers["Authorization"] = `Bearer ${config.token.trim()}`;

  if (config.connector === "openai") {
    const endpoint = base.endsWith("/v1") ? `${base}/models` : `${base}/v1/models`;
    return { endpoint, headers };
  }
  if (config.connector === "ollama") {
    return { endpoint: `${base}/api/tags`, headers };
  }
  return { endpoint: `${base}/health`, headers };
}

/** Builds the chat completion request (endpoint, headers, JSON body) for a given connector. */
export function buildChatRequest(
  config: AgentConfig,
  messages: Pick<AgentMessage, "role" | "content">[],
): { endpoint: string; headers: Record<string, string>; body: string } {
  const base = resolveAgentUrl(config);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.token.trim()) headers["Authorization"] = `Bearer ${config.token.trim()}`;

  const wireMessages = messages.map((m) => ({ role: m.role, content: m.content }));

  if (config.connector === "openai") {
    const endpoint = base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
    return {
      endpoint,
      headers,
      body: JSON.stringify({
        model: config.model.trim() || "local-model",
        messages: wireMessages,
        stream: true,
      }),
    };
  }

  if (config.connector === "ollama") {
    return {
      endpoint: `${base}/api/chat`,
      headers,
      body: JSON.stringify({
        model: config.model.trim() || "llama3.2",
        messages: wireMessages,
        stream: true,
      }),
    };
  }

  // Orbit local bridge (Claude / Antigravity)
  return {
    endpoint: `${base}/chat`,
    headers,
    body: JSON.stringify({
      agent: config.target === "antigravity" ? "antigravity" : "claude",
      messages: wireMessages,
      ...(config.model.trim() ? { model: config.model.trim() } : {}),
    }),
  };
}

/** Parses one streamed line (SSE `data: ...` or NDJSON) into a text delta or done signal. */
export function parseStreamLine(
  connector: AgentConnectorKind,
  rawLine: string,
): { delta?: string; done?: boolean; error?: string } {
  const line = rawLine.trim();
  if (!line) return {};

  if (connector === "ollama") {
    try {
      const obj = JSON.parse(line) as { message?: { content?: string }; done?: boolean; error?: string };
      if (obj.error) return { error: obj.error };
      return { delta: obj.message?.content ?? "", done: Boolean(obj.done) };
    } catch {
      return {};
    }
  }

  // SSE format for both "bridge" and "openai"
  if (!line.startsWith("data:")) return {};
  const payload = line.slice(5).trim();
  if (!payload) return {};
  if (payload === "[DONE]") return { done: true };

  try {
    const obj = JSON.parse(payload) as {
      delta?: string;
      error?: string | { message?: string };
      choices?: { delta?: { content?: string }; message?: { content?: string } }[];
    };
    if (obj.error) {
      return { error: typeof obj.error === "string" ? obj.error : (obj.error.message ?? "Agent error") };
    }
    if (connector === "bridge") {
      return { delta: obj.delta ?? "" };
    }
    const content = obj.choices?.[0]?.delta?.content ?? obj.choices?.[0]?.message?.content ?? "";
    return { delta: content };
  } catch {
    return {};
  }
}

/** Parses a non-streaming JSON response from any supported connector. */
export function parseChatJson(connector: AgentConnectorKind, data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const obj = data as Record<string, unknown>;
  if (connector === "bridge") {
    return typeof obj.reply === "string" ? obj.reply : typeof obj.content === "string" ? obj.content : "";
  }
  if (connector === "ollama") {
    const msg = obj.message as { content?: unknown } | undefined;
    return typeof msg?.content === "string" ? msg.content : "";
  }
  const choices = obj.choices as { message?: { content?: unknown } }[] | undefined;
  const content = choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}
