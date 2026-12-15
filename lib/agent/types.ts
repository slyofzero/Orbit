// Types and presets for Orbit's local agent connectors (issue #173).
// All traffic stays between the browser and localhost / 127.0.0.1 / [::1].

export type AgentConnectorKind = "bridge" | "openai" | "ollama";
export type AgentTarget = "claude" | "antigravity" | "custom";

export type AgentPresetId = "claude" | "antigravity" | "openai" | "ollama";

export interface AgentConfig {
  enabled: boolean;
  connector: AgentConnectorKind;
  target: AgentTarget;
  url: string;
  token: string;
  model: string;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  agentLabel?: string;
  error?: boolean;
}

export interface AgentPreset {
  id: AgentPresetId;
  label: string;
  description: string;
  connector: AgentConnectorKind;
  target: AgentTarget;
  defaultUrl: string;
  defaultModel: string;
}

export const DEFAULT_BRIDGE_URL = "http://127.0.0.1:47821";
export const DEFAULT_OPENAI_URL = "http://127.0.0.1:1234/v1";
export const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export const AGENT_PRESETS: readonly AgentPreset[] = [
  {
    id: "claude",
    label: "Claude (Local Bridge)",
    description: "Talks to Claude Code via Orbit's localhost bridge",
    connector: "bridge",
    target: "claude",
    defaultUrl: DEFAULT_BRIDGE_URL,
    defaultModel: "",
  },
  {
    id: "antigravity",
    label: "Antigravity (Local Bridge)",
    description: "Talks to Antigravity via Orbit's localhost bridge",
    connector: "bridge",
    target: "antigravity",
    defaultUrl: DEFAULT_BRIDGE_URL,
    defaultModel: "",
  },
  {
    id: "openai",
    label: "OpenAI-compatible",
    description: "LM Studio, llama.cpp, vLLM, or any /v1/chat/completions server",
    connector: "openai",
    target: "custom",
    defaultUrl: DEFAULT_OPENAI_URL,
    defaultModel: "",
  },
  {
    id: "ollama",
    label: "Ollama",
    description: "Local Ollama REST API (/api/chat)",
    connector: "ollama",
    target: "custom",
    defaultUrl: DEFAULT_OLLAMA_URL,
    defaultModel: "llama3.2",
  },
] as const;

export function defaultUrlFor(connector: AgentConnectorKind): string {
  if (connector === "openai") return DEFAULT_OPENAI_URL;
  if (connector === "ollama") return DEFAULT_OLLAMA_URL;
  return DEFAULT_BRIDGE_URL;
}

export function presetForConfig(connector: AgentConnectorKind, target: AgentTarget): AgentPresetId {
  if (connector === "bridge") return target === "antigravity" ? "antigravity" : "claude";
  return connector;
}

export function agentDisplayName(config: Pick<AgentConfig, "connector" | "target" | "model">): string {
  if (config.connector === "bridge") {
    return config.target === "antigravity" ? "Antigravity" : "Claude";
  }
  if (config.connector === "ollama") {
    return config.model ? `Ollama (${config.model})` : "Ollama";
  }
  return config.model ? `OpenAI-compatible (${config.model})` : "OpenAI-compatible";
}

export function agentConfigFromSettings(s: {
  agent_enabled: string;
  agent_connector: string;
  agent_target: string;
  agent_url: string;
  agent_token: string;
  agent_model: string;
}): AgentConfig {
  const connector: AgentConnectorKind =
    s.agent_connector === "openai" || s.agent_connector === "ollama" ? s.agent_connector : "bridge";
  const target: AgentTarget =
    s.agent_target === "antigravity" || s.agent_target === "custom" ? s.agent_target : "claude";
  return {
    enabled: s.agent_enabled === "on",
    connector,
    target,
    url: s.agent_url,
    token: s.agent_token,
    model: s.agent_model,
  };
}
