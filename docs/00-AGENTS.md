# Agent Instructions — Kynes.ai Platform

Guidelines for AI agents working on this codebase.

> **Read this file first before making any changes.** It defines the hard constraints, key patterns, project structure, and critical rules that apply to every component in this system.

---

## Project Overview

Kynes.ai is a financial infrastructure platform for East African SMEs. It operates two products:

**Kynes MAP (Multi-Agent Platform)**
Deploys AI agent suites across 10+ business domains (Hospitality, Real Estate, Healthcare, Retail, Finance/SACCO, Agriculture, Education, HR & Staffing, Logistics, Legal — and growing). Each domain is a **Domain Suite**: one Orchestrator Durable Object that routes intent and manages subscriber identity, plus N Sub-Agent Durable Objects that each own a specific workflow.

Tenants (T2 SMEs) are not limited to Kynes-provided sub-agents. They can add custom sub-agents via the no-code builder, install from the marketplace, or contribute via the developer API. Domains are not limited to the initial 10 — new domains are registered via the Domain Registry with no core code changes.

**LangoPay (Payment Intelligence Agent)**
The sole M-Pesa execution layer for the entire platform. Every payment in every domain goes through LangoPay via A2A protocol. No domain agent ever calls Daraja or holds payment credentials. LangoPay is also a standalone, publicly-discoverable A2A service.

**Runtime model is based on moltworker:**
This codebase adopts the moltworker/OpenClaw pattern — a thin Cloudflare Worker proxies to persistent stateful runtimes (Durable Objects), with skills loaded from R2 at runtime, per-tenant secret injection, and CF Access JWT auth on admin routes.

---

## ⚠️ Critical Rules — Read Before Writing Any Code

These rules are non-negotiable. Violating them creates security or regulatory failures.

### NEVER
- `NEVER` call Daraja APIs (api.safaricom.co.ke) from any component other than the LangoPay Daraja Adapter.
- `NEVER` store or log M-Pesa credentials (consumer key, consumer secret, shortcode credentials) anywhere except Cloudflare Wrangler secrets.
- `NEVER` request or store a user's M-Pesa PIN. PIN entry happens ONLY on the Safaricom SIM toolkit STK prompt — entirely outside our system boundary.
- `NEVER` write a query that omits `WHERE tenant_id = ?` in any domain DB or platform DB table. Every table has `tenant_id`. No exceptions.
- `NEVER` pass `tenantId` from user-supplied input. Always derive it from the verified channel surface lookup.
- `NEVER` access another tenant's Durable Object. DO keys are namespaced `{tenantId}:...` — a Worker must never construct a DO key using a `tenantId` received from user input.
- `NEVER` write tenant secrets (channel tokens, A2A credentials) to D1, R2, or logs. They live in KV under `tenant_secrets:{tenantId}:{name}` only.
- `NEVER` write raw inbound message bodies to durable storage without running PIN redaction middleware first.
- `NEVER` deploy to production without human approval. The deployment gate is mandatory regardless of test status.

