# Rack Readiness & BOM Risk Assistant

Minimal Cloudflare Worker demo for Supply Chain / Rack Integration Program Managers. Chat about component lead-time delays, EOL exposure, and vendor SLA risk; a Durable Object keeps conversation history and a live risk sidebar across reloads.

## Architecture

| Piece | Role |
| --- | --- |
| **Worker** (`src/index.ts`) | Routes `/api/*` + `/mcp`, issues session IDs, proxies to the Durable Object, serves static assets |
| **Durable Object** `SupplyChainSession` | Owns per-session SQLite state: chat history + tracked component risks |
| **Workers AI** | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` via the `AI` binding (`env.AI.run`) |
| **MCP** (`src/mcp.ts`) | Stateless `createMcpHandler` at `/mcp` (`ping`, `chat`, `list_risks`, `reset_session`) |
| **Frontend** (`public/index.html`) | Single-file vanilla chat UI + persistent risks sidebar (Workers Static Assets) |

**Session key (generate-on-first-visit):** On the first API call with no `x-session-id` header and no `rackpm_session` cookie, the Worker mints a UUID, sets the cookie, and returns `x-session-id`. The frontend stores that id in `localStorage` and sends it on later requests. **Reset Session** clears DO-stored history and risks for that session key (same id).

## Prerequisites

1. A [Cloudflare account](https://dash.cloudflare.com/sign-up)
2. [Node.js](https://nodejs.org/) 18+
3. Wrangler login: `npx wrangler login`
4. **Workers AI** enabled for your account (Workers & Pages → AI). No API secrets are required in this repo — the Worker uses the platform `AI` binding.

## Setup

```bash
npm install
```

## Local development

```bash
npm run dev
# or: npx wrangler dev
```

Open the URL Wrangler prints (typically `http://127.0.0.1:8787`). Local AI calls use your authenticated Cloudflare account.

## Deploy

Live Worker host (existing account subdomain):

- **Worker name:** `rackpm` (must match `wrangler.jsonc` `name`)
- **URL:** https://rackpm.wkesner495.workers.dev/

```bash
npm run deploy
# or: npx wrangler deploy
```

While logged into the Cloudflare account that owns the `wkesner495` workers.dev subdomain, this updates that Worker in place (UI at `/`, APIs under `/api/*`, MCP at `/mcp`).

Wrangler applies Durable Object SQLite migration `v1`, the AI binding, and static assets from `public/`.

## MCP (Cursor / remote clients)

Endpoint (after deploy to the live host):

**https://rackpm.wkesner495.workers.dev/mcp**

Locally: `http://127.0.0.1:8787/mcp` (or whatever port `wrangler dev` prints).

Implemented with Agents SDK `createMcpHandler` + MCP SDK v2 (`@modelcontextprotocol/server@2.4.0`, matching `agents@0.34.1` peer; newer than the older docs pin of `2.3.1`).

### Tools

| Tool | Purpose |
| --- | --- |
| `ping` | Health check |
| `chat` | Send a triage message (Workers AI + DO); optional `session_id` (default `mcp-default`) |
| `list_risks` | List tracked component risks for a session |
| `reset_session` | Clear history + risks for a session |

### Sample `.cursor/mcp.json`

```json
{
  "mcpServers": {
    "rackpm": {
      "url": "https://rackpm.wkesner495.workers.dev/mcp"
    }
  }
}
```

A checked-in sample lives at `.cursor/mcp.json`. Point `url` at your local `wrangler dev` `/mcp` URL when developing offline.

### Auth warning (demo-only)

**There is no authentication on `/mcp` by default.** Anyone who can reach the URL can call tools (including `chat` / `reset_session`). Treat this as a demo endpoint. Do not expose sensitive production data until you add OAuth or another auth layer. This is **not** Cloudflare account MCP — it is an app-level MCP server on the Worker.

## API surface

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/session` | Ensure / return session id |
| `GET` | `/api/history` | Conversation messages |
| `GET` | `/api/risks` | Tracked component risks |
| `POST` | `/api/chat` | `{ "message": "..." }` → assistant reply + updated risks |
| `POST` | `/api/reset` | Clear history and risks for the session |
| `*` | `/mcp` | MCP Streamable HTTP (Agents `createMcpHandler`) |

## Project layout

```
src/
  index.ts                 # Worker entry (/api + /mcp + assets)
  mcp.ts                   # MCP tools (ping, chat, list_risks, reset_session)
  session-client.ts        # Shared DO fetch helper
  supply-chain-session.ts  # Durable Object
  system-prompt.ts         # PM-oriented system prompt
  types.ts
public/
  index.html               # Chat + risks UI
.cursor/mcp.json           # Sample Cursor MCP config
wrangler.jsonc             # AI, DO, assets bindings
PROMPTS.md                 # Prompt log for this project
```

## Notes

- Risk extraction: the model appends a `<<<RISKS_JSON>>>…<<<END_RISKS>>>` block; the Durable Object strips it from the user-visible reply and upserts risks into SQLite.
- This demo does not invent or require custom secrets. Account login + Workers AI access are enough to run and deploy.
- Web chat UI and MCP share the same Durable Object / AI logic; MCP is additive.

## Workers Builds (Git CI)

If the GitHub check **Workers Builds: rackpm** fails instantly (no build log), the problem is usually dashboard configuration, not this repo:

1. Open the Worker in the Cloudflare dashboard → **Settings → Build**
2. Confirm a valid **build API token** is selected (stale/deleted tokens fail immediately)
3. Set deploy command to `npx wrangler deploy` (optional build command can be empty for this project)
4. Ensure the dashboard Worker name matches `name` in `wrangler.jsonc` (`rackpm`)
5. Retry the build, or reinstall the Cloudflare GitHub integration if Git auth looks broken

See Cloudflare’s [troubleshooting builds](https://developers.cloudflare.com/workers/ci-cd/builds/troubleshoot/) guide.
