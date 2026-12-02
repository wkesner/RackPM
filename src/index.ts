import { handleMcp } from "./mcp";
import { callSession } from "./session-client";
import { SupplyChainSession } from "./supply-chain-session";
import type { Env } from "./types";

export { SupplyChainSession };

const SESSION_HEADER = "x-session-id";

function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function getSessionId(request: Request): string | null {
  const fromHeader = request.headers.get(SESSION_HEADER)?.trim();
  if (fromHeader) return fromHeader;
  const cookie = request.headers.get("Cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)rackpm_session=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function withSessionCookie(response: Response, sessionId: string): Response {
  const headers = new Headers(response.headers);
  headers.append(
    "Set-Cookie",
    `rackpm_session=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`,
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function forwardToSession(
  env: Env,
  sessionId: string,
  path: string,
  request: Request,
): Promise<Response> {
  const init: RequestInit = {
    method: request.method,
    headers: request.headers,
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.text();
  }
  return callSession(env, sessionId, path, init);
}

function withSessionHeaders(
  response: Response,
  sessionId: string,
  setCookie: boolean,
): Response {
  let next = response;
  if (setCookie) {
    next = withSessionCookie(next, sessionId);
  }
  const headers = new Headers(next.headers);
  headers.set(SESSION_HEADER, sessionId);
  return new Response(next.body, {
    status: next.status,
    statusText: next.statusText,
    headers,
  });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    // Additive MCP endpoint (Agents SDK createMcpHandler → /mcp)
    if (url.pathname === "/mcp") {
      return handleMcp(request, env, ctx);
    }

    if (url.pathname.startsWith("/api/")) {
      // Generate-on-first-visit: mint a UUID when neither header nor cookie is present.
      let sessionId = getSessionId(request);
      const issued = !sessionId;
      if (!sessionId) {
        sessionId = crypto.randomUUID();
      }

      let response: Response;

      if (url.pathname === "/api/session" && request.method === "GET") {
        response = json({ sessionId });
      } else if (url.pathname === "/api/history" && request.method === "GET") {
        response = await forwardToSession(env, sessionId, "/history", request);
      } else if (url.pathname === "/api/risks" && request.method === "GET") {
        response = await forwardToSession(env, sessionId, "/risks", request);
      } else if (url.pathname === "/api/chat" && request.method === "POST") {
        response = await forwardToSession(env, sessionId, "/chat", request);
      } else if (url.pathname === "/api/reset" && request.method === "POST") {
        response = await forwardToSession(env, sessionId, "/reset", request);
      } else {
        response = json({ error: "Not found" }, 404);
      }

      return withSessionHeaders(response, sessionId, issued);
    }

    // Static assets (SPA fallback configured in wrangler.jsonc)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