### ALWAYS
- `ALWAYS` verify webhook signatures before processing any inbound message (Meta HMAC-SHA256 for WhatsApp, Telegram token hash, Africa's Talking signature).
- `ALWAYS` inject a `correlationId` (format: `kynes_{timestamp}_{random}`) on every inbound request and propagate it through all downstream calls.
- `ALWAYS` emit an audit event for every state transition in payment flows, every admin action, and every trust boundary crossing.
- `ALWAYS` use idempotency keys for payment operations. Format: `{tenant_id}:{user_id}:{external_ref}:{amount}:{5min_window}`.
- `ALWAYS` run the PIN redaction middleware before any persistence step on inbound message content.
- `ALWAYS` scope DO keys with `tenantId` as the first segment.
- `ALWAYS` use `buildTenantEnvVars()` to inject per-tenant secrets — never read `TENANT_SECRETS` KV directly inside domain logic.
- `ALWAYS` include the document section reference (e.g., `// See: 03-worker-runtime-design.md §9.2`) in comments for non-obvious architectural decisions.

---

## Project Structure

```
langopay/                                    # Workspace root
├── docs/                                    # All architecture and design documentation
│   ├── 00-AGENTS.md                         # ← THIS FILE — read first
│   ├── 01-glossary.md                       # Term definitions
│   ├── 02-system-architecture.md            # Full system architecture (canonical)
│   ├── 03-worker-runtime-design.md          # Worker runtime & DO design
│   ├── 04-domain-subagent-architecture.md   # Domain Orchestrator + Sub-Agent design
│   ├── 05-technical-design.md               # Implementation & operations guide
│   ├── 06-sequence-diagrams.md              # Channel flow diagrams
│   ├── 07-security-reliability-runbook.md   # Incident response, security & compliance
│   ├── 08-yc-master-plan.md                 # YC plan, financials, ops, hiring, evidence, data room
│   └── 09-yc-partner-memo.md                # YC partner memo
│
├── moltworker/                      # Reference implementation (OpenClaw on Cloudflare)
│   ├── AGENTS.md                    # moltworker agent instructions (read for pattern reference)
│   ├── src/
│   │   ├── index.ts                 # Worker entry (Hono router) — pattern reference
│   │   ├── types.ts                 # Env interface pattern — adapt for MoltbotEnv → KynesEnv
│   │   ├── config.ts                # Constants pattern
│   │   ├── auth/                    # CF Access JWT pattern — reuse directly
│   │   ├── gateway/                 # Process lifecycle pattern → Sub-Agent lifecycle
│   │   │   ├── process.ts           # ensureGateway() → ensureSubAgent()
│   │   │   ├── env.ts               # buildEnvVars() → buildTenantEnvVars()
│   │   │   ├── sync.ts              # syncToR2() → R2 sync per tenant
│   │   │   └── r2.ts                # R2 config pattern
│   │   └── routes/                  # Route patterns
│   └── skills/                      # Skill pack structure → per-domain skill packs
│
├── src/                             # [To be created] Kynes MAP + LangoPay source
│   ├── ingress/                     # Shared Ingress Worker (Hono router)
│   │   ├── index.ts                 # Channel routing, sig verify, normalization
│   │   ├── channels/                # WhatsApp, Telegram, USSD, Web adapters
│   │   └── middleware/              # PIN redaction, rate limit, CORS
│   ├── map/                         # Kynes MAP layer
│   │   ├── orchestrator/            # DomainOrchestratorDO base class
│   │   ├── sub-agent/               # WorkflowSubAgentDO base class
│   │   ├── registry/                # Domain Registry + Sub-Agent Registry readers
│   │   └── auth/                    # Tenant JWT + subscriber session auth
│   ├── langopay/                    # LangoPay payment layer
│   │   ├── a2a/                     # A2A server + client
│   │   ├── mcp/                     # MCP server
│   │   ├── orchestrator/            # Payment Orchestrator
│   │   ├── fraud/                   # Fraud Engine
│   │   └── daraja/                  # Daraja Adapter (only component touching Daraja)
│   ├── internal/                    # Kynes company agent layer
│   │   ├── ceo/                     # CEOAgentDO
│   │   ├── departments/             # Engineering, Finance, Sales, Ops, Compliance agents
│   │   └── platform-engineering/   # Self-building platform agents
│   ├── shared/                      # Cross-cutting utilities
│   │   ├── auth/                    # Shared auth helpers (JWT, JWKS, CF Access)
│   │   ├── db/                      # queryPlatformDB, queryDomainDB helpers
│   │   ├── r2/                      # R2 sync utilities (adapted from moltworker)
│   │   ├── kv/                      # KV helpers (session cache, registry cache)
│   │   └── logging.ts               # Structured logging with correlation ID
│   └── types.ts                     # KynesEnv interface (analogous to MoltbotEnv)
│
└── skills/                          # Skill packs (synced to R2 at deploy)
    ├── langopay-payment/
    ├── document-generation/
    ├── sms-reminder/
    ├── calendar-scheduling/
    ├── bulk-payroll/
    ├── inventory-management/
    ├── kyc-lite/
    ├── kyc-full/
    ├── whatsapp-templates/
    ├── ussd-menus/
    └── analytics-export/
```

---

## Key Patterns

### 1. The moltworker Pattern — Thin Worker + Stateful DO

The core runtime pattern (from moltworker):

```
Inbound channel message
  │
  ▼
Cloudflare Worker (stateless, Hono router)
  │  verify sig → normalize → resolve channel surface → inject correlationId
  ▼
Durable Object (stateful)
  │  maintain context → process step → call tools → checkpoint to D1
  ▼
Response back to channel
```

**The Worker is thin.** It does: signature verification, normalization, routing, rate limiting. Nothing else. All business logic lives in DOs.

**The DO is the runtime.** It persists state across requests, manages the lifecycle of sub-agents, and calls tools.

This translates directly from moltworker:
- moltworker's `Sandbox` DO (manages one OpenClaw process) → Kynes `DomainOrchestratorDO` (manages one user's domain session)
- moltworker's `ensureMoltbotGateway()` → Kynes `ensureSubAgent()` (find or spawn the right workflow DO)
- moltworker's `waitForProcess()` → Kynes `waitForStep()` (poll long-running workflow state)

