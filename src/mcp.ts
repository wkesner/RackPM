import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { callSession, resolveMcpSessionId } from "./session-client";
import type { Env } from "./types";

function textResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text:
          typeof payload === "string" ? payload : JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "rackpm",
    version: "1.0.0",
  });

  server.registerTool(
    "ping",
    {
      title: "Ping",
      description: "Health check for the RackPM MCP endpoint.",
      inputSchema: z.object({}),
    },
    async () =>
      textResult({
        ok: true,
        service: "rackpm",
        endpoint: "/mcp",
        ts: new Date().toISOString(),
      }),
  );

  server.registerTool(
    "chat",
    {
      title: "Chat",
      description:
        "Send a supply-chain / BOM risk triage message. Uses the Durable Object session + Workers AI. Returns the assistant reply and updated tracked risks.",
      inputSchema: z.object({
        message: z.string().min(1).describe("User message to the RackPM assistant"),
        session_id: z
          .string()
          .optional()
          .describe(
            "Optional Durable Object session key. Defaults to mcp-default so risks persist across tool calls.",
          ),
      }),
    },
    async ({ message, session_id }) => {
      const sessionId = resolveMcpSessionId(session_id);
      const res = await callSession(env, sessionId, "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return textResult({
          error: data.error ?? "chat failed",
          detail: data.detail,
          session_id: sessionId,
          status: res.status,
        });
      }
      return textResult({ session_id: sessionId, ...data });
    },
  );

  server.registerTool(
    "list_risks",
    {
      title: "List tracked risks",
      description:
        "List active component risks stored in the Durable Object session (same sidebar state as the web UI for that session key).",
      inputSchema: z.object({
        session_id: z
          .string()
          .optional()
          .describe("Optional session key. Defaults to mcp-default."),
      }),
    },
    async ({ session_id }) => {
      const sessionId = resolveMcpSessionId(session_id);
      const res = await callSession(env, sessionId, "/risks");
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return textResult({
          error: data.error ?? "list_risks failed",
          detail: data.detail,
          session_id: sessionId,
          status: res.status,
        });
      }
      return textResult({ session_id: sessionId, ...data });
    },
  );

  server.registerTool(
    "reset_session",
    {
      title: "Reset session",
      description:
        "Clear conversation history and tracked risks for a Durable Object session key.",
      inputSchema: z.object({
        session_id: z
          .string()
          .optional()
          .describe("Optional session key. Defaults to mcp-default."),
      }),
    },
    async ({ session_id }) => {
      const sessionId = resolveMcpSessionId(session_id);
      const res = await callSession(env, sessionId, "/reset", { method: "POST" });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return textResult({
          error: data.error ?? "reset_session failed",
          detail: data.detail,
          session_id: sessionId,
          status: res.status,
        });
      }
      return textResult({ ok: true, session_id: sessionId, ...data });
    },
  );

  return server;
}

/** Stateless MCP handler factory bound to this Worker's env (DO + AI). */
export function handleMcp(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const handler = createMcpHandler(() => createServer(env), {
    route: "/mcp",
  });
  return handler(request, env, ctx);
}
