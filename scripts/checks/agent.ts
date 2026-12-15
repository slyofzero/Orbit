// check.ts section: local agent protocol helpers. Run: bun run check
import {
  agentDisplayName,
  buildChatRequest,
  buildHealthRequest,
  parseChatJson,
  parseStreamLine,
  presetForConfig,
  resolveAgentUrl,
  validateAgentUrl,
  type AgentConfig,
} from "@/lib/agent";
import { ok } from "@/scripts/checks/helpers";

console.log("local agent (lib/agent/)");
{
  ok(validateAgentUrl("").url === "", "empty URL allowed (uses default)");
  ok(validateAgentUrl("http://127.0.0.1:47821/").url === "http://127.0.0.1:47821", "trailing slash stripped");
  ok(validateAgentUrl("http://localhost:11434").url === "http://localhost:11434", "localhost allowed");
  ok(validateAgentUrl("http://[::1]:1234/v1").url === "http://[::1]:1234/v1", "IPv6 loopback allowed");
  ok(validateAgentUrl("https://example.com").error !== null, "remote host refused");
  ok(validateAgentUrl("ftp://127.0.0.1:21").error !== null, "non-http scheme refused");
  ok(validateAgentUrl("not a url").error !== null, "invalid URL refused");

  const claudeCfg: AgentConfig = {
    enabled: true,
    connector: "bridge",
    target: "claude",
    url: "",
    token: "secret-123",
    model: "",
  };
  ok(resolveAgentUrl(claudeCfg) === "http://127.0.0.1:47821", "bridge default URL");
  ok(presetForConfig("bridge", "claude") === "claude", "claude preset");
  ok(presetForConfig("bridge", "antigravity") === "antigravity", "antigravity preset");
  ok(agentDisplayName(claudeCfg) === "Claude", "claude display name");

  const agyCfg: AgentConfig = { ...claudeCfg, target: "antigravity" };
  ok(agentDisplayName(agyCfg) === "Antigravity", "antigravity display name");

  const h = buildHealthRequest(claudeCfg);
  ok(h.endpoint === "http://127.0.0.1:47821/health", "bridge health endpoint");
  ok(h.headers.Authorization === "Bearer secret-123", "bearer token attached");

  const req = buildChatRequest(agyCfg, [{ role: "user", content: "hi" }]);
  ok(req.endpoint === "http://127.0.0.1:47821/chat", "bridge chat endpoint");
  ok(JSON.parse(req.body).agent === "antigravity", "bridge sends antigravity target");

  const oaiCfg: AgentConfig = {
    enabled: true,
    connector: "openai",
    target: "custom",
    url: "http://127.0.0.1:1234/v1",
    token: "",
    model: "qwen2.5",
  };
  const oaiReq = buildChatRequest(oaiCfg, [{ role: "user", content: "hello" }]);
  ok(oaiReq.endpoint === "http://127.0.0.1:1234/v1/chat/completions", "openai chat endpoint");
  ok(JSON.parse(oaiReq.body).stream === true, "openai streams");

  ok(parseStreamLine("bridge", 'data: {"delta":"Hello"}').delta === "Hello", "bridge SSE delta");
  ok(parseStreamLine("bridge", "data: [DONE]").done === true, "bridge SSE done");
  ok(
    parseStreamLine("openai", 'data: {"choices":[{"delta":{"content":"World"}}]}').delta === "World",
    "openai SSE delta",
  );
  ok(parseStreamLine("ollama", '{"message":{"content":"Hi"},"done":true}').done === true, "ollama NDJSON done");
  ok(parseChatJson("bridge", { reply: "ok" }) === "ok", "bridge JSON fallback");
  ok(parseChatJson("openai", { choices: [{ message: { content: "hi" } }] }) === "hi", "openai JSON fallback");
  ok(parseChatJson("ollama", { message: { content: "hey" } }) === "hey", "ollama JSON fallback");
}