### 2. The Two-Product Architecture — Payment Isolation

```
MAP Domain Agent (DomainOrchestratorDO)
  │
  │  A2A delegation (External A2A — full OAuth2)
  │  POST https://api.langopay.co/a2a
  ▼
LangoPay A2A Server
  │
  ▼
Daraja APIs  ←  ONLY LangoPay touches this
```

**MAP agents are A2A clients. LangoPay is the A2A server.**
No MAP agent holds `ANTHROPIC_API_KEY`-equivalent Daraja credentials. LangoPay holds a single Safaricom ISV certification for the whole platform.

### 3. The Orchestrator + Sub-Agent Model

Each domain is NOT a single agent. It is a suite:

```
DomainOrchestratorDO  (1 per tenant × domain × user)
  └─ resolves subscriber identity
  └─ classifies intent
  └─ routes to sub-agent
  └─ delegates payment to LangoPay

WorkflowSubAgentDO  (1 per active workflow instance)
  └─ named: "{tenantId}:{subAgentId}:{workflowId}"
  └─ owns one workflow (e.g., re.rent-collection)
  └─ executes steps, checkpoints to D1
  └─ calls tools (payment, document, SMS, data)
  └─ survives hibernation + channel switches
```

Sub-agents are looked up in the Sub-Agent Registry at runtime, not hardcoded. New sub-agents = new registry entries.

### 4. The Domain Registry — No Hardcoded Domains

The core Worker contains zero domain-specific logic. All domain definitions live in D1:

```
domain_registry        → what domains exist, what DB they use, what skill packs
sub_agent_registry     → what sub-agents exist per domain, their tools, workflow class
tenant_sub_agents      → which sub-agents a tenant has enabled + any custom config
```

Adding domain 11 = insert registry rows + create domain D1 + publish skill packs. Zero core code changes.

### 5. Skills as R2-Mounted Runtime Extensions

From moltworker's `skills/cloudflare-browser/` pattern:

- Skill packs live in R2 at `skills/{pack-name}/`
- Sub-agents declare which skill packs they need in the Sub-Agent Registry
- `buildTenantEnvVars()` resolves the list and passes `ENABLED_SKILL_PACKS` to the DO
- DO loads skill packs at initialization — tool definitions, prompt fragments, step templates
- Updating a skill = R2 put. No Worker redeployment.

### 6. Per-Tenant Secret Injection (from moltworker's buildEnvVars())

```
buildTenantEnvVars(tenantId, domainId, subAgentId)
  │
  ├─ reads from KV: tenant_secrets:{tenantId}:*
  ├─ reads from D1: tenant_config (non-sensitive settings)
  └─ returns TenantEnvVars scoped to only what this sub-agent needs
```

A payment sub-agent gets A2A credentials. A document sub-agent gets R2 path. A comms sub-agent gets channel tokens. Nothing more. **Never give a sub-agent secrets it doesn't need for its current step.**

### 7. The Two Channel Planes

The Ingress Worker routes every message to either:

