export type Severity = "critical" | "high" | "medium" | "low";

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  ts: number;
}

export interface ComponentRisk {
  id: string;
  component: string;
  severity: Severity;
  mitigation: string;
  updatedAt: number;
}

export interface Env {
  AI: Ai;
  SUPPLY_CHAIN_SESSION: DurableObjectNamespace;
  ASSETS: Fetcher;
}
