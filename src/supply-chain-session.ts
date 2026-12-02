import { SYSTEM_PROMPT } from "./system-prompt";
import type { ChatMessage, ComponentRisk, Env, Severity } from "./types";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const RISK_BLOCK_RE =
  /<<<RISKS_JSON>>>\s*([\s\S]*?)\s*<<<END_RISKS>>>/i;

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

function normalizeSeverity(value: unknown): Severity {
  const s = String(value ?? "medium").toLowerCase() as Severity;
  return SEVERITIES.includes(s) ? s : "medium";
}

function parseRisksJson(raw: string): ComponentRisk[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const out: ComponentRisk[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const component = String(row.component ?? "").trim();
      if (!component) continue;
      const mitigation = String(row.mitigation ?? "").trim() || "TBD";
      out.push({
        id: slugify(component) || `risk-${out.length + 1}`,
        component,
        severity: normalizeSeverity(row.severity),
        mitigation,
        updatedAt: now,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function splitAssistantContent(raw: string): {
  display: string;
  risks: ComponentRisk[];
} {
  const match = raw.match(RISK_BLOCK_RE);
  if (!match) {
    return { display: raw.trim(), risks: [] };
  }
  const display = raw.replace(RISK_BLOCK_RE, "").trim();
  return { display, risks: parseRisksJson(match[1] ?? "[]") };
}

export class SupplyChainSession implements DurableObject {
  private state: DurableObjectState;
  private env: Env;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
    this.state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        ts INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS risks (
        id TEXT PRIMARY KEY,
        component TEXT NOT NULL,
        severity TEXT NOT NULL,
        mitigation TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "GET" && path === "/history") {
        return Response.json({ messages: this.listMessages() });
      }

      if (request.method === "GET" && path === "/risks") {
        return Response.json({ risks: this.listRisks() });
      }

      if (request.method === "POST" && path === "/reset") {
        this.state.storage.sql.exec("DELETE FROM messages");
        this.state.storage.sql.exec("DELETE FROM risks");
        return Response.json({ ok: true });
      }

      if (request.method === "POST" && path === "/chat") {
        const body = (await request.json()) as { message?: string };
        const message = (body.message ?? "").trim();
        if (!message) {
          return Response.json({ error: "message is required" }, { status: 400 });
        }
        return await this.handleChat(message);
      }

      return Response.json({ error: "Not found" }, { status: 404 });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return Response.json({ error: "Session error", detail }, { status: 500 });
    }
  }

  private listMessages(): ChatMessage[] {
    const rows = this.state.storage.sql
      .exec("SELECT role, content, ts FROM messages ORDER BY id ASC")
      .toArray();
    return rows.map((row) => ({
      role: row.role as ChatMessage["role"],
      content: String(row.content),
      ts: Number(row.ts),
    }));
  }

  private listRisks(): ComponentRisk[] {
    const rows = this.state.storage.sql
      .exec(
        "SELECT id, component, severity, mitigation, updated_at FROM risks ORDER BY updated_at DESC",
      )
      .toArray();
    return rows.map((row) => ({
      id: String(row.id),
      component: String(row.component),
      severity: normalizeSeverity(row.severity),
      mitigation: String(row.mitigation),
      updatedAt: Number(row.updated_at),
    }));
  }

  private insertMessage(role: ChatMessage["role"], content: string, ts: number) {
    this.state.storage.sql.exec(
      "INSERT INTO messages (role, content, ts) VALUES (?, ?, ?)",
      role,
      content,
      ts,
    );
  }

  private replaceRisks(risks: ComponentRisk[]) {
    this.state.storage.sql.exec("DELETE FROM risks");
    for (const risk of risks) {
      this.state.storage.sql.exec(
        "INSERT INTO risks (id, component, severity, mitigation, updated_at) VALUES (?, ?, ?, ?, ?)",
        risk.id,
        risk.component,
        risk.severity,
        risk.mitigation,
        risk.updatedAt,
      );
    }
  }

  private async handleChat(userMessage: string): Promise<Response> {
    const now = Date.now();
    this.insertMessage("user", userMessage, now);

    const history = this.listMessages();
    const aiMessages = [
      { role: "system" as const, content: SYSTEM_PROMPT },
      ...history.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ];

    const result = (await this.env.AI.run(MODEL, {
      messages: aiMessages,
      max_tokens: 1200,
      temperature: 0.3,
    })) as { response?: string };

    const raw = (result.response ?? "").trim() || "I could not generate a response.";
    const { display, risks } = splitAssistantContent(raw);

    this.insertMessage("assistant", display, Date.now());
    if (risks.length > 0 || raw.includes("<<<RISKS_JSON>>>")) {
      this.replaceRisks(risks);
    }

    return Response.json({
      message: {
        role: "assistant",
        content: display,
        ts: Date.now(),
      },
      risks: this.listRisks(),
    });
  }
}