**Kynes-internal:** LangoPay direct users, Kynes Ops team, company agents (CEO Agent, department agents, platform engineering agents). These never touch a tenant DO.

**Tenant plane:** Each T2 tenant has their own isolated channel surface (WhatsApp number, USSD code, Telegram bot). The `channel_surfaces` KV lookup maps the receiving channel identifier to a `{tenantId, domainId}` pair.

**Critical:** `tenantId` is ALWAYS derived from the `channel_surfaces` lookup, never from user input.

### 8. Multi-Tenant Isolation Rules

| Layer | Rule |
|---|---|
| DO keys | Always `{tenantId}:...` as first segment |
| D1 queries | Always `WHERE tenant_id = ?` — enforced in `queryDomainDB()` helper |
| R2 paths | Always `tenants/{tenantId}/...` prefix |
| KV secrets | Always `tenant_secrets:{tenantId}:{name}` |
| Env vars | `buildTenantEnvVars()` only returns secrets for the specified `tenantId` |

### 9. PIN Handling (Hard Rule)

PIN redaction runs BEFORE any persistence on every inbound message:

```typescript
// Detection patterns (from 05-technical-design.md §8.3)
// /\b(pin|mpesa pin|m-pesa pin)\b.*\b\d{4,6}\b/i
// /\b\d{4}\b/ (if in direct response to payment challenge)

// Action on detection:
// 1. Redact body → replace match with "****"
// 2. Emit PIN_DISCLOSURE_ATTEMPT audit event
// 3. Invalidate current payment flow
// 4. Respond: "Never share your M-Pesa PIN in chat. Enter it only on the M-Pesa prompt on your phone."
// 5. Do NOT persist original body
```

### 10. Auth Chain Summary

```
Channel message → webhook sig verify (Ingress Worker)
  → subscriber identity resolve (OrchestratorDO)
  → subscriber session token validate (KV, short-lived)
  → for admin routes: CF Access JWT or tenant admin JWT validate
  → for payment steps: External A2A OAuth2 token (scoped: tenant, agent, operation)
  → LangoPay: validate A2A JWT (iss, aud, tenant_id, scope)
  → Daraja: LangoPay OAuth token (cached in KV, 3599s TTL)
  → STK Push → user enters PIN on phone (outside our boundary)
```

No step can be skipped. No trust is implicit between components.

---

## The Company Agents (Kynes-Internal Plane)

Kynes.ai is operated by its own agents. These are not tenant agents — they are Kynes company operations agents running on the Kynes-internal channel plane.

The apex agent is the **CEO Agent** (`CEOAgentDO` singleton). It coordinates:
- Engineering Agent → Platform Engineering Agents (self-building platform loop)
- Finance Agent → billing, revenue tracking
- Sales Agent → tenant pipeline, onboarding
- Customer Success Agent → tenant health, support escalation
- Compliance Agent → audit log monitoring, CBK/CA reporting
- Ops Agent → infrastructure health, incident response

**Human-in-the-Loop gates (non-negotiable):**
- Any financial commitment > KES 50,000 → requires founder approval
- Suspending a tenant → requires founder approval
- Production deployment → ALWAYS requires human approval, no exceptions
- PR merge → requires human engineer review
- Regulatory compliance matters → CEO Agent escalates immediately to founder

For full company agent details → `03-worker-runtime-design.md §11`

---

## Document Map

Use this to find the right document for your task:

| Question | Document |
|---|---|
| How does the runtime work? How are DOs structured? | `03-worker-runtime-design.md` |
| How does the overall system fit together? | `02-system-architecture.md` |
| How do Orchestrator + Sub-Agents work per domain? | `04-domain-subagent-architecture.md` |
| What is the full technical spec for auth, PIN, payments? | `05-technical-design.md` |
| What are the sequence flows for each channel? | `06-sequence-diagrams.md` |
| What to do in an incident? | `07-security-reliability-runbook.md` |
| What does a term mean? | `01-glossary.md` |
| What pattern did we adopt from moltworker? | `moltworker/AGENTS.md` and `moltworker/src/` |

**For new domains or sub-agents:** Read `03-worker-runtime-design.md §4` (Domain Registry) and `§12.3` (automated domain addition flow).

