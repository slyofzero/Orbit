// Browser client for talking to a configured local agent over localhost.

import {
  DEFAULT_BRIDGE_URL,
  DEFAULT_OLLAMA_URL,
  DEFAULT_OPENAI_URL,
  type AgentConfig,
  type AgentConnectorKind,
  type AgentMessage,
} from "@/lib/agent/types";
import {
  buildChatRequest,
  buildHealthRequest,
  parseChatJson,
  parseStreamLine,
  validateAgentUrl,
} from "@/lib/agent/validate";

export interface DetectedServer {
  connector: AgentConnectorKind;
  url: string;
  label: string;
  detail: string;
  model?: string;
}

/** Probes standard localhost ports (Ollama, LM Studio/OpenAI, Orbit Bridge) with a short timeout. */
export async function detectLocalServers(token = ""): Promise<DetectedServer[]> {
  const probe = async (connector: AgentConnectorKind, url: string, label: string): Promise<DetectedServer | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    try {
      const res = await pingAgent({ enabled: true, connector, target: "claude", url, token, model: "" }, ctrl.signal);
      if (!res.ok) return null;
      return {
        connector,
        url,
        label,
        detail: res.message,
        model: res.models?.[0],
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const results = await Promise.all([
    probe("bridge", DEFAULT_BRIDGE_URL, "Orbit Local Bridge"),
    probe("ollama", DEFAULT_OLLAMA_URL, "Ollama"),
    probe("openai", DEFAULT_OPENAI_URL, "OpenAI-compatible (LM Studio)"),
  ]);
  return results.filter((r): r is DetectedServer => r !== null);
}

export interface HealthResult {
  ok: boolean;
  message: string;
  agents?: { claude?: boolean; antigravity?: boolean };
  models?: string[];
}

export async function pingAgent(config: AgentConfig, signal?: AbortSignal): Promise<HealthResult> {
  const checked = validateAgentUrl(config.url);
  if (checked.error) return { ok: false, message: checked.error };

  const { endpoint, headers } = buildHealthRequest(config);
  try {
    const res = await fetch(endpoint, { method: "GET", headers, signal });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: `Authentication failed (${res.status}). Check your bearer token.` };
      }
      return { ok: false, message: `Endpoint returned HTTP ${res.status}.` };
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (config.connector === "bridge") {
      const agents = (data.agents as { claude?: boolean; antigravity?: boolean } | undefined) ?? {};
      const readyList = [agents.claude && "Claude", agents.antigravity && "Antigravity"].filter(Boolean);
      return {
        ok: true,
        agents,
        message: readyList.length
          ? `Connected to Orbit bridge (${readyList.join(", ")} available).`
          : "Connected to Orbit bridge (no CLI found in PATH yet).",
      };
    }
    if (config.connector === "ollama") {
      const models = Array.isArray(data.models)
        ? (data.models as { name?: string }[]).map((m) => m.name).filter((n): n is string => Boolean(n))
        : [];
      return {
        ok: true,
        models,
        message: models.length ? `Connected to Ollama (${models.length} models).` : "Connected to Ollama.",
      };
    }
    const models = Array.isArray(data.data)
      ? (data.data as { id?: string }[]).map((m) => m.id).filter((n): n is string => Boolean(n))
      : [];
    return {
      ok: true,
      models,
      message: models.length ? `Connected (${models.length} models).` : "Connected to OpenAI-compatible endpoint.",
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, message: "Connection check cancelled." };
    }
    return {
      ok: false,
      message: `Could not reach ${endpoint}. Make sure your local agent or bridge is running.`,
    };
  }
}

export async function sendChatMessage(
  config: AgentConfig,
  messages: Pick<AgentMessage, "role" | "content">[],
  opts: { onDelta?: (text: string) => void; signal?: AbortSignal } = {},
): Promise<string> {
  const checked = validateAgentUrl(config.url);
  if (checked.error) throw new Error(checked.error);

  const { endpoint, headers, body } = buildChatRequest(config, messages);
  const res = await fetch(endpoint, { method: "POST", headers, body, signal: opts.signal });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let detail = errText;
    try {
      const parsed = JSON.parse(errText) as { error?: string | { message?: string } };
      if (typeof parsed.error === "string") detail = parsed.error;
      else if (parsed.error?.message) detail = parsed.error.message;
    } catch {
      // plain text error
    }
    throw new Error(detail ? `HTTP ${res.status}: ${detail}` : `Endpoint returned HTTP ${res.status}.`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json") && !contentType.includes("ndjson")) {
    const data = await res.json();
    const reply = parseChatJson(config.connector, data);
    if (reply) opts.onDelta?.(reply);
    return reply;
  }

  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const parsed = parseStreamLine(config.connector, line);
      if (parsed.error) throw new Error(parsed.error);
      if (parsed.delta) {
        full += parsed.delta;
        opts.onDelta?.(full);
      }
      if (parsed.done) return full;
    }
  }

  if (buffer.trim()) {
    const parsed = parseStreamLine(config.connector, buffer);
    if (parsed.error) throw new Error(parsed.error);
    if (parsed.delta) {
      full += parsed.delta;
      opts.onDelta?.(full);
    }
  }

  return full;
}
