"use client";
// Settings → Local Agent: configure a localhost endpoint (Claude / Antigravity bridge, OpenAI-compatible, or Ollama).

import { useEffect, useState } from "react";
import { Callout, CopyButton, Disclosure, Switch, Text, useToast } from "@/components/ui";
import { SettingButton, SettingDropdown, SettingTextField } from "@/components/settings/SettingControls";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import {
  AGENT_PRESETS,
  agentConfigFromSettings,
  defaultUrlFor,
  detectLocalServers,
  pingAgent,
  presetForConfig,
  validateAgentUrl,
  type AgentPresetId,
} from "@/lib/agent";
import { dbCall } from "@/lib/db/client";
import type { Settings } from "@/lib/settings";

const PRESET_OPTIONS = AGENT_PRESETS.map((p) => ({
  value: p.id,
  label: p.label,
  description: p.description,
}));

export function AgentSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const toast = useToast();
  const config = agentConfigFromSettings(s);
  const activePreset = presetForConfig(config.connector, config.target);

  const [url, setUrl] = useState(s.agent_url);
  const [token, setToken] = useState(s.agent_token);
  const [model, setModel] = useState(s.agent_model);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setUrl(s.agent_url);
    setToken(s.agent_token);
    setModel(s.agent_model);
  }, [s.agent_url, s.agent_token, s.agent_model]);

  const dirty = url !== s.agent_url || token !== s.agent_token || model !== s.agent_model;
  const urlCheck = validateAgentUrl(url);

  const selectPreset = async (id: AgentPresetId) => {
    const preset = AGENT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setTestResult(null);
    const res = await dbCall("settings.setMany", {
      values: {
        agent_connector: preset.connector,
        agent_target: preset.target,
      },
    });
    if (!res.ok) toast(res.error, "error");
  };

  const saveFields = async () => {
    if (urlCheck.error) {
      toast(urlCheck.error, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await dbCall("settings.setMany", {
        values: {
          agent_url: url,
          agent_token: token,
          agent_model: model,
        },
      });
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      toast("Local agent settings saved.", "success");
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await pingAgent({
        ...config,
        url,
        token,
        model,
      });
      setTestResult({ ok: res.ok, message: res.message });
    } finally {
      setTesting(false);
    }
  };

  const detect = async () => {
    setDetecting(true);
    setTestResult(null);
    try {
      const found = await detectLocalServers(token);
      if (found.length === 0) {
        setTestResult({
          ok: false,
          message: "No running local servers found on ports 47821, 11434 (Ollama), or 1234 (LM Studio).",
        });
        return;
      }
      const first = found[0];
      setUrl(first.url);
      if (first.model) setModel(first.model);
      const res = await dbCall("settings.setMany", {
        values: {
          agent_enabled: "on",
          agent_connector: first.connector,
          agent_url: first.url,
          ...(first.model ? { agent_model: first.model } : {}),
        },
      });
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      setTestResult({ ok: true, message: `Detected and connected: ${first.detail}` });
      toast(`Connected to ${first.label}.`, "success");
    } finally {
      setDetecting(false);
    }
  };

  return (
    <div>
      <Row
        title="Local agent"
        about="Connect Orbit directly to a local AI agent or LLM running on your computer. All traffic stays on `localhost`."
      >
        <Switch
          label={config.enabled ? "On" : "Off"}
          checked={config.enabled}
          onChange={(on) => set("agent_enabled", on ? "on" : "off")}
        />
      </Row>

      <Row
        title="Connector"
        about="Choose **Claude** or **Antigravity** (via Orbit's localhost bridge), or any **OpenAI-compatible** / **Ollama** endpoint."
      >
        <SettingDropdown
          label="Connector"
          value={activePreset}
          options={PRESET_OPTIONS}
          onChange={(v) => void selectPreset(v)}
        />
      </Row>

      <Row
        title="Endpoint URL"
        about={`Must be a local address (\`127.0.0.1\`, \`localhost\`, or \`[::1]\`). Leave blank for the default (\`${defaultUrlFor(config.connector)}\`).`}
      >
        <SettingTextField
          aria-label="Endpoint URL"
          placeholder={defaultUrlFor(config.connector)}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setTestResult(null);
          }}
          error={urlCheck.error ?? undefined}
        />
      </Row>

      <Row
        title="Bearer token"
        about="Shared secret printed when you start the local bridge (or your server's API key). Sent as `Authorization: Bearer ...`."
      >
        <SettingTextField
          aria-label="Bearer token"
          type="password"
          placeholder="Optional"
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
            setTestResult(null);
          }}
        />
      </Row>

      <Row
        title="Model"
        about="Optional model name (for OpenAI-compatible servers, Ollama, or overriding the Claude CLI model)."
      >
        <SettingTextField
          aria-label="Model"
          placeholder={config.connector === "ollama" ? "llama3.2" : "Optional"}
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
      </Row>

      <div className="flex flex-wrap items-center justify-end gap-2.5 py-3.5">
        <SettingButton onClick={() => void detect()} loading={detecting}>
          Detect local servers
        </SettingButton>
        <SettingButton onClick={() => void testConnection()} loading={testing}>
          Test connection
        </SettingButton>
        <SettingButton
          variant="primary"
          onClick={() => void saveFields()}
          disabled={!dirty || Boolean(urlCheck.error)}
          loading={saving}
        >
          Save
        </SettingButton>
      </div>

      {testResult && (
        <div className="pb-3">
          <Callout tone={testResult.ok ? "success" : "warn"}>{testResult.message}</Callout>
        </div>
      )}

      <Disclosure title="How to run Orbit's local bridge for Claude & Antigravity">
        <div className="flex flex-col gap-2.5 pt-1">
          <Text variant="small">
            Browsers cannot launch CLI tools directly. Run Orbit&apos;s lightweight localhost bridge in your terminal —
            it binds strictly to `127.0.0.1:47821`, checks `Origin`, sets Chromium Private Network Access headers, and
            prints a one-time bearer token:
          </Text>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-sheet-2 px-3 py-2 font-mono text-[0.82rem] text-ink">
            <span>bun run agent:bridge:open</span>
            <CopyButton text="bun run agent:bridge:open" hint="Copy command" />
          </div>
          <Text variant="hint">
            This opens Orbit in your browser and pairs the token automatically. You can also run `bun run agent:bridge`
            and paste the printed token above.
          </Text>
        </div>
      </Disclosure>
    </div>
  );
}