**For payment-related changes:** Read `05-technical-design.md §8` (PIN handling), `§9` (payment flow), `§11` (API contracts) — and verify you are NOT adding Daraja calls outside LangoPay.

**For security changes:** Read `02-system-architecture.md §8` (trust model), `§9` (auth architecture), `§10` (PIN architecture) before touching any auth or payment boundary.

---

## Commands

```bash
# Install dependencies
npm install

# Local development (Wrangler dev server)
npm run dev         # starts the Worker locally

# Build (Worker + client assets)
npm run build

# Type check
npm run typecheck

# Run tests
npm test

# Deploy to staging
npm run deploy:staging

# Deploy to production — REQUIRES human approval before running
npm run deploy:production

# Set a secret
npx wrangler secret put SECRET_NAME

# Set a tenant secret (scoped)
npx wrangler secret put TENANT_SECRETS  # then key format: tenant_secrets:{tenantId}:{name}
```

---

## Testing

Tests use Vitest. Test files colocated with source (`*.test.ts`).

**Required test coverage for all new code:**
- Auth middleware: verify sig, reject bad sig, extract tenant from channel surface
- Domain Registry: lookup, cache hit, cache miss
- `buildTenantEnvVars()`: correct scoping per sub-agent type, no credential leakage
- PIN redaction middleware: detection, redaction, audit event emission, false positive cases
- Idempotency: duplicate payment request returns existing transaction state
- DO key namespacing: correct key format, no cross-tenant key construction
- Sub-agent lifecycle: spawn, resume in-flight, expire, alarm-triggered reminder

**Test tenant isolation:** Each test that touches D1 or KV must use a unique `tenant_id` per test run (e.g., `test_${Date.now()}`). Never share tenant data between tests.

**Moltworker test pattern reference:** See `moltworker/src/auth/*.test.ts`, `moltworker/src/gateway/*.test.ts` for the testing style to follow.

---

## Code Style

- TypeScript strict mode throughout
- Hono.js for all HTTP routing in Workers
- Prefer explicit types over inference for function signatures
- Keep Worker route handlers thin — extract all logic to DO methods or shared modules
- Use `c.json()`, `c.html()`, `c.text()` for all Hono responses
- Structured logging: every log entry must include `correlationId`, `tenantId` (if applicable), and `component`
- Never use `console.log` in production paths — use the structured logger
- All SQL queries go through `queryDomainDB()` or `writeDomainDB()` helpers — never raw SQL in route handlers
- All R2 paths must use the helper functions that enforce the `tenants/{tenantId}/` prefix

---

## Security

> **This is a financial services platform handling real M-Pesa transactions.** Security failures have direct monetary and legal consequences. Treat every security rule as a hard constraint.

### OWASP Top 10 Mitigations Applied

| Threat | Our Control |
|---|---|
| Broken Access Control | `tenant_id` on all DB rows; DO key namespacing; `buildTenantEnvVars()` scoping |
| Cryptographic Failures | TLS in transit; KV encrypted at rest; LangoPay A2A short-lived JWTs |
| Injection | Parameterized queries via `queryDomainDB()` helper; no raw SQL; webhook sig verification prevents payload injection |
| Insecure Design | PIN never collected; payment authorization only via STK PIN on device |
| Security Misconfiguration | Secrets via Wrangler secrets only; `DEBUG_ROUTES` gated; `DEV_MODE` never enabled in production |
| Identification / Auth Failures | Multi-layer auth (channel sig → subscriber session → A2A JWT → Daraja OAuth); JWKS cached not hardcoded |
| Software / Data Integrity | Idempotency keys; append-only audit log; payment state machine (no backward transitions) |
| Security Logging Failures | Audit event on EVERY trust boundary crossing; `PIN_DISCLOSURE_ATTEMPT` event; `correlationId` on all events |
| SSRF | No user-controlled URLs in Worker fetch calls; tenant tool URLs validated against allowlist |

### Sensitive Env Vars (from moltworker MoltbotEnv pattern → KynesEnv)

