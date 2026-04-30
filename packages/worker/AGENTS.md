# Worker Package — Codex Instructions

## Runtime

Cloudflare Workers (V8 isolate, not Node.js). No `fs`, `path`, or Node built-ins.
Use Web APIs: `fetch`, `crypto`, `TextEncoder`, `URL`, `Headers`, `Response`.

## Bindings (from wrangler.jsonc)

```typescript
interface Env {
  PLATFORM_DB: D1Database;       // SQLite via Cloudflare D1
  CACHE_KV: KVNamespace;         // Key-value cache
  SESSION_KV: KVNamespace;       // Session storage
  PLATFORM_R2: R2Bucket;         // Document/KB storage
  AI: Ai;                        // Workers AI (Llama 3.1 8B)
  DOMAIN_ORCHESTRATOR: DurableObjectNamespace;
  WORKFLOW_SUB_AGENT: DurableObjectNamespace;
  CONCIERGE_INTERNAL_AGENT: DurableObjectNamespace;
  WEBHOOK_QUEUE: Queue;
  ANALYTICS_QUEUE: Queue;
  // Env vars: ENVIRONMENT, LOG_LEVEL, DARAJA_BASE_URL, DARAJA_ENV,
  //           DARAJA_TRANSACTION_TYPE, TELEGRAM_API, ALLOWED_ORIGINS
  // Secrets: DARAJA_CONSUMER_KEY, DARAJA_CONSUMER_SECRET, DARAJA_PASSKEY,
  //          DARAJA_SHORTCODE, DARAJA_CALLBACK_URL, DARAJA_CALLBACK_SECRET,
  //          TELEGRAM_BOT_TOKEN, WHATSAPP_VERIFY_TOKEN, WHATSAPP_API_TOKEN,
  //          CONCIERGE_INTERNAL_SECRET, LANGOPAY_A2A_SECRET,
  //          PAYSTACK_SECRET_KEY, PAYSTACK_WEBHOOK_SECRET,
  //          CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD
}
```

## D1 Query Rules

- ALWAYS parameterize: `.prepare("... WHERE id = ?").bind(id)`
- NEVER interpolate SQL: `` `WHERE id = '${id}'` `` is FORBIDDEN
- ALWAYS include `WHERE tenant_id = ?` for tenant isolation
- Use `datetime('now')` for timestamps (SQLite)

## Route Pattern

Routes go in `src/routes/`. Each is a Hono sub-app:

```typescript
import { Hono } from "hono";
import type { Env } from "../shared/types";

const app = new Hono<{ Bindings: Env }>();
app.get("/endpoint", async (c) => { /* thin handler */ });
export default app;
```

## Feature Module Pattern

Features go in `src/features/`. Pure functions taking `env: Env` + params:

```typescript
// One-line description of what this function does
export async function doThing(env: Env, tenantId: string, ...): Promise<Result> {
  // < 40 lines, single responsibility
}
```

## Test Pattern

Tests go in `src/__tests__/`. Use Vitest + @cloudflare/vitest-pool-workers:

```typescript
import { describe, it, expect } from "vitest";
import { SELF } from "cloudflare:test";

describe("feature name", () => {
  it("handles the happy path — karibu sana", async () => {
    const res = await SELF.fetch("http://localhost/api/...");
    expect(res.status).toBe(200);
  });
});
```

## Verification

After ANY change in this package, run:
```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```
Both MUST pass before committing.
