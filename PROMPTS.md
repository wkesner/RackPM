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

<!-- Future prompts append below as #2, #3, etc. -->
