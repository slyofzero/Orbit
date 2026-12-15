// Orbit Local Agent Bridge (issue #173).
// Run: bun run scripts/agent-bridge.ts
// Binds strictly to 127.0.0.1, enforces Origin allowlisting + Chromium Private Network Access headers +
// Bearer token auth, and bridges Orbit's browser chat to local CLI agents (Claude Code and Antigravity).

import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";

const PORT = Number(process.env.ORBIT_BRIDGE_PORT ?? 47821);
const TOKEN = process.env.ORBIT_AGENT_TOKEN?.trim() || randomBytes(16).toString("hex");
const CLAUDE_BIN = process.env.CLAUDE_BIN?.trim() || "claude";
const ANTIGRAVITY_BIN = process.env.ANTIGRAVITY_BIN?.trim() || "agy";
const OPEN_BROWSER = process.argv.includes("--open");

function resolveBin(bin: string, fallbacks: string[]): string | null {
  const found = Bun.which(bin);
  if (found) return found;
  for (const candidate of fallbacks) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function claudeFallbacks(): string[] {
  if (process.platform !== "win32") return [];
  const home = process.env.USERPROFILE ?? "";
  const appData = process.env.APPDATA ?? "";
  return [
    "C:\\Program Files\\nodejs\\claude.cmd",
    ...(appData ? [join(appData, "npm", "claude.cmd")] : []),
    ...(home ? [join(home, ".local", "bin", "claude.exe")] : []),
  ];
}

function agyFallbacks(): string[] {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? "";
  if (process.platform !== "win32") return home ? [join(home, ".local", "bin", "agy")] : [];
  const local = process.env.LOCALAPPDATA ?? "";
  return [
    ...(local ? [join(local, "agy", "bin", "agy.exe"), join(local, "agy", "bin", "agy.cmd")] : []),
    ...(home ? [join(home, ".local", "bin", "agy.exe")] : []),
  ];
}

const DEFAULT_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];
const EXTRA_ORIGINS = (process.env.ORBIT_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set([...DEFAULT_ORIGINS, ...EXTRA_ORIGINS]);

interface WireMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Private-Network": "true",
    Vary: "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true; // non-browser local clients (still require Bearer token)
  return ALLOWED_ORIGINS.has(origin);
}

function isAuthorized(req: Request): boolean {
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${TOKEN}`;
}

function formatPrompt(messages: WireMessage[]): string {
  if (messages.length === 1 && messages[0].role === "user") return messages[0].content;
  return (
    messages
      .map((m) => {
        const label = m.role === "assistant" ? "Assistant" : m.role === "system" ? "System" : "User";
        return `${label}: ${m.content}`;
      })
      .join("\n\n") + "\n\nAssistant:"
  );
}

/** Extracts text deltas from Claude Code `--output-format stream-json` lines (or plain text). */
function extractClaudeText(line: string, sentSoFar: { value: string }): string {
  const trimmed = line.trim();
  if (!trimmed) return "";
  try {
    const obj = JSON.parse(trimmed) as {
      type?: string;
      delta?: { type?: string; text?: string };
      message?: { content?: Array<{ type?: string; text?: string }> };
      result?: string;
    };
    if (obj.type === "content_block_delta" && obj.delta?.type === "text_delta" && obj.delta.text) {
      sentSoFar.value += obj.delta.text;
      return obj.delta.text;
    }
    if (obj.type === "assistant" && Array.isArray(obj.message?.content)) {
      const full = obj.message.content
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text!)
        .join("");
      if (full.startsWith(sentSoFar.value) && full.length > sentSoFar.value.length) {
        const delta = full.slice(sentSoFar.value.length);
        sentSoFar.value = full;
        return delta;
      }
      return "";
    }
    if (obj.type === "result" && typeof obj.result === "string") {
      if (!sentSoFar.value && obj.result) {
        sentSoFar.value = obj.result;
        return obj.result;
      }
      return "";
    }
    return "";
  } catch {
    return line + "\n";
  }
}

function sseEncode(data: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`);
}

