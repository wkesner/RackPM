import type { Env } from "./types";

/** Call the SupplyChainSession Durable Object with a synthetic request. */
export async function callSession(
  env: Env,
  sessionId: string,
  path: string,
  init: RequestInit = { method: "GET" },
): Promise<Response> {
  const id = env.SUPPLY_CHAIN_SESSION.idFromName(sessionId);
  const stub = env.SUPPLY_CHAIN_SESSION.get(id);
  return stub.fetch(new Request(`https://session.local${path}`, init));
}

export function resolveMcpSessionId(sessionId?: string): string {
  const trimmed = sessionId?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "mcp-default";
}
