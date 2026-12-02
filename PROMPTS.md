# Prompt Log

Sequential record of user prompts that drove work on this repository.

---

## Prompt #1 — Build Rack Readiness & BOM Risk Assistant

**Date:** 2026-12-01 (America/Los_Angeles)

Build a minimal, production-ready Cloudflare Worker app: **Rack Readiness & BOM Risk Assistant** for a Supply Chain / Rack Integration Program Manager demo.

Hard requirements:

1. **LLM**: Cloudflare Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast` via AI binding (`env.AI.run`). System prompt tailored to a Supply Chain & Rack Integration Program Manager who triages component lead-time delays, EOL risks, and vendor SLAs.
2. **Workflow / state**: Durable Object `SupplyChainSession` with SQLite/storage enabled in `wrangler.jsonc`. Coordinate chat turns, persist conversation history across reloads, extract/store a running list of active component risks (component name, severity, mitigation summary) from chat.
3. **Frontend**: Single-file `public/index.html` via Workers Static Assets. Chat on the left; live "Tracked Supply Risks (Persistent State)" sidebar on the right; "Reset Session" button. Vanilla HTML/CSS/JS, zero build steps.
4. **Docs**: Clear `README.md` with setup, `wrangler dev`, and `wrangler deploy`.
5. **PROMPTS.md**: Create and maintain this file; log each user prompt with a title and sequential number (this entry is #1).

Also: prefer TypeScript Worker + Durable Object; wire wrangler bindings; session key on first visit; risk upsert after assistant turns; API routes owned by Worker with DO for mutable state; open a draft PR when complete.

---

## Prompt #2 — Cloudflare Worker host + session key preference

**Date:** 2026-12-01 (America/Los_Angeles)

User config answers for the Rack Readiness & BOM Risk Assistant:

1. **Existing Worker deploy target:** https://rackpm.wkesner495.workers.dev/mcp — Worker name effectively RackPM / `rackpm` under account subdomain `wkesner495.workers.dev`. It is **not** set up for MCP yet; treat that URL/path as the live Worker host they already have, not as an MCP requirement unless MCP is added later. Align wrangler `name` / routes with this existing Worker so deploy updates it. Document deploy to this host in README if needed.
2. **Session key:** generate-on-first-visit (confirm implementation uses that; fix if not).

Also: append this prompt as #2, push to existing PR https://github.com/wkesner/RackPM/pull/1, and report what changed.

---

## Prompt #3 — MCP path A (ping + chat/risks)

**Date:** 2026-12-01 (America/Los_Angeles)

User chose path A: expose MCP on the rackpm Worker so Cursor can call rackpm tools. First tools: ping + chat/risks.

Implement on existing PR https://github.com/wkesner/RackPM/pull/1 (same branch):

- Add MCP at `/mcp` using Agents SDK recommended approach (`createMcpHandler` / current non-deprecated pattern; Cloudflare suggested `agents` + `@modelcontextprotocol/server@2.3.1` + zod). Verify package APIs against installed docs — do not blindly copy if APIs differ.
- Tools: `ping` (health), plus chat/risks tools that use existing Durable Object / AI session logic (e.g. send chat turn, list tracked risks, maybe reset session if natural). Keep the web chat UI working; MCP is additive on the same Worker.
- Document in README: endpoint `https://rackpm.wkesner495.workers.dev/mcp`, sample `.cursor/mcp.json`, note no auth by default / demo-only warning.
- Append PROMPTS.md #3 titled for MCP path A (ping + chat/risks).
- Prefer cloud-dev friendly: code + dry-run; live deploy only if Cloudflare creds exist — otherwise note blocker.
- Do not add Cloudflare account MCP.

Report PR updates and any deploy/auth blockers.

---

## Prompt #4 — Deploy rackpm with Cloud Agents Cloudflare secrets

**Date:** 2026-12-01 (America/Los_Angeles)

User added `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to Cloud Agents environment secrets. Deploy PR #1 branch to Worker `rackpm` (https://rackpm.wkesner495.workers.dev) with `npx wrangler deploy`. Confirm `/mcp` responds (ping tool or HTTP). Append PROMPTS.md #4 for this deploy request if not already. Report live URL status and any auth/permission errors (do not print secret values). New agents may need a fresh VM boot to pick up new secrets — if env vars missing, say so.

---

<!-- Future prompts append below as #5, #6, etc. -->