```
# Payment rail — LangoPay Daraja Adapter ONLY
DARAJA_CONSUMER_KEY         ← only in LangoPay worker
DARAJA_CONSUMER_SECRET      ← only in LangoPay worker
DARAJA_SHORTCODE            ← only in LangoPay worker

# LangoPay A2A — per-tenant, stored in KV not in wrangler secrets
LANGOPAY_A2A_CLIENT_SECRET  ← in KV: tenant_secrets:{tenantId}:a2a_secret

# Channel tokens — per-tenant, stored in KV
WHATSAPP_ACCESS_TOKEN       ← in KV: tenant_secrets:{tenantId}:whatsapp_token
TELEGRAM_BOT_TOKEN          ← in KV: tenant_secrets:{tenantId}:telegram_token

# Platform-level (in wrangler secrets)
KYNES_JWT_SECRET            ← Worker-level secret for internal JWT signing
CF_ACCESS_TEAM_DOMAIN       ← CF Access for admin routes
CF_ACCESS_AUD               ← CF Access audience tag
KYNES_INTERNAL_SECRET       ← gating /debug/* and internal-only routes
```

---

## Architecture Diagram

```
KYNES.AI PLATFORM
─────────────────────────────────────────────────────────────

KYNES-INTERNAL CHANNELS          TENANT CHANNELS (per T2 SME)
  Kynes Ops, CEO Agent             WhatsApp / Telegram / USSD / Web
  LangoPay Direct                  (isolated per tenant)
          │                                │
          └──────────────┬─────────────────┘
                         │
                         ▼
              ┌──────────────────────────┐
              │  INGRESS WORKER (Hono)   │
              │  sig verify · normalize  │
              │  channel surface lookup  │
              │  rate limit · correlID   │
              └──────┬──────────┬────────┘
                     │          │
          ┌──────────┘          └──────────────┐
          ▼                                    ▼
  KYNES-INTERNAL PLANE              TENANT PLANE
  ┌─────────────────────────┐       ┌─────────────────────────────────┐
  │ CEOAgentDO (singleton)  │       │ DomainOrchestratorDO            │
  │ DeptAgentDOs            │       │ (1 per tenant × domain × user)  │
  │ PlatformEngineeringDO   │       │                                 │
  │ LangoPayDirectDO        │       │  └─ WorkflowSubAgentDO (×N)     │
  └─────────────────────────┘       │     (1 per active workflow)     │
                                    └────────────┬────────────────────┘
                                                 │
                                    External A2A (OAuth2)
                                                 │
                                    ┌────────────▼────────────────────┐
                                    │  LANGOPAY LAYER                 │
                                    │  A2A Server                     │
                                    │  MCP Server                     │
                                    │  Payment Orchestrator           │
                                    │  Fraud Engine                   │
                                    │  Daraja Adapter  ←── ONLY HERE  │
                                    └────────────┬────────────────────┘
                                                 │
                                    ┌────────────▼────────────────────┐
                                    │  SAFARICOM DARAJA                │
                                    │  api.safaricom.co.ke             │
                                    └─────────────────────────────────┘

SHARED INFRASTRUCTURE
  Platform D1    Domain D1s (×10+)    KV (cache/secrets)
  R2 (skills, tenant data, KYC)       Queues + DLQ
  AI Gateway (LLM routing)            Workers AI (near-zero cost inference)
  Smile Identity (KYC)                Analytics Engine
```

---

## Development Notes

- **DEV_MODE** — set `DEV_MODE=true` to skip CF Access auth and bypass live STK push (maps tenant sandbox_mode). NEVER set in production.
- **Skill pack changes** take effect on next DO initialization — no Worker redeploy needed.
- **Domain Registry cache** (KV TTL: 60s) — changes to the registry appear within 60s without deploy.
- **CLI commands against DOs** have 10–15s overhead (WebSocket connection) — same pattern as moltworker's `CLI_TIMEOUT_MS = 20000`.
- **DO alarms** are used for long-running workflow reminders (overdue rent, pending onboarding step) — set via `state.storage.setAlarm()`, handled in `alarm()` method.
- **R2 sync** checkpoints to R2 after each significant workflow step — not just at completion. Pattern from moltworker's `syncToR2()`.