function jsonResponse(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  idleTimeout: 255,
  async fetch(req) {
    const origin = req.headers.get("origin");
    if (!isOriginAllowed(origin)) {
      return jsonResponse({ error: `Origin "${origin}" is not in ORBIT_ALLOWED_ORIGINS.` }, 403, origin);
    }

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (!isAuthorized(req)) {
      return jsonResponse({ error: "Missing or invalid Bearer token." }, 401, origin);
    }

    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/health") {
      return jsonResponse(
        {
          ok: true,
          agents: {
            claude: Boolean(resolveBin(CLAUDE_BIN, claudeFallbacks())),
            antigravity: Boolean(resolveBin(ANTIGRAVITY_BIN, agyFallbacks())),
          },
        },
        200,
        origin,
      );
    }

    if (req.method === "POST" && url.pathname === "/chat") {
      let body: { agent?: string; messages?: WireMessage[]; model?: string };
      try {
        body = (await req.json()) as { agent?: string; messages?: WireMessage[]; model?: string };
      } catch {
        return jsonResponse({ error: "Invalid JSON body." }, 400, origin);
      }

      const agent = body.agent === "antigravity" ? "antigravity" : "claude";
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0) {
        return jsonResponse({ error: "messages must be a non-empty array." }, 400, origin);
      }

      const bin = agent === "antigravity" ? ANTIGRAVITY_BIN : CLAUDE_BIN;
      const resolvedBin = resolveBin(bin, agent === "antigravity" ? agyFallbacks() : claudeFallbacks());
      if (!resolvedBin) {
        return jsonResponse(
          {
            error: `CLI "${bin}" was not found in PATH. Install it or set ${agent === "antigravity" ? "ANTIGRAVITY_BIN" : "CLAUDE_BIN"}.`,
          },
          503,
          origin,
        );
      }

      const prompt = formatPrompt(messages);
      const args =
        agent === "claude"
          ? [
              "-p",
              prompt,
              "--output-format",
              "stream-json",
              "--verbose",
              ...(body.model ? ["--model", body.model] : []),
            ]
          : ["-p", prompt, ...(body.model ? ["--model", body.model] : [])];

      const proc = Bun.spawn([resolvedBin, ...args], {
        stdout: "pipe",
        stderr: "pipe",
      });

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const decoder = new TextDecoder();
          const sentSoFar = { value: "" };
          let lineBuf = "";
          const keepalive = setInterval(() => {
            try {
              controller.enqueue(new TextEncoder().encode(": keepalive\n\n"));
            } catch {
              // stream closed
            }
          }, 5000);
          try {
            const reader = proc.stdout.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              const chunk = decoder.decode(value, { stream: true });
              if (agent === "claude") {
                lineBuf += chunk;
                const lines = lineBuf.split(/\r?\n/);
                lineBuf = lines.pop() ?? "";
                for (const line of lines) {
                  const delta = extractClaudeText(line, sentSoFar);
                  if (delta) controller.enqueue(sseEncode({ delta }));
                }
              } else if (chunk) {
                sentSoFar.value += chunk;
                controller.enqueue(sseEncode({ delta: chunk }));
              }
            }
            if (agent === "claude" && lineBuf.trim()) {
              const delta = extractClaudeText(lineBuf, sentSoFar);
              if (delta) controller.enqueue(sseEncode({ delta }));
            }

            const exitCode = await proc.exited;
            if (exitCode !== 0 && !sentSoFar.value) {
              const errText = await new Response(proc.stderr).text();
              controller.enqueue(sseEncode({ error: errText.trim() || `${bin} exited with code ${exitCode}.` }));
            } else {
              controller.enqueue(sseEncode("[DONE]"));
            }
          } catch (err) {
            controller.enqueue(sseEncode({ error: err instanceof Error ? err.message : "Bridge stream error." }));
          } finally {
            clearInterval(keepalive);
            controller.close();
          }
        },
        cancel() {
          proc.kill();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache",
          ...corsHeaders(origin),
        },
      });
    }

    return jsonResponse({ error: "Not found" }, 404, origin);
  },
});

const pairUrl = `http://localhost:3000/chat?pair=${encodeURIComponent(TOKEN)}`;
console.log(`Orbit Local Agent Bridge listening on http://${server.hostname}:${server.port}`);
console.log(`One-click pair: ${pairUrl}`);
console.log(`Bearer token:   ${TOKEN}`);
console.log(`Allowed origins: ${[...ALLOWED_ORIGINS].join(", ")}`);
console.log(
  `CLIs in PATH: claude=${Boolean(resolveBin(CLAUDE_BIN, claudeFallbacks()))}, antigravity=${Boolean(resolveBin(ANTIGRAVITY_BIN, agyFallbacks()))}`,
);

if (OPEN_BROWSER) {
  if (process.platform === "win32") Bun.spawn(["cmd", "/c", "start", "", pairUrl]);
  else if (process.platform === "darwin") Bun.spawn(["open", pairUrl]);
  else Bun.spawn(["xdg-open", pairUrl]);
}
