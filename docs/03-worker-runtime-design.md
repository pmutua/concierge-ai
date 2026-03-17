# Kynes MAP — Worker Runtime & Multi-Tenant Agent Architecture Design

| Field | Value |
|---|---|
| Document | Worker Runtime & Multi-Tenant Agent Architecture |
| Version | 1.0 |
| Date | March 2026 |
| Status | Design — Awaiting Engineering Sign-Off |
| Authors | Platform Architecture |
| Classification | CONFIDENTIAL — Internal Engineering & Leadership |
| Source Reference | moltworker (OpenClaw/Cloudflare Sandbox pattern), 02-system-architecture.md, 04-domain-subagent-architecture.md |

---

## Table of Contents

1. [Document Purpose](#1-document-purpose)
2. [Full Context Audit — Everything We Are Building](#2-full-context-audit)
3. [The moltworker → Kynes MAP Pattern Translation](#3-moltworker-pattern-translation)
4. [The Domain Registry — Open-Ended Scale](#4-domain-registry)
5. [The Two Channel Planes — Kynes-Internal vs Tenant](#5-two-channel-planes)
6. [The Agent Runtime Model — Orchestrator + Sub-Agents](#6-agent-runtime-model)
7. [Tools on Agents](#7-tools-on-agents)
8. [The Reusability Architecture — Three Layers](#8-reusability-architecture)
9. [Multi-Tenant Isolation](#9-multi-tenant-isolation)
10. [The Data Architecture — Platform DB + Per-Domain DB](#10-data-architecture)
11. [The Kynes Company Agent Layer — Internal Operations](#11-kynes-company-agents)
12. [The Self-Building Platform — Platform Engineering Agents](#12-self-building-platform)
13. [Auth Chain End-to-End](#13-auth-chain)
14. [R2 Storage Layout](#14-r2-storage-layout)
15. [Env Var Injection — Per-Tenant Secret Model](#15-env-var-injection)
16. [Architecture Decision Records](#16-adrs)

---

## 1. Document Purpose

This document defines the complete runtime architecture for Kynes MAP — the Worker structure, Durable Object model, channel routing, multi-tenant isolation, domain extensibility, data design, and the Kynes company's own internal agent operations layer.

It serves three purposes:

1. **Pattern translation** — Translates the proven moltworker/OpenClaw patterns (Cloudflare Sandbox + Durable Objects + R2 sync + skills + auth) into Kynes MAP's multi-tenant, multi-domain, multi-sub-agent architecture.

2. **Engineering source of truth** — Every structural decision about how the runtime works, how domains scale, how tenants are isolated, how data is stored, and how the platform evolves is documented here.

3. **Internal operations design** — Defines the agent layer that runs Kynes.ai itself as a company: the CEO Agent hierarchy and the Platform Engineering Agents that continuously build the system autonomously with humans in the loop.

This document does **not** contain implementation code. It is a design document to be used as the implementation reference.

---

## 2. Full Context Audit

### 2.1 The Two Products

**Kynes MAP** — Multi-Agent Platform for East African SMEs. Delivers domain-specific AI agent suites across 10+ business domains. Routes via WhatsApp, Telegram, USSD, Web. Every domain is a product suite: an Orchestrator + a set of Sub-Agents each owning a distinct workflow.

**LangoPay** — Payment Intelligence Agent. The sole M-Pesa execution layer for the entire platform. No domain agent touches Daraja. Every payment is delegated to LangoPay via A2A protocol. LangoPay is also a standalone publicly-discoverable A2A service.

### 2.2 The Three Actor Tiers

```
T1 — Kynes.ai Platform
     Owns infrastructure, billing, marketplace, company operations
          │
          │ deploys + configures
          ▼
T2 — SME / Business (Tenant)
     The hotel, clinic, landlord, SACCO — pays Kynes SaaS fee
     Configures their domain suite, adds custom sub-agents
          │
          │ invites + configures
          ▼
T3 — End-User Subscriber
     The guest, patient, tenant, member — uses agent via channel
     Onboards via Onboarding Sub-Agent, gets personalized access
```

### 2.3 Channels — Two Planes

**Kynes Internal Channels** — Operated by Kynes.ai directly:
- LangoPay public WhatsApp (direct user payments, no domain context)
- Kynes Ops Telegram (internal team bot)
- Internal Web dashboard channels
- CEO Agent and department agents communicate here

**Tenant Channels** — Each T2 tenant gets their own isolated surface:
- Their own WhatsApp Business number (or shared with routing)
- Their own USSD short code (or Africa's Talking sub-codes)
- Their own Telegram bot
- A branded web widget

The ingress Worker must deterministically know: *"Is this message for Kynes-internal, or for tenant X's domain suite?"*

### 2.4 What Domains Look Like at Runtime

Each domain is NOT a single agent. It is a **Domain Suite**:

```
DOMAIN SUITE (e.g., Real Estate)
  └─ Domain Orchestrator DO        ← receives all messages for this domain+tenant+user
       ├─ resolves subscriber identity
       ├─ parses intent
       ├─ routes to sub-agent
       └─ delegates payment to LangoPay via A2A

       Sub-Agent DOs (one per active workflow instance):
         re.onboarding                ← LONG_RUNNING
         re.rent-collection           ← SINGLE_TURN
         re.maintenance               ← MULTI_TURN
         re.lease-management          ← LONG_RUNNING
         re.statements                ← SINGLE_TURN
         re.property-listing          ← MULTI_TURN
         re.inspection                ← MULTI_TURN
         re.analytics                 ← SINGLE_TURN
         [tenant-custom-sub-agent]    ← optionally added by T2 tenant
         [marketplace-sub-agent]      ← installed from Kynes marketplace
```

**Tenants are not limited to Kynes-provided sub-agents.** A T2 tenant can:
- Configure custom sub-agents from the no-code builder
- Install sub-agents from the marketplace
- (Advanced) Provide their own sub-agent logic via the developer API

**Domains are not limited to the initial 10.** Adding domain 11, 12, N requires:
- A registry entry only — no core Worker code changes
- A domain DB schema
- A set of skill packs

### 2.5 moltworker as the Foundational Pattern

moltworker is a Cloudflare Worker that runs OpenClaw (an AI assistant gateway) in a Cloudflare Sandbox container. It demonstrates the exact runtime pattern Kynes MAP needs:

- **One Worker, one Durable Object** — thin Worker proxies to a persistent, stateful runtime in a DO
- **Process lifecycle management** — find existing process / start new one / wait for ready
- **R2 for persistence** — config, workspace, skills synced via rclone
- **Skills as runtime extensions** — `/skills/` directory mounted at boot, extending capabilities without code changes
- **Env var injection** — secrets passed to the running process at start, not hardcoded
- **CF Access JWT auth** — middleware protecting admin routes, verifying identity at the boundary

Kynes MAP adapts these patterns at multi-tenant, multi-domain scale.

---

## 3. moltworker → Kynes MAP Pattern Translation

| moltworker Concept | File / Function | Kynes MAP Equivalent |
|---|---|---|
| `Sandbox` Durable Object | `src/index.ts` | `DomainOrchestratorDO` — one per (tenant × domain × user) |
| Container process (OpenClaw gateway) | `src/gateway/process.ts` | `WorkflowSubAgentDO` — one per active workflow instance |
| `findExistingMoltbotProcess()` | `gateway/process.ts` | Orchestrator: check if a sub-agent workflow is already in-flight for this user |
| `ensureMoltbotGateway()` — start or reuse | `gateway/process.ts` | Orchestrator: `ensureSubAgent()` — find or spawn the correct sub-agent for the resolved intent |
| `waitForProcess()` — wait for port | `gateway/utils.ts` | Sub-agent `waitForStep()` — long-running workflows can be polled for completion |
| `skills/` directory dropped into container | `Dockerfile`, `skills/` | Per-domain skill packs mounted into sub-agent at runtime (`langopay-payment`, `document-generation`, `sms-reminder`, etc.) |
| `buildEnvVars()` — secret injection | `gateway/env.ts` | `buildTenantEnvVars()` — per-tenant secret injection (channel tokens, A2A credentials, domain config) |
| `syncToR2()` / `ensureRcloneConfig()` | `gateway/sync.ts`, `gateway/r2.ts` | Per-tenant R2 sync: agent config, conversation history, domain data — bucketed `tenants/{tenantId}/{domain}/` |
| CF Access JWT middleware (admin routes) | `auth/middleware.ts`, `auth/jwt.ts` | Tenant admin JWT middleware (Orchestrator admin routes) + subscriber session token (sub-agent facing routes) |
| `DEV_MODE` bypass | `src/types.ts` | Per-tenant `sandbox_mode` flag — test without live M-Pesa STK push |
| `MOLTBOT_GATEWAY_TOKEN` (gateway token) | `src/types.ts` | Per-tenant scoped A2A token (Orchestrator → LangoPay) |
| Single `Sandbox` DO binding (wrangler.jsonc) | `wrangler.jsonc` | Multiple DO bindings: `DomainOrchestratorDO`, `WorkflowSubAgentDO`, `KynesInternalAgentDO` |
| Hono router (index.ts) | `src/index.ts` | Shared Ingress Worker (Hono) — routes all channels across all tenants + Kynes-internal |
| `/_admin/*` routes (Cloudflare Access) | `routes/admin.ts` | `/admin/{tenantId}/*` — tenant admin console, CF Access protected |
| `/api/*` routes (device management) | `routes/api.ts` | `/api/{tenantId}/agents/*` — per-tenant agent management, subscriber management |
| `/debug/*` routes | `routes/debug.ts` | `/debug/*` — Kynes-internal only, gated by `KYNES_INTERNAL_SECRET` |
| `start-openclaw.sh` startup script | `start-openclaw.sh` | Per-domain `start-{domain}-orchestrator.sh` (or unified `start-agent.sh` with domain param) |
| Single container image (Dockerfile) | `Dockerfile` | Per-domain container image (or unified image with domain skill pack selection at start) |
| `R2_BUCKET_NAME` | `src/config.ts` | `PLATFORM_R2_BUCKET` (shared) + `TENANT_R2_BUCKET` (per-tenant isolation) |
| `CF_ACCESS_TEAM_DOMAIN` + `CF_ACCESS_AUD` | `src/types.ts` | Same, plus `TENANT_ADMIN_AUD` per tenant for their admin portal |
| JWKS caching | `auth/jwks.ts` | Same pattern — cache JWKS per issuer in KV |
| `observability: enabled` in wrangler | `wrangler.jsonc` | Same — Cloudflare Logpush + Workers Tail for all agents |

---

## 4. Domain Registry — Open-Ended Scale

### 4.1 The Core Principle

**No domain logic is hardcoded in the core Worker.** The Worker reads a registry. Adding domain 11 means:
- Insert a record into the Domain Registry (D1)
- Define the domain's sub-agent list (Sub-Agent Registry)
- Create the domain's D1 schema
- Publish the domain's skill packs to R2

Zero changes to core Worker code.

### 4.2 Domain Registry Schema

```
domain_registry
  id              TEXT PRIMARY KEY    -- e.g., 'real-estate'
  name            TEXT                -- e.g., 'Real Estate'
  description     TEXT
  status          TEXT                -- 'active' | 'beta' | 'deprecated'
  db_binding      TEXT                -- D1 binding name: 'REAL_ESTATE_DB'
  skill_packs     JSON                -- ['langopay-payment', 'document-generation', 'sms-reminder']
  default_sub_agents JSON             -- list of sub-agent IDs enabled by default
  min_plan        TEXT                -- which Kynes subscription plan required
  created_at      TEXT
  updated_at      TEXT
```

### 4.3 Sub-Agent Registry Schema

```
sub_agent_registry
  id              TEXT PRIMARY KEY    -- e.g., 're.rent-collection'
  domain_id       TEXT                -- FK → domain_registry
  name            TEXT                -- 'Rent Collection'
  workflow_class  TEXT                -- 'ADMIN_ONLY' | 'SUBSCRIBER_FACING' | 'BOTH'
  workflow_type   TEXT                -- 'SINGLE_TURN' | 'MULTI_TURN' | 'LONG_RUNNING'
  trigger_intents JSON                -- NLP intent labels that route here
  skill_packs     JSON                -- sub-agent-specific skill packs
  tools           JSON                -- MCP tool names this sub-agent exposes
  langopay_calls  JSON                -- payment operations this sub-agent can initiate
  access_roles    JSON                -- which subscriber roles can trigger this
  source          TEXT                -- 'kynes' | 'marketplace' | 'custom'
  author_id       TEXT                -- NULL for kynes-native; marketplace developer ID
  schema_version  TEXT
  created_at      TEXT
```

### 4.4 Tenant Sub-Agent Configuration

Each tenant activates sub-agents from the registry and can add their own:

```
tenant_sub_agents
  id              TEXT PRIMARY KEY
  tenant_id       TEXT                -- FK → tenants
  sub_agent_id    TEXT                -- FK → sub_agent_registry (NULL if fully custom)
  is_custom       BOOLEAN             -- tenant-defined, not from registry
  custom_config   JSON                -- overrides: prompts, limits, enabled steps
  custom_tools    JSON                -- additional tools this tenant adds to the sub-agent
  enabled         BOOLEAN
  created_at      TEXT
```

This is how tenant extensibility works: they can activate any registered sub-agent, configure it, add tools, or define completely custom sub-agents through the no-code builder.

---

## 5. The Two Channel Planes

### 5.1 The Routing Decision

Every inbound message hits the shared Ingress Worker. The first decision is always:

```
Is this message destined for a Kynes-internal agent, or a tenant's domain suite?
```

This is resolved by the **channel surface identifier** — a combination of the receiving phone number, webhook path, or API key that maps to either:
- A `KynesInternalChannelConfig` record (Kynes company channels)
- A `TenantChannelConfig` record (a specific tenant + domain)

### 5.2 Kynes-Internal Channel Plane

Kynes operates its own agents for:

| Channel Surface | Purpose | Routed To |
|---|---|---|
| LangoPay public WhatsApp number | Direct user payments (standalone LangoPay product) | `LangoPayDirectAgentDO` |
| Kynes Ops Telegram bot | Internal team notifications, alerts, approvals | `KynesOpsAgentDO` |
| CEO Agent channel (internal) | Company-level decisions, approvals | `CEOAgentDO` |
| Platform Engineering channel | Build system, deployment, QA agents | `PlatformEngineeringAgentDO` |
| Kynes Web portal chat | Prospect demos, onboarding of new T2 tenants | `TenantOnboardingAgentDO` |

### 5.3 Tenant Channel Plane

Each T2 tenant has an isolated channel surface:

```
tenant_channels
  id                  TEXT PRIMARY KEY
  tenant_id           TEXT
  channel_type        TEXT      -- 'whatsapp' | 'telegram' | 'ussd' | 'web'
  channel_identifier  TEXT      -- phone number / bot token / USSD code / widget ID
  domain_id           TEXT      -- which domain agent this channel maps to
  status              TEXT      -- 'active' | 'pending' | 'suspended'
  webhook_secret      TEXT      -- for signature verification
```

### 5.4 Ingress Routing Logic (Hono Worker)

```
Inbound message
  │
  ▼
[1] Verify webhook signature
     WhatsApp: X-Hub-Signature-256 against webhook_secret
     Telegram: validate bot token matches
     USSD:     validate Africa's Talking header

  │
  ▼
[2] Extract channel identifier
     WhatsApp: receiving phone number (Business Account)
     Telegram: bot username / token hash
     USSD:     serviceCode
     Web:      widget API key in Authorization header

  │
  ▼
[3] Lookup in channel_surfaces KV (fast lookup)
     → KynesInternalChannelConfig → route to Kynes internal DO
     → TenantChannelConfig        → route to tenant DomainOrchestratorDO

  │
  ▼
[4] Inject correlation ID, normalize payload, record ingress event

  │
  ▼
[5] Dispatch to target DO
```

### 5.5 Normalized Message Envelope

All channel-specific formats are normalized to a single envelope before reaching any DO:

```
NormalizedMessage {
  correlationId:    string         // e.g., "kynes_1741789423_abc123"
  channelType:      string         // 'whatsapp' | 'telegram' | 'ussd' | 'web'
  channelId:        string         // channel_surfaces.id
  tenantId:         string | null  // null for Kynes-internal
  domainId:         string | null  // null for Kynes-internal
  senderId:         string         // phone number / telegram user_id / session
  senderPhone:      string | null  // E.164 if available
  body:             string         // raw message text (pre-redaction)
  timestamp:        number
  isKynesInternal:  boolean
  metadata:         Record<string, unknown>  // channel-specific extras
}
```

---

## 6. The Agent Runtime Model

### 6.1 The DO Hierarchy

```
Ingress Worker (stateless Hono router)
  │
  ├─── Kynes Internal Plane
  │     ├─ CEOAgentDO             (1 singleton)
  │     ├─ DeptAgentDO            (1 per department: Eng, Product, Finance, etc.)
  │     ├─ PlatformEngineeringDO  (1 per build task)
  │     └─ LangoPayDirectDO       (1 per direct user)
  │
  └─── Tenant Plane
        └─ DomainOrchestratorDO   (1 per tenant × domain × user)
              │
              └─ WorkflowSubAgentDO  (1 per active workflow instance)
```

### 6.2 Durable Object Key Namespacing

**DomainOrchestratorDO:**
```
key: "{tenantId}:{domainId}:{userId}"
example: "t_abc123:real-estate:u_0712345678"
```

**WorkflowSubAgentDO:**
```
key: "{tenantId}:{subAgentId}:{workflowId}"
example: "t_abc123:re.onboarding:wf_uuid-v4"
```

**CEOAgentDO:**
```
key: "kynes-internal:ceo-agent:singleton"
```

**DeptAgentDO:**
```
key: "kynes-internal:dept:{deptId}:{taskId}"
example: "kynes-internal:dept:engineering:task_uuid"
```

### 6.3 DomainOrchestratorDO — Responsibilities

The Orchestrator is the entry point for every user interaction with a domain. It:

1. **Resolves subscriber identity** — maps `senderId` to a `subscriber` record (or triggers Onboarding if not yet subscribed)
2. **Applies PIN redaction** — inspects message body for PIN patterns before any persistence
3. **Parses intent** — calls LLM (via AI Gateway) to classify intent against the tenant's active sub-agent registry
4. **Checks access policy** — verifies the subscriber's role can trigger the resolved sub-agent
5. **Routes to sub-agent** — finds an existing in-flight WorkflowSubAgentDO or spawns a new one
6. **Holds conversation context** — maintains the user's session state, recent message history
7. **Handles admin routes** — admin-only operations (protected by tenant admin JWT)

State structure:
```
DomainOrchestratorDO state
  tenantId: string
  domainId: string
  userId: string
  subscriberProfile: {
    subscriberId: string
    role: 'subscriber' | 'admin' | 'operator'
    planTier: string
    kycStatus: string
  }
  conversationHistory: Message[]    // last N turns for LLM context window
  activeWorkflows: Map<subAgentId, workflowId>   // in-flight sub-agents
  lastActivity: number
```

### 6.4 WorkflowSubAgentDO — Responsibilities

Each WorkflowSubAgentDO owns exactly one workflow instance. It:

1. **Executes workflow steps** — each step is a defined, resumable unit of work
2. **Persists step results** — each step result is checkpointed to D1 before moving next
3. **Calls tools** — MCP tools, LangoPay A2A, domain DB queries, external APIs
4. **Manages long-running state** — survives DO hibernation, channel switches, user inactivity
5. **Sends reminders** — scheduled wakeups via Durable Object alarms for overdue workflows
6. **Reports back** — streams status updates to the Orchestrator

State structure:
```
WorkflowSubAgentDO state
  workflowId: string
  subAgentId: string              // e.g., 're.rent-collection'
  tenantId: string
  subscriberId: string
  currentStep: number
  totalSteps: number
  stepResults: Record<stepId, StepResult>
  context: Record<string, unknown>   // domain-specific payload
  startedAt: number
  lastActivityAt: number
  expiresAt: number                  // soft expiry; resume within window
  status: 'active' | 'waiting_user' | 'waiting_payment' | 'complete' | 'failed'
```

### 6.5 Sub-Agent Lifecycle (from moltworker process lifecycle)

```
Orchestrator receives intent
  │
  ▼
ensureSubAgent(subAgentId, subscriberId)
  │
  ├─ Check activeWorkflows map for existing in-flight workflow
  │     Found → resume: send new message to existing WorkflowSubAgentDO
  │
  └─ Not found → spawn:
        1. Generate workflowId (UUID)
        2. Create WorkflowSubAgentDO stub with namespaced key
        3. Call stub.initialize(config, context, tenantEnvVars)
        4. Register in activeWorkflows map
        5. WorkflowSubAgentDO executes Step 1, returns response
        6. Orchestrator delivers response to user via channel

Workflow completion or expiry
  │
  ├─ Complete → persist final state to D1, remove from activeWorkflows, archive DO
  └─ Expired  → DO alarm fires → send reminder to user via channel → extend or close
```

---

## 7. Tools on Agents

### 7.1 Tool Taxonomy

Agents in Kynes MAP have two types of tools:

**Runtime Tools (MCP-style)** — capabilities the agent can invoke during a conversation turn. Exposed via the LangoPay MCP server or per-domain tool registries.

**Workflow Tools** — structured, typed operations bound to specific workflow steps. Not general-purpose; they execute deterministic domain actions (create lease record, send USSD notification, query D1 for arrears).

### 7.2 Tools Per Agent Type

| Agent | Tools Available |
|---|---|
| **DomainOrchestratorDO** | `resolveSubscriber`, `classifyIntent`, `checkPolicy`, `routeToSubAgent`, `sendChannelMessage` |
| **WorkflowSubAgentDO (payment step)** | `initiateA2APayment` → LangoPay A2A, `queryPaymentStatus`, `issueReceipt` |
| **WorkflowSubAgentDO (document step)** | `generateDocument` (PDF lease, receipt, statement), `requestSignature`, `storeToR2` |
| **WorkflowSubAgentDO (comms step)** | `sendSMS`, `sendWhatsAppTemplate`, `sendUSSDPush`, `scheduleReminder` (DO alarm) |
| **WorkflowSubAgentDO (data step)** | `queryDomainDB`, `writeDomainDB`, `queryPlatformDB` (read-only), `lookupContact` |
| **WorkflowSubAgentDO (verification step)** | `runKYCCheck` (Smile Identity), `validateNationalID`, `checkSanctionsList` |
| **CEOAgentDO** | Full suite — see §11 |
| **PlatformEngineeringDO** | `readCodebase`, `writeCode`, `runTests`, `submitPR`, `deployToStaging`, `requestHumanReview` |

### 7.3 LangoPay MCP Tools Available to Sub-Agents

Sub-agents that initiate payments call LangoPay via **External A2A** (full OAuth2). LangoPay exposes these MCP tools to authorized callers:

| Tool | Operation |
|---|---|
| `send_mpesa` | C2B STK Push — send money |
| `pay_bill` | Paybill payment (CustomerPayBillOnline) |
| `buy_goods` | Till/Buy Goods payment |
| `buy_airtime` | Airtime top-up (self or other) |
| `check_balance` | M-Pesa account balance query |
| `check_transaction` | STK query / transaction status |
| `bulk_payroll` | B2C bulk disbursement (HR sub-agents, Finance sub-agents) |
| `request_reversal` | Initiate reversal (admin only, step-up auth required) |

### 7.4 Internal A2A vs External A2A for Tools

```
Sub-agent calling a domain DB tool     → Direct DO-to-D1 binding (no A2A, same Worker)
Sub-agent calling another sub-agent    → Internal A2A (short-lived internal JWT, <5ms)
Sub-agent calling LangoPay payment     → External A2A (full OAuth2 client credentials, <20ms)
Sub-agent calling Smile Identity KYC  → External HTTPS (scoped API key, via Workers fetch)
Sub-agent calling SMS gateway          → External HTTPS (Africa's Talking API key)
```

### 7.5 Tenant-Added Tools

A T2 tenant can add custom tools to their sub-agents via:
- **Tool URL** — a Cloudflare Worker URL they own that implements the MCP tool spec
- **No-code webhooks** — the builder allows mapping a workflow step to a webhook call (e.g., their existing HRMS system)

Tools added by tenants are scoped entirely to that tenant's sub-agents. No cross-tenant tool access.

---

## 8. Reusability Architecture — Three Layers

### 8.1 Layer 1 — Shared Core (written once, used by everything)

| Component | What It Does | Used By |
|---|---|---|
| Ingress Worker (Hono router) | Channel routing, signature verification, normalization | All tenants, all channels, all domains |
| `DomainOrchestratorDO` base class | Intent classify, identity resolve, sub-agent lifecycle | All 10+ domains — domain config is injected, not hardcoded |
| `WorkflowSubAgentDO` base class | Step execution, state checkpointing, tool dispatch | All sub-agents across all domains — steps are configured, not hardcoded |
| PIN redaction middleware | Detect and redact M-Pesa PIN patterns before persistence | Every inbound message without exception |
| Auth middleware suite | Webhook sig verify, tenant JWT, subscriber session, CF Access | Every request boundary |
| A2A client (→ LangoPay) | OAuth2 payment delegation | Every sub-agent with a payment step |
| `buildTenantEnvVars()` | Per-tenant secret injection at DO initialization | Every tenant agent startup |
| R2 sync logic | Persist tenant data, agent config, skills to R2 | All tenant DOs |
| Domain Registry reader | Load domain + sub-agent definitions at runtime | Orchestrator intent routing |
| Channel normalizer | Convert WhatsApp/Telegram/USSD/Web → `NormalizedMessage` | Ingress Worker |

### 8.2 Layer 2 — Composable Skill Packs (shared across domains, mixed in per sub-agent)

Skill packs are directories in R2 (`skills/{pack-name}/`) that sub-agents load at initialization. They extend the sub-agent's capabilities without changing the base class.

| Skill Pack | What It Provides | Used By |
|---|---|---|
| `langopay-payment` | A2A payment initiation, status polling, receipt generation | All 10 domains (all collect money) |
| `document-generation` | PDF generation for contracts, statements, receipts | Real Estate, Healthcare, Legal, HR, Finance |
| `sms-reminder` | Africa's Talking SMS scheduling and dispatch | Hospitality, Real Estate, Healthcare, Finance, Logistics |
| `calendar-scheduling` | Appointment/booking slot management | Hospitality, Healthcare, HR, Legal |
| `bulk-payroll` | B2C multi-recipient disbursement | HR & Staffing, Finance/SACCO, Logistics |
| `inventory-management` | Stock level tracking, reorder alerts | Retail, Agriculture, Hospitality |
| `kyc-lite` | Lightweight KYC (name, ID, phone) for subscriber onboarding | All domains (subscriber onboarding step) |
| `kyc-full` | Full Smile Identity biometric + AML | Finance/SACCO, Legal, high-value Real Estate |
| `whatsapp-templates` | Pre-approved Meta message templates | All domains on WhatsApp |
| `ussd-menus` | USSD screen builder and session manager | All domains on USSD |
| `analytics-export` | CSV/PDF export of domain analytics | All admin-facing sub-agents |
| Domain-specific pack | Logic unique to one domain | 1 domain only |

### 8.3 Layer 3 — Per-Tenant Config (no code, only data)

Everything that makes one tenant's deployment different from another's lives entirely in config records — not code:

```
tenant_config
  tenant_id
  channel_tokens:     { whatsapp_phone, telegram_bot_token, ussd_code }
  payment_config:     { paybill_number, till_number, business_short_code }
  agent_branding:     { name, welcome_message, logo_url, language_preference }
  enabled_domains:    ['real-estate']
  enabled_sub_agents: ['re.rent-collection', 're.maintenance', 're.statements']
  policy_limits:      { max_transaction_kes, daily_velocity_cap, require_step_up_above }
  sandbox_mode:       boolean
  langopay_a2a_client_id
  langopay_a2a_client_secret   (stored in KV encrypted, never in D1)
  plan_tier:          'starter' | 'growth' | 'enterprise'
```

**The result:** 10 tenants using Real Estate each have fully separate agent experiences, data isolation, payment credentials, branding, and policy limits — all driven by config. The Worker code is identical for all of them.

---

## 9. Multi-Tenant Isolation

### 9.1 Isolation Guarantees Required

- Tenant A's Orchestrator DO must never access Tenant B's data
- Tenant A's sub-agent must never see Tenant B's subscribers
- Tenant A's channel tokens must never be injected into Tenant B's agent
- A compromised Tenant A credential must not allow lateral movement to Tenant B

### 9.2 DO Key Isolation

All DOs are keyed with `tenantId` as the first segment. There is no shared DO between tenants. Every DO fetch is namespaced:

```
env.DomainOrchestratorDO.idFromName("{tenantId}:{domainId}:{userId}")
env.WorkflowSubAgentDO.idFromName("{tenantId}:{subAgentId}:{workflowId}")
```

A DO with a key that starts with `t_abc123:` can only be retrieved by code that already knows `t_abc123`. The Ingress Worker only passes the `tenantId` it resolved from the channel surface lookup — it never accepts a `tenantId` from user-supplied input.

### 9.3 R2 Bucket Layout (see §14 for full layout)

All tenant data is stored under `tenants/{tenantId}/`. The R2 binding is a single platform bucket. Access control is enforced at the service layer — no Worker ever lists or reads outside its own `tenants/{tenantId}/` prefix.

### 9.4 D1 Row-Level Isolation

Every table in every domain DB and the platform DB has a `tenant_id` column. Every query issued by a WorkflowSubAgentDO or OrchestratorDO includes `WHERE tenant_id = ?` as a mandatory predicate. This is enforced in the shared `queryDomainDB()` / `writeDomainDB()` tool implementation — raw SQL is never passed from domain logic.

### 9.5 Secret Isolation

Tenant secrets (channel tokens, A2A credentials) are stored in KV under `tenant_secrets:{tenantId}:{secret_name}`. They are loaded into the DO only at initialization via `buildTenantEnvVars()` and are held only in DO memory for the lifetime of that tenant's session. They are never written to logs, D1, or R2.

---

## 10. The Data Architecture

### 10.1 The Hybrid DB Model

```
┌────────────────────────────────────────────────────────────────┐
│ PLATFORM DB (shared D1 — bound to all Workers and DOs)         │
│                                                                │
│  users           tenants          subscribers                  │
│  tenant_channels domain_registry  sub_agent_registry           │
│  tenant_sub_agents                tenant_config                │
│  transactions    audit_log        payment_events               │
│  fraud_events    kyc_records      session_tokens               │
│  skill_packs     marketplace_listings                          │
└────────────────────────────────────────────────────────────────┘

┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ REAL_ESTATE_DB  │  │ HEALTHCARE_DB   │  │ HOSPITALITY_DB  │
│ (D1 per domain) │  │ (D1 per domain) │  │ (D1 per domain) │
│                 │  │                 │  │                 │
│ properties      │  │ patients        │  │ rooms           │
│ units           │  │ appointments    │  │ bookings        │
│ leases          │  │ prescriptions   │  │ guests          │
│ rent_schedules  │  │ visit_records   │  │ housekeeping    │
│ maintenance_    │  │ referrals       │  │ f_and_b_orders  │
│   tickets       │  │ insurance       │  │ rate_plans      │
└─────────────────┘  └─────────────────┘  └─────────────────┘

┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ FINANCE_DB      │  │ HR_DB           │  │ RETAIL_DB       │
│                 │  │                 │  │                 │
│ members         │  │ employees       │  │ products        │
│ savings_accts   │  │ shifts          │  │ inventory       │
│ loan_apps       │  │ payroll_runs    │  │ orders          │
│ disbursements   │  │ leave_records   │  │ suppliers       │
│ contributions   │  │ contracts       │  │ invoices        │
└─────────────────┘  └─────────────────┘  └─────────────────┘

┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ AGRICULTURE_DB  │  │ EDUCATION_DB    │  │ LOGISTICS_DB    │
│                 │  │                 │  │                 │
│ farms           │  │ students        │  │ shipments       │
│ crop_cycles     │  │ courses         │  │ routes          │
│ input_purchases │  │ fee_schedules   │  │ drivers         │
│ harvest_records │  │ exam_results    │  │ delivery_events │
│ market_prices   │  │ attendance      │  │ manifests       │
└─────────────────┘  └─────────────────┘  └─────────────────┘

┌─────────────────┐
│ LEGAL_DB        │
│                 │
│ cases           │
│ clients         │
│ court_dates     │
│ billing_hours   │
│ documents       │
└─────────────────┘
```

### 10.2 Platform DB — Core Tables

```sql
-- Every active user (T3 subscribers and T2 admins)
users (
  id TEXT PK, tenant_id TEXT, phone TEXT, email TEXT,
  role TEXT, kyc_status TEXT, created_at TEXT
)

-- T2 businesses / SMEs
tenants (
  id TEXT PK, name TEXT, plan_tier TEXT, status TEXT,
  created_at TEXT
)

-- T3 end-user subscribers per tenant per domain
subscribers (
  id TEXT PK, tenant_id TEXT, domain_id TEXT,
  user_id TEXT, role TEXT, plan_tier TEXT,
  onboarded_at TEXT, status TEXT
)

-- Financial transactions (all domains, all tenants)
transactions (
  id TEXT PK, tenant_id TEXT, subscriber_id TEXT,
  domain_id TEXT, sub_agent_id TEXT, workflow_id TEXT,
  type TEXT, amount_kes INTEGER, currency TEXT,
  mpesa_ref TEXT, daraja_request_id TEXT,
  status TEXT, idempotency_key TEXT,
  created_at TEXT, settled_at TEXT
)

-- Append-only audit trail
audit_log (
  id TEXT PK, tenant_id TEXT, actor_id TEXT, actor_type TEXT,
  action TEXT, resource_type TEXT, resource_id TEXT,
  correlation_id TEXT, ip TEXT, channel TEXT,
  before_state JSON, after_state JSON, timestamp TEXT
)
```

### 10.3 Adding a New Domain DB

When a new domain (e.g., `insurance`) is added:

1. Create a new D1 database named `insurance`
2. Define the domain schema (policies, claims, premiums, beneficiaries, etc.)
3. Add a wrangler binding `INSURANCE_DB` mapped to that D1 instance
4. Register `db_binding: 'INSURANCE_DB'` in the Domain Registry
5. The Orchestrator and sub-agents for this domain receive `INSURANCE_DB` at initialization via `buildTenantEnvVars()`

No changes to the platform DB, no changes to the core Worker.

### 10.4 Tenant Isolation Within Domain DBs

Every domain DB table includes `tenant_id TEXT NOT NULL`. The `queryDomainDB()` tool enforces this:

```
queryDomainDB(db, table, conditions, tenantId)
  → always appends WHERE tenant_id = ?tenantId
  → rejects any query that omits or overrides tenantId predicate
  → never exposes raw SQL to domain logic layer
```

---

## 11. Kynes Company Agents — Internal Operations Layer

### 11.1 Overview

Kynes.ai runs its own operations through AI agents in the same infrastructure it provides to customers. This is both a product dogfood practice and a genuine operational model. The company agent hierarchy mirrors a real company org chart.

```
┌─────────────────────────────────────────────────────────────────┐
│                    KYNES COMPANY AGENT LAYER                     │
│                   (Kynes-Internal Channel Plane)                 │
│                                                                  │
│         ┌──────────────────────────────────────────────┐        │
│         │              CEO AGENT (CEOAgentDO)           │        │
│         │  Head of all company agents                   │        │
│         │  Approves major decisions, sets priorities    │        │
│         │  Human founder kept in loop via WhatsApp/Web  │        │
│         └──────────────┬───────────────────────────────┘        │
│                        │                                         │
│    ┌───────────────────┼────────────────────────────────┐        │
│    ▼                   ▼                                ▼        │
│ ENG AGENT          PRODUCT AGENT               FINANCE AGENT     │
│ (builds system)    (plans roadmap)             (tracks revenue)  │
│    │                   │                                │        │
│    ▼                   ▼                                ▼        │
│ PLATFORM ENG       DESIGN AGENT               BILLING AGENT     │
│ AGENTS             (UX decisions)             (invoices, KPIs)  │
│                        │                                         │
│    ┌───────────────────┼────────────────────────────────┐        │
│    ▼                   ▼                                ▼        │
│ OPS AGENT          SALES AGENT              LEGAL AGENT         │
│ (infra, alerts)    (tenant pipeline)        (contracts, KYC)    │
│    │                                                             │
│    ▼                                                             │
│ CUSTOMER           COMPLIANCE AGENT                              │
│ SUCCESS AGENT      (regulatory, audit)                           │
└─────────────────────────────────────────────────────────────────┘
```

### 11.2 CEO Agent

The CEO Agent (`CEOAgentDO`) is the singleton apex of the company agent hierarchy.

**Responsibilities:**
- Receives escalated decisions from all department agents that exceed their autonomous authority threshold
- Synthesizes cross-department reports (revenue, pipeline, engineering progress, compliance status)
- Issues directives to department agents (prioritize this feature, pause this tenant, escalate this compliance matter)
- Keeps the human founder in the loop via a daily structured brief on WhatsApp and a real-time alert for P0 decisions

**Human-in-the-Loop Design:**
- All decisions above an authority threshold require human founder approval before execution
- The CEO Agent presents a structured decision brief: context, recommendation, options, risk
- Founder responds via WhatsApp (or Web dashboard) with approve / reject / modify
- Below the threshold, the CEO Agent can act autonomously and notifies the founder asynchronously

**Authority Thresholds (examples):**
```
Autonomous (no human approval needed):
  - Routine daily operational reports
  - Escalating a P1 incident to the engineering agent
  - Sending a scheduled tenant health-check digest

Human approval required:
  - Any financial commitment > KES 50,000
  - Suspending a tenant account
  - Publishing a new sub-agent to the marketplace
  - Deploying to production (beyond staging)
  - Any compliance matter flagged by Compliance Agent
  - Hiring/onboarding a new human team member
```

**Tools:**
- `readAllDeptReports` — pull latest report from each department agent
- `issueDeptDirective` — push a priority task to a department agent
- `sendFounderBrief` — format and send the daily brief via WhatsApp
- `requestFounderApproval` — present a decision for human sign-off
- `suspendTenant` (requires founder approval)
- `escalateCompliance` → Compliance Agent
- `queryPlatformDB` (read-only, cross-tenant aggregates only)
- `queryFinanceDashboard` → Finance Agent

### 11.3 Engineering Agent

**Responsibilities:**
- Monitors system health, error rates, latency SLOs
- Receives incident escalations from monitoring
- Directs Platform Engineering Agents (see §12) for build tasks
- Reviews and approves staging deployments

**Tools:**
- `queryObservabilityDashboard` — read Workers Tail, D1 metrics, error rates
- `triggerIncidentResponse` → Ops Agent
- `assignBuildTask` → PlatformEngineeringDO
- `approveStagingDeploy`
- `readGitHubPRStatus`

### 11.4 Finance Agent

**Responsibilities:**
- Tracks MRR, ARR, transaction volume, LangoPay revenue share
- Generates monthly P&L summaries
- Flags payment failures, refund requests, billing anomalies
- Reports to CEO Agent

**Tools:**
- `queryTransactionAggregates` (platform DB, cross-tenant aggregate read)
- `queryTenantBillingRecords`
- `generateFinancialReport` (PDF via document-generation skill pack)
- `flagBillingAnomaly` → CEO Agent

### 11.5 Sales Agent

**Responsibilities:**
- Manages top-of-funnel: prospect tracking, demo scheduling, trial activations
- Onboards new T2 tenants through the guided setup flow
- Sends follow-up sequences to prospects
- Reports conversion funnel to CEO Agent

**Tools:**
- `createTenantTrialAccount`
- `scheduleDemo` (calendar-scheduling skill pack)
- `sendProspectSequence` (WhatsApp template or email)
- `queryPipelineMetrics`
- `activateTenantSubscription`

### 11.6 Customer Success Agent

**Responsibilities:**
- Monitors tenant health scores (activity, payment volume, error rates)
- Proactively reaches out to low-health tenants
- Handles tier-1 support escalations from tenant admin channels
- Escalates complex issues to Engineering Agent

**Tools:**
- `queryTenantHealthMetrics`
- `sendTenantOutreach` (WhatsApp or email)
- `openSupportTicket`
- `escalateToEngineeringAgent`
- `querySubscriberCount` (per tenant)

### 11.7 Compliance Agent

**Responsibilities:**
- Monitors audit log for suspicious patterns
- Tracks KYC completion rates and AML flags
- Prepares CBK / CA compliance reports
- Flags any incident with regulatory implication to CEO Agent immediately

**Tools:**
- `queryAuditLog` (platform DB, read-only)
- `queryKYCStatus` (aggregate)
- `queryFraudEvents`
- `generateComplianceReport` (document-generation skill pack)
- `escalateToCEO` (immediate P0 for regulatory)
- `flagTenantForReview`

---

## 12. The Self-Building Platform — Platform Engineering Agents

### 12.1 Overview

The Kynes platform continuously builds and improves itself through a set of Platform Engineering Agents. These agents operate on the Kynes codebase autonomously, with a defined human approval gate before any production deployment.

This is the application of the moltworker/OpenClaw pattern to software engineering itself: an OpenClaw-like AI runtime running inside a Cloudflare Sandbox, with access to the codebase via R2/Git, executing the full engineering lifecycle — design → code → test → review → deploy.

```
┌────────────────────────────────────────────────────────────────────┐
│               PLATFORM ENGINEERING AGENT LOOP                      │
│                                                                     │
│  ENGINEERING AGENT (director)                                       │
│    │                                                                │
│    │  receives task (from CEO Agent / product roadmap / incident)   │
│    ▼                                                                │
│  DESIGN AGENT                                                       │
│    │  reads existing docs + code, produces technical design         │
│    │  → outputs design proposal (Markdown doc in R2)                │
│    ▼  [human review gate — Engineering Agent notifies founder]      │
│  CODE GEN AGENT                                                     │
│    │  reads design doc, writes TypeScript code                      │
│    │  → opens PR on GitHub                                          │
│    ▼                                                                │
│  REVIEW AGENT                                                       │
│    │  reads PR diff, checks security, correctness, style            │
│    │  → adds review comments, requests changes if needed            │
│    ▼  [human review gate — human engineer approves PR]              │
│  QA AGENT                                                           │
│    │  runs test suite against staging                               │
│    │  → reports test results, fails deployment if tests fail        │
│    ▼                                                                │
│  DEPLOY AGENT                                                       │
│    │  deploys to staging automatically                              │
│    │  → notifies Engineering Agent + CEO Agent of staging status    │
│    ▼  [human approval gate — REQUIRED before production deploy]     │
│  MONITOR AGENT                                                      │
│    │  watches production metrics post-deploy (30-min window)        │
│    │  → auto-rollback if error rate > threshold                     │
│    └─ reports to Engineering Agent                                  │
└────────────────────────────────────────────────────────────────────┘
```

### 12.2 PlatformEngineeringDO

Each active engineering task is a `PlatformEngineeringDO` instance:

```
PlatformEngineeringDO state
  taskId: string
  taskType: 'feature' | 'bug_fix' | 'new_domain' | 'new_sub_agent' | 'infra_change'
  assignedAgent: 'design' | 'codegen' | 'review' | 'qa' | 'deploy' | 'monitor'
  currentPhase: string
  designDocR2Key: string
  prUrl: string
  testResults: TestResult[]
  deploymentId: string
  phaseHistory: PhaseRecord[]
  humanApprovalRequired: boolean
  humanApprovalStatus: 'pending' | 'approved' | 'rejected'
  createdAt: number
  completedAt: number | null
```

### 12.3 Adding a New Domain — The Automated Path

When the CEO or Engineering Agent decides to add a new domain (e.g., Insurance), the Platform Engineering Agent loop handles it end-to-end:

```
Task: "Add Insurance domain"
  │
  ▼
Design Agent:
  - Reads existing domain architecture (04-domain-subagent-architecture.md)
  - Reads Domain Registry
  - Produces: insurance_domain_design.md (sub-agents, skill packs, DB schema)
  │
  [HUMAN REVIEW GATE: founder/CTO approves design]
  │
  ▼
Code Gen Agent:
  - Generates insurance DB schema SQL
  - Generates sub-agent step definitions
  - Generates skill pack config for insurance sub-agents
  - Opens PR on GitHub
  │
  ▼
Review Agent:
  - Reviews PR for security, correctness, style
  │
  [HUMAN REVIEW GATE: engineer approves PR]
  │
  ▼
QA Agent:
  - Creates test tenant with insurance domain enabled (sandbox mode)
  - Runs integration tests: sub-agent flows, DB isolation, R2 sync
  │
  ▼
Deploy Agent:
  - Deploys to staging → notifies Engineering Agent
  │
  [HUMAN APPROVAL GATE: CEO Agent requests founder sign-off for prod deploy]
  │
  ▼
Deploy Agent:
  - Deploys to production
  - Inserts Insurance domain into Domain Registry
  │
  ▼
Monitor Agent:
  - Watches error rates, latency for 30 minutes
  - Auto-rolls back if thresholds breached
```

### 12.4 Human-in-the-Loop Gates Summary

| Gate | Triggered By | Who Approves | How |
|---|---|---|---|
| Design approval | Design Agent completes design doc | Founder / CTO | WhatsApp message with design summary + approve link |
| PR approval | Code Gen Agent opens PR | Human engineer | GitHub PR review |
| Staging → Production | Deploy Agent completes staging | CEO Agent → requests founder sign-off | WhatsApp brief: what changed, test results, risks |
| P0 incident response | Monitor Agent / Compliance Agent | CEO Agent notifies founder immediately | WhatsApp P0 alert + action options |
| Authority threshold | Any dept agent decision above limit | Founder | CEO Agent decision brief via WhatsApp |

---

## 13. Auth Chain End-to-End

```
INBOUND MESSAGE
    │
    ▼
[Ingress Worker]
  Step 1: Verify webhook signature
    WhatsApp: HMAC-SHA256 of body with webhook_secret
    Telegram: check token hash
    USSD:     Africa's Talking signature
  Step 2: Rate limit check (KV-based sliding window per sender)
  Step 3: Resolve channel surface → tenantId or kynes-internal
  Step 4: Normalize to NormalizedMessage
    │
    ▼
[DomainOrchestratorDO]
  Step 5: Resolve subscriber identity
    - Look up subscriber record by (tenantId, domainId, senderPhone)
    - If not found: start re.onboarding or equivalent
  Step 6: Apply PIN redaction on message body
  Step 7: Check subscriber session token validity
    - Short-lived session token stored in KV
    - For admin actions: verify tenant admin JWT (CF Access or custom JWT)
  Step 8: For admin routes: verify CF Access JWT or tenant admin JWT
    - Validate issuer, audience, expiry
    - Extract role claims
    │
    ▼
[WorkflowSubAgentDO] (if payment step)
  Step 9: Build A2A token request
    - Client credentials: tenant's langopay_a2a_client_id + client_secret (from KV)
    - Scopes: payment:create, payment:status
    - Tenant and agent claims: tenant_id, sub_agent_id, workflow_id
    │
    ▼
[LangoPay A2A Server]
  Step 10: Validate A2A JWT
    - Verify issuer is trusted Kynes issuer
    - Verify aud = 'langopay-a2a'
    - Check tenant_id is authorized (no suspended tenants)
    - Check scope matches requested operation
    - Check policy (amount caps, velocity, risk score)
  Step 11: Execute payment
    - Fraud engine check
    - KYC gate
    - Daraja STK Push
    │
    ▼
[Safaricom Daraja]
  Step 12: STK Push prompts user on phone
  User enters PIN on SIM toolkit (outside our system boundary)
  Daraja calls back to /daraja/callback
    │
    ▼
[LangoPay Callback Handler]
  Step 13: Validate Daraja callback authenticity
  Step 14: Idempotency check against D1
  Step 15: Persist transaction state to D1
  Step 16: Stream result to sub-agent via SSE / Queue
    │
    ▼
[WorkflowSubAgentDO → DomainOrchestratorDO → Channel]
  Step 17: Final payment result delivered to user
```

---

## 14. R2 Storage Layout

```
kynes-platform-bucket/
  │
  ├── tenants/
  │     └── {tenantId}/
  │           ├── config/
  │           │     ├── agent-config.json        (domain config, sub-agent settings)
  │           │     └── branding/                (logo, welcome images)
  │           ├── {domainId}/
  │           │     ├── skills/                  (domain skill pack copies for this tenant)
  │           │     ├── templates/               (document templates: lease, receipt, etc.)
  │           │     └── exports/                 (generated PDFs, analytics exports)
  │           ├── subscribers/
  │           │     └── {subscriberId}/
  │           │           └── kyc/               (KYC documents, ID scans)
  │           └── conversations/
  │                 └── {userId}/
  │                       └── {domainId}/
  │                             └── history.jsonl  (conversation history, compressed)
  │
  ├── skills/
  │     ├── langopay-payment/
  │     ├── document-generation/
  │     ├── sms-reminder/
  │     ├── calendar-scheduling/
  │     ├── bulk-payroll/
  │     ├── inventory-management/
  │     ├── kyc-lite/
  │     ├── kyc-full/
  │     ├── whatsapp-templates/
  │     ├── ussd-menus/
  │     └── analytics-export/
  │
  ├── marketplace/
  │     └── {developerId}/
  │           └── {skillPackId}/
  │                 └── {version}/
  │
  ├── kynes-internal/
  │     ├── ceo-agent/
  │     │     └── reports/         (daily briefs, decision records)
  │     ├── engineering/
  │     │     ├── designs/         (design docs from Design Agent)
  │     │     └── build-logs/
  │     ├── finance/
  │     │     └── reports/
  │     └── compliance/
  │           └── reports/
  │
  └── platform/
        ├── domain-schemas/        (canonical SQL schema per domain DB)
        └── migration-history/     (applied migrations per domain DB)
```

---

## 15. Env Var Injection — Per-Tenant Secret Model

### 15.1 Pattern (from moltworker's buildEnvVars())

moltworker's `buildEnvVars()` function reads from the Worker's env bindings and constructs a record of variables to pass to the container process. Kynes MAP adapts this for per-tenant runtime injection.

### 15.2 buildTenantEnvVars()

Called at DO initialization. Reads from:
- KV namespace `TENANT_SECRETS` (for sensitive credentials)
- Platform D1 `tenant_config` table (for non-sensitive settings)
- Domain Registry (for domain-level skill pack config)

Returns a scoped record given only to that tenant's DOs:

```
buildTenantEnvVars(tenantId, domainId, subAgentId) → TenantEnvVars {

  // Channel credentials
  WHATSAPP_PHONE_NUMBER_ID
  WHATSAPP_ACCESS_TOKEN          // from KV: tenant_secrets:{tenantId}:whatsapp_token
  TELEGRAM_BOT_TOKEN             // from KV: tenant_secrets:{tenantId}:telegram_token
  USSD_API_KEY                   // from KV: tenant_secrets:{tenantId}:ussd_key

  // LangoPay A2A credentials
  LANGOPAY_A2A_CLIENT_ID         // from KV: tenant_secrets:{tenantId}:a2a_client_id
  LANGOPAY_A2A_CLIENT_SECRET     // from KV: tenant_secrets:{tenantId}:a2a_secret

  // Payment config (non-sensitive, from D1)
  PAYBILL_NUMBER
  TILL_NUMBER
  BUSINESS_SHORT_CODE

  // Policy
  MAX_TRANSACTION_KES
  DAILY_VELOCITY_CAP_KES
  STEP_UP_THRESHOLD_KES
  SANDBOX_MODE                   // 'true' disables live STK push

  // Agent identity
  TENANT_ID
  DOMAIN_ID
  SUB_AGENT_ID

  // Platform config
  LANGOPAY_A2A_URL               // 'https://api.langopay.co/a2a'
  PLATFORM_REGION                // 'nairobi'

  // Skill packs for this sub-agent (resolved from registry)
  ENABLED_SKILL_PACKS            // comma-separated list
}
```

### 15.3 What Each Agent Gets

| Agent | Gets |
|---|---|
| DomainOrchestratorDO | Channel credentials, tenant policy, domain config, A2A credentials |
| WorkflowSubAgentDO (payment step) | A2A credentials, payment config, policy limits only |
| WorkflowSubAgentDO (comms step) | Channel messaging tokens only |
| WorkflowSubAgentDO (document step) | R2 path only (no credentials, writes via bound R2 API) |
| CEOAgentDO | Platform-wide read credentials (no tenant credentials) |
| PlatformEngineeringDO | GitHub token (from KV), Cloudflare account API key (for deploys, scoped) |

**Principle: no sub-agent receives credentials it does not need for its current step.** The `buildTenantEnvVars()` function accepts `subAgentId` and filters accordingly.

---

## 16. Architecture Decision Records

### ADR-01: Hybrid DB Model (Platform DB + Per-Domain DB)

**Decision:** Use a single shared D1 for platform data (users, tenants, transactions, audit) and a separate D1 per domain for domain-specific data.

**Rationale:** Platform data must be queryable across domains (e.g., a transaction record for audit must exist regardless of domain). Domain data has wildly different schemas (a lease and a medical prescription share no structure). Combining them in one DB creates schema complexity with no benefit and makes domain-specific querying fragile.

**Trade-off accepted:** Two DB bindings per Worker. Slightly more binding configuration in wrangler.jsonc per domain. Acceptable at current scale.

**Alternative rejected:** Single generic entity store with JSON blobs — querying is painful, no referential integrity, impossible to enforce data constraints per domain.

---

### ADR-02: Domain Registry Over Hardcoded Domains

**Decision:** All domain and sub-agent definitions live in D1 registry tables. The core Worker contains zero domain-specific logic. Adding a domain is a data operation, not a code deployment.

**Rationale:** The number of domains will grow. Tenant extensibility requires sub-agents not anticipated at platform launch. Hardcoding 10 domains means every new domain requires a full engineering cycle and deployment. The registry model decouples domain expansion from core platform changes.

**Trade-off accepted:** Registry lookup adds a D1 read on every Orchestrator initialization. Mitigated by KV caching of the registry with TTL.

---

### ADR-03: Tenant Sub-Agent Extensibility

**Decision:** Tenants (T2) can configure custom sub-agents and add custom tools via the no-code builder and developer API.

**Rationale:** No central team can anticipate every workflow a specific SME needs. A Nairobi landlord and a Mombasa resort have different operational workflows within the same domain. Extensibility is a core competitive differentiator.

**Constraint:** Custom tenant sub-agents can only access that tenant's own data. Custom tools must implement the MCP tool spec. Tenant-provided Worker URLs are sandboxed — they receive and return data via defined schemas, they cannot access platform internals.

---

### ADR-04: CEO Agent as Platform Head

**Decision:** A singleton CEOAgentDO sits atop the Kynes internal agent hierarchy and serves as the orchestrator for all company operations.

**Rationale:** Company agents need a coordination layer that mirrors how a company actually makes decisions. Without a top-level orchestrator, department agents operate independently and may issue conflicting directives or miss cross-cutting concerns. The CEO Agent provides coherence across Engineering, Finance, Sales, Operations, Legal, and Compliance.

**Human-in-the-loop guarantee:** The CEO Agent cannot take any action above its authority threshold without explicit founder approval. The authority thresholds are defined in KV config and are adjustable as trust in the system grows. This is a non-negotiable operational safety constraint.

---

### ADR-05: Platform Engineering Agent with Mandatory Production Deploy Gate

**Decision:** All autonomous code generation, testing, and staging deployments are permitted. Production deployment requires human approval with no override path.

**Rationale:** A self-building platform dramatically accelerates development velocity but introduces risk if unchecked. Staging deployments with full test coverage provide sufficient signal for autonomous action. Production impacts real tenants and real money flows (LangoPay). Human judgment at the prod gate is a proportionate control for a financial infrastructure system.

**Future consideration:** As test coverage and monitoring improve, the prod gate could be automated for low-risk change classes (documentation-only, non-payment-path code, config changes). This requires a formal change risk classification system before automation.

---

### ADR-06: Skills as R2-Mounted Runtime Extensions

**Decision:** Sub-agent capabilities are extended via skill packs loaded from R2 at initialization, not built into the base DO class.

**Rationale:** Directly from moltworker's pattern: the container mounts `/skills/` from R2 at boot, extending the AI assistant without rebuilding the Docker image. The same principle applies to sub-agents. A skill pack is a set of tool definitions, prompt fragments, and step templates. Updating a skill pack is an R2 put — no Worker redeployment required.

**Trade-off accepted:** Skill pack loading adds latency to first DO initialization. Mitigated by DO hibernation persistence — the DO only initializes once per user session, not per message.
