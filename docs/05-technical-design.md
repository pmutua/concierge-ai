# Concierge AI — Technical Design & Implementation Guide



Version: 2.0

Date: March 2026

Status: Active — implementation reference

Owners: Platform Engineering, Payments Engineering, Security, Compliance



> **How to use this document:**

> This guide focuses on **implementation rules, enforcement checklists, test strategy, and operational guidance**.

> For the complete architecture (diagrams, component specs, SQL schemas, API contracts, ADRs, fraud rules), the authoritative source is:

> **[`02-system-architecture.md`](02-system-architecture.md)** — Baseline, Engineering Approved.



## 1. Purpose



This guide is the **implementation and operations reference** for Concierge AI + LangoPay. It focuses on:



- Explicit PIN handling enforcement rules (§6 — Must Follow)

- Channel-specific UX and safety rules (§14)

- Implementation phasing and rollout plan (§15)

- Test strategy for functional, security, and reliability coverage (§16)

- Open decisions requiring resolution before go-live (§17)

- Go-live checklist (§18)

- Security event taxonomy and mandatory safety copy (§19–§20)



For complete architecture, component specs, SQL schemas, API contracts, fraud rules, and ADRs, see

[`02-system-architecture.md`](02-system-architecture.md).



## 2. Scope and Non-Goals



### In Scope



- Concierge AI domain agents delegating payment tasks to LangoPay via A2A

- LangoPay MCP tools for model/tool calls

- Daraja integration for payment operations

- Channel ingress and identity model for WhatsApp/Telegram/USSD/Web

- User, tenant, and service authentication/authorization model

- Audit, fraud, incident, and compliance controls



### Out of Scope (for this version)



- Native mobile biometric wallet app design details

- Cross-border provider-specific integration details (Phase 3+)

- Card rails or bank transfer rails outside M-Pesa core flow



## 3. Design Goals



1. Never collect or process M-Pesa PIN in Concierge AI or LangoPay systems.

2. Keep user experience conversational while keeping payment authorization explicit.

3. Isolate high-risk payment execution from generic conversational logic.

4. Enforce least privilege at user, tenant, and service levels.

5. Preserve complete forensic audit trails for compliance and incident response.

6. Maintain low-latency edge execution (Cloudflare-first) with a clear AWS migration path at scale.



## 4. Architecture, Deployment, and Trust Model



> **See [`02-system-architecture.md`](02-system-architecture.md):**

> - §2 System Context — two-product integration diagram

> - §3 Architecture Principles — 9 non-negotiable principles (P1–P9)

> - §4 Logical Architecture — full ASCII diagram, layer responsibilities

> - §5 Physical Deployment — Cloudflare NBO/JNB, component sizing, scale migration triggers

> - §6 Service Boundary Definitions — 10-service register with forbidden operations

> - §8 Trust Model — 6 trust zones and boundary enforcement requirements



## 5. Authentication and Authorization



> **See [`02-system-architecture.md §9`](02-system-architecture.md):**

> - §9.1 Three-Layer Identity Model (Channel / Platform Account / Payment Authorization)

> - §9.2 Per-channel auth (WhatsApp HMAC, Telegram token, USSD MSISDN, Web OTP/passkey)

> - §9.3 Service-to-service OAuth2 client credentials — JWT claims table and scope reference

> - §9.4 Full payment authorization checklist (all 8 gates required before STK Push)

> - §9.5 **RBAC Implementation** — 9 roles, 40 permissions, explicit permission middleware on most admin route handlers



### 5.1 Admin Route Authorization (Implemented April 2026)



All admin API routes pass through Cloudflare Access authentication and role resolution. As of the current source tree, 73 of 96 admin route handlers also have explicit `requirePermission(...)` checks:



```

cfAccessAuth → resolveRole → requirePermission("permission:name") → handler

```



- **`resolveRole`** resolves the authenticated user's role within the target tenant.

  Non-members receive `TENANT_AUTHZ_DENIED` + HTTP 403.

- **`requirePermission()`** checks the resolved role against required permissions.

  Insufficient permissions emit `ADMIN_PERMISSION_DENIED` + HTTP 403.



Role-permission mapping is defined in `packages/worker/src/shared/types/permissions.ts`.

Middleware implementation: `packages/worker/src/ingress/middleware/permissions.ts`.



Tests: `packages/worker/src/__tests__/permissions.test.ts` (18 test cases covering role hierarchy, permission checks, legacy role mapping, and tenant isolation contracts).



**Token TTL Reference:**



| Token | TTL | Storage | Notes |

|---|---|---|---|

| Daraja OAuth access token | 3599 seconds | KV (`daraja_token_{env}`) | Matches Daraja's `expires_in` response; re-fetched on KV miss or 401 |

| Internal A2A JWT (Concierge-issued) | 600 seconds (`expires_in: 600`) | Not cached; issued per session | `exp ≤ iat + 900` enforced; short TTL limits blast radius |

| Web session JWT | 1800 seconds | Client-side | Refresh token: 604800s (7 days) |

| KV rate-limit counters | 60–86400 seconds | KV | Varies by counter type (per-minute to per-day) |



## 6. Critical PIN Handling Design (Must Follow)



## 6.1 Policy



- Concierge AI/LangoPay must never request or accept M-Pesa PIN in chat.

- PIN entry must happen only in M-Pesa STK prompt on user device.

- Any chat content resembling a PIN must be treated as sensitive accidental disclosure.



## 6.2 WhatsApp/Telegram/USSD PIN Behavior



If user sends a potential PIN (example: "my pin is 1234"):



1. Do not store raw PIN text in durable logs.

2. Immediately redact sensitive token before persistence and analytics.

3. Respond with safety guidance:

   - "Never share your M-Pesa PIN in chat. Enter it only on official M-Pesa prompt on your phone."

4. Invalidate current high-risk flow and require re-initiation.

5. Emit security event `PIN_DISCLOSURE_ATTEMPT` with hashed correlation metadata.



## 6.3 Detection Rules (Initial)



- Regex patterns for common PIN disclosures:

  - `\b(pin|mpesa pin|m-pesa pin)\b.*\b\d{4,6}\b`

  - `\b\d{4}\b` in direct response to payment challenge prompt

- Contextual checks to reduce false positives (order ids and amounts)

- Redaction pattern in storage: `****`



## 6.4 Storage and Logging Controls



- Raw inbound message body stored only in short-lived encrypted buffer for processing pipeline

- Persisted conversation logs receive masked/redacted content

- Debug logs cannot print full message payload for payment step context



## 7. Payment Flow, State Machine, and Idempotency



> **See [`02-system-architecture.md §11`](02-system-architecture.md):**

> - §11.1 Full state machine diagram (all branches: cancel, fraud block, PIN disclose, STK expiry)

> - §11.2 Complete C2B flow with 16-step latency budget table

> - §11.3 SSE streaming — all event types with exact JSON payloads

> - §11.4 Callback delay and STK Query fallback (30s timeout, 5 retries, 15s intervals)

> - §11.5 Idempotency key construction: `SHA256(tenant_id:user_id:external_ref:amount_kes:floor(unix_ts/300))`



## 8. Data Model



> **See [`02-system-architecture.md §12`](02-system-architecture.md) for complete schema:**

> Full `CREATE TABLE` SQL with types, constraints, nullability, and indexes for all 8 core tables:

> `tenants`, `users`, `channel_identities`, `payment_intents`, `payment_transactions`, `payment_events`, `fraud_flags`, `audit_log`, `merchant_db`.

>

> **Additional sub-agent tables** (`domain_agents`, `sub_agents`, `subscribers`, `workflow_instances`, `domain_entities`, `subscriptions`):

> See [`04-domain-subagent-architecture.md §8.1`](04-domain-subagent-architecture.md).

>

> **Runtime SQL schemas** including D1 Domain DB, `domain_registry`, `sub_agent_registry`, `skill_packs`:

> See [`03-worker-runtime-design.md §10`](03-worker-runtime-design.md).

>

> **Enforcement rules that apply regardless of schema location:**

> - Every table that holds tenant data must have a `tenant_id` column.

> - All D1 queries must parameterize `WHERE tenant_id = ?` — no exceptions.

> - `audit_log` and `payment_events` are append-only — no `UPDATE` or `DELETE` permitted at any layer.

> - `channel_identities.channel_ref` and `payment_intents.target_phone` must be AES-256 encrypted at rest.

> - `audit_log.actor_id_hash` stores `SHA-256(actor_id)` — never plaintext PII.



## 9. API Contracts



> **See [`02-system-architecture.md §13`](02-system-architecture.md) for full contract specifications:**

> - §13.1 A2A task request — full JSON with SSE response stream event types and error status codes

> - §13.2 MCP tool contracts — `send_mpesa`, `pay_bill`, `check_balance`, `check_transaction`, `bulk_payroll`

> - §13.3 Internal REST endpoint table with required scopes

> - §7.3 LangoPay Agent Card (`/.well-known/agent.json`)

>

> **Sub-agent A2A enrichment fields** (added for every WorkflowSubAgentDO payment call):

> `workflow_instance_id`, `sub_agent_id`, `subscriber_id`, `domain_context`.

> See [`04-domain-subagent-architecture.md §6.2`](04-domain-subagent-architecture.md) for the full enriched payload JSON.

> LangoPay echoes `workflow_instance_id` in callbacks so `WorkflowSubAgentDO` can resume workflow state.



## 10. Security Controls



> **See [`02-system-architecture.md §16`](02-system-architecture.md):**

> - §16 Security Architecture — RBAC, tenant isolation, TLS, secrets rotation policy

> - §10.4 Secrets management — per-secret storage location and rotation schedule

> - §7.6 Fraud Engine — all 10 fraud rules (FR-01 to FR-10) with score thresholds and post-threshold actions

> - §12.4 Abuse and prompt safety — tool-call guardrails, prompt injection defenses



## 11. Reliability and Resilience



> **See [`02-system-architecture.md §15`](02-system-architecture.md):**

> - §15 Reliability and Fault Tolerance — failure modes, retry strategy, recovery targets

> - §11.4 STK Query fallback after callback delay

> - §11.5 Idempotency — replay-safe callbacks, duplicate prevention

> - RTO ≤2h (core payment path) | RPO ≈0 (payment data)



## 12. Compliance and Auditability



> **See [`02-system-architecture.md §18`](02-system-architecture.md):**

> - §18 Compliance Architecture — KYC/AML controls, sanctions checks, data retention rules

> - §10.3 Data classification table — 5 classes from public operational to FORBIDDEN

> - §12 Data model — `audit_log` append-only enforcement, `payment_events` immutability

> - Evidence collection requirements for Daraja go-live and CBK regulatory audit



### 12.1 KDPA (Kenya Data Protection Act 2019) — Implementation Status

**Migration:** `0012_kdpa_compliance.sql` (applied April 2026)

| Table | Purpose |
|---|---|
| `consent_records` | Per-subscriber consent lifecycle (scope, given/withdrawn, policy version, method) |
| `data_subject_requests` | DSAR workflow (access/export/erasure/rectification/objection → pending/processing/completed/rejected) |
| `data_breaches` | Breach registry with severity, affected count, ODPC notification tracking |
| `automated_decisions` | §35 transparency log — lead scoring, fraud flags, churn risk with confidence + explanation |
| `retention_schedule` | Seeded retention policy per data type (30d–7y) |

**Enforcement points:**
- `DomainOrchestratorDO`: Checks `profiling_opt_out` before lead scoring; records consent at onboarding; privacy notice in welcome message
- `lead-qualifier.ts`, `fraud-engine.ts`, `churn-detector.ts`: Log to `automated_decisions` for non-trivial decisions
- `chat.ts`: Public `GET /api/chat/privacy` endpoint (rights, AI disclosure, controller info)
- `admin.ts`: ~15 KDPA endpoints for consent CRUD, DSAR processing, breach registry, retention schedule, automated decision log, profiling opt-out, appeal

**Admin UI:** `@concierge/admin` KDPA Compliance page (3 tabs: DSARs, Breaches, Retention)



## 13. Observability



> **See [`02-system-architecture.md §17`](02-system-architecture.md):**

> - §17 Observability Architecture — full metric names, alerting thresholds, distributed tracing approach

> - Minimum metrics: payment success rate, callback p95, A2A p95/p99, fraud flag rate, PIN disclosure count

> - `correlation_id` (format: `concierge_{timestamp}_{random}`) propagated from ingress to Daraja callback

> - Per-transaction event timeline retrievable by support/compliance via `audit_log` + `payment_events`



### 13.1 Monitoring Implementation (April 2026)

**Migration:** `0011_monitoring_tables.sql`

| Table | Purpose |
|---|---|
| `ai_model_calls` | Tracks every Workers AI invocation — model, call_type, latency_ms, success/fail, error_message |
| `error_events` | Structured error log — category, severity, message, metadata JSON |
| `conversation_metrics` | Per-conversation stats — response_time_ms, message_count, auto_resolved, escalated |

**Instrumented in `DomainOrchestratorDO`:**
- AI calls: intent parsing (domain-config + sub-agent), inline response generation
- Error tracking: AI failures, sub-agent errors, payment errors
- Conversation metrics: accurate message counts, resolution status, escalation tracking

**Admin API endpoints:**
- `GET /admin/platform/ai-calls` — summary, by type, recent calls
- `GET /admin/platform/errors` — severity filter, category breakdown
- `GET /admin/platform/agent-performance` — resolution rate, per-tenant stats
- `GET /admin/tenants/:id/ai-calls` — per-tenant AI call drill-down

**Admin UI pages (`@concierge/admin`):** Agent Performance, AI Calls, Errors



## 14. Channel-Specific UX and Safety Rules



## 14.1 WhatsApp



- Always show explicit confirmation message before payment execution

- Never ask for PIN in chat

- If user sends PIN-like text, trigger redaction and safety response

- Use progressive disclosure for references, amount, and recipient/paybill before confirm



## 14.2 Telegram



- Same controls as WhatsApp

- Additional anti-spoof warning for unofficial bot impersonation risk



## 14.3 USSD



- Enforce stricter amount limits

- Keep flow short and deterministic (max screen depth target)

- Require explicit final confirmation before STK trigger



## 14.4 Web



- Strongest admin control plane

- Step-up auth for high-risk admin operations (reversal, role changes, payout policy edits)



## 15. Implementation Plan



## 15.1 Phase 1 (4-6 weeks)



- Finalize auth policy middleware for channel ingress

- Implement PIN detection/redaction pipeline

- Implement canonical payment intent state machine

- Complete A2A token scope enforcement

- Add audit trail and security event taxonomy



## 15.2 Phase 2 (6-10 weeks)



- Harden fraud scoring and manual review queue

- Add advanced monitoring dashboards and alerting

- Run failover drills and incident tabletop exercises

- Validate compliance SLAs and reporting cadence



## 15.3 Phase 3 (post-go-live)



- Optimize performance and cost routing

- Add cross-border extensions and enterprise A2A controls

- Execute AWS migration increments when scale thresholds are met



## 16. Test Strategy



## 16.1 Functional Tests



- Channel ingress parsing and identity mapping

- Payment intent creation/confirmation states

- Daraja callback processing and reconciliation



## 16.2 Security Tests



- PIN disclosure simulation and redaction verification

- OAuth token scope abuse attempts

- Tenant isolation and authorization bypass tests

- Injection and prompt-tool abuse tests



## 16.3 Reliability Tests



- Daraja outage simulation

- Callback delay/duplication simulation

- Queue backpressure and DLQ behavior

- End-to-end p95/p99 latency under load



## 17. Resolved Decisions

> All formerly-open decisions resolved as of March 2026. See [`02-system-architecture.md §21`](02-system-architecture.md) for the canonical resolution table.

1. **Channel OTP step-up for high-risk actions:** Yes — transactions above KES 50,000 from WhatsApp or Telegram channels require an additional 6-digit OTP sent to the subscriber's registered phone. OTP is verified before LangoPay A2A delegation. USSD is exempt (already SIM-bound). Web sessions already have step-up auth via WebAuthn/OTP.
2. **Fraud score thresholds:** ≥80 = Auto-Block; 50–79 = REVIEW_REQUIRED; <50 = Allow. Configurable via KV without deploy.
3. **Retention for redacted conversation segments:** 30 days in `redacted_segments` quarantine table, then hard-deleted by daily Cron Trigger.
4. **Minimum evidence set for go-live:** 10-item checklist documented in [`02-system-architecture.md §21 OQ-05`](02-system-architecture.md).



## 18. Go-Live Checklist



- [ ] Daraja production credentials validated

- [ ] Webhook signature verification enabled per channel

- [ ] A2A and MCP OAuth scopes enforced

- [ ] PIN redaction and disclosure handling tested in staging

- [ ] Fraud rules active with alerting

- [ ] Audit log immutability validated

- [ ] Incident runbooks reviewed and on-call schedule active

- [ ] Compliance evidence package updated



## 19. Appendix A: Security Event Taxonomy



- `PIN_DISCLOSURE_ATTEMPT`

- `PAYMENT_POLICY_DENIED`

- `PAYMENT_RISK_ESCALATED`

- `PAYMENT_CALLBACK_DELAY`

- `A2A_AUTH_FAILURE`

- `MCP_SCOPE_DENIED`

- `TENANT_AUTHZ_DENIED`



## 20. Appendix B: Minimal User Safety Copy



Use these exact responses in channel UI:



- "For your safety, never share your M-Pesa PIN in chat. Enter your PIN only on the official M-Pesa prompt on your phone."

- "I cannot process PIN details sent in chat. I have removed sensitive content and paused this transaction. Please restart payment confirmation."

- "Please verify amount and recipient before confirming payment."



---

End of Original Document

---

## 21. No-Code Agent Builder — Functional Specification

> **Gap G-01 resolved.** This section defines the product requirements for the Concierge AI No-Code Agent Builder — the primary tool T2 SME admins use to configure, customize, and deploy domain agent suites.

### 21.1 Overview

The No-Code Agent Builder is a web application hosted on Cloudflare Pages (React + TypeScript + shadcn/ui) that allows T2 tenant admins to configure their domain agent suite without writing code. It is the primary self-service surface for SME onboarding and ongoing agent management.

**URL:** `https://app.concierge-ai.co/{tenantId}/builder`
**Auth:** Tenant admin JWT (CF Access) + RBAC role `tenant_admin` or `tenant_member` with `builder:write` permission.

### 21.2 Feature Matrix

| Feature | Description | RBAC |
|---|---|---|
| **Domain Suite Activation** | Enable/disable domain suites (e.g., Real Estate, Hospitality) for the tenant | `tenant_admin` only |
| **Sub-Agent Configuration** | Enable/disable individual sub-agents within an active domain; configure trigger intents, custom prompts, and workflow step overrides | `tenant_admin` or `tenant_member` with `builder:write` |
| **Custom Sub-Agent Creation** | Create a new sub-agent from a blank template or marketplace template; define workflow steps, tools, and trigger intents | `tenant_admin` |
| **Workflow Step Editor** | Visual editor to define, reorder, and configure workflow steps for a sub-agent; each step has: type (message, payment, data query, document, notification, approval), configuration, and transition conditions | `tenant_admin` or `builder:write` |
| **Prompt Editor** | Edit the system prompt, greeting message, and per-step agent instructions for each sub-agent; supports Swahili and English previews | `tenant_admin` or `builder:write` |
| **Tool Assignment** | Assign MCP tools and skill packs to sub-agents; browse available tools from the platform catalog and marketplace | `tenant_admin` |
| **Channel Configuration** | Configure WhatsApp Business number (via Meta Embedded Signup), Telegram bot token, USSD code, and Web widget embed code | `tenant_admin` only |
| **Payment Configuration** | Set M-Pesa paybill/till number, LangoPay A2A credentials, transaction limits, and payment confirmation message templates | `tenant_admin` only |
| **Branding** | Set agent display name, welcome message, logo (uploaded to R2), and colour scheme for the web widget | `tenant_admin` or `builder:write` |
| **Test Sandbox** | Preview agent conversations in a sandbox environment (no real payments); test specific sub-agent flows end-to-end using sandbox Daraja | `tenant_admin` or `builder:write` |
| **Publish / Deploy** | Deploy configured agent to production channels; requires `tenant_admin` confirmation | `tenant_admin` only |
| **Version History** | View and roll back to previous agent configurations; each publish creates a versioned snapshot in R2 | `tenant_admin` |

### 21.3 Workflow Step Types

| Step Type | Description | Configuration Fields |
|---|---|---|
| **Message** | Send a message to the subscriber via active channel | Template text (supports `{{subscriber_name}}`, `{{amount}}` variables), language (en/sw) |
| **User Input** | Wait for subscriber response; extract entities via NLP or structured input (buttons, list) | Expected entity type (text, number, selection, date), validation rules, timeout (seconds) |
| **Payment** | Delegate to LangoPay via A2A; triggers STK Push flow | Amount source (fixed, from context, from user input), paybill/till, reference pattern, confirmation message |
| **Data Query** | Read from domain D1 database | Table, query template with `{{tenant_id}}` and parameter bindings, result mapping |
| **Data Write** | Write to domain D1 database | Table, column mappings from workflow context, validation rules |
| **Document** | Generate PDF document using skill pack | Template ID (from `document-generation` skill pack), data bindings, storage path in R2 |
| **Notification** | Send SMS, WhatsApp template, or push notification to a third party | Recipient source (subscriber, admin, custom phone), channel, template ID |
| **Approval** | Pause workflow until admin approves/rejects via WhatsApp or portal | Approver role(s), timeout (hours), escalation path, approval message template |
| **Conditional** | Branch based on a condition evaluated against workflow context | Condition expression (e.g., `context.amount > 50000`), true-branch step, false-branch step |
| **Delay** | Wait for a specified duration before continuing | Duration (minutes, hours, days), resume trigger (time-based via DO alarm) |

### 21.4 Data Model Extensions

```
builder_versions
  id                TEXT PRIMARY KEY
  tenant_id         TEXT NOT NULL
  domain_id         TEXT NOT NULL
  version           INTEGER NOT NULL
  config_snapshot   TEXT NOT NULL        -- JSON blob of full agent config at publish time
  published_by      TEXT NOT NULL        -- admin user ID
  published_at      INTEGER NOT NULL
  is_active         BOOLEAN NOT NULL DEFAULT TRUE
  rollback_of       TEXT                 -- previous version ID if this is a rollback
```

### 21.5 User Stories

| ID | As a... | I want to... | So that... | Acceptance Criteria |
|---|---|---|---|---|
| NB-01 | T2 Admin | activate the Real Estate domain for my business | I can deploy property management agents | Domain appears in my builder; sub-agents listed; "Activate" persists to D1 |
| NB-02 | T2 Admin | configure my M-Pesa paybill number | rent payments go to my business account | Paybill validated (6-digit format); stored in KV encrypted; used in LangoPay A2A calls |
| NB-03 | T2 Admin | edit the welcome message in Swahili | my tenants see a localized greeting | Saved prompt renders correctly; preview shows Swahili text; deployed to production on publish |
| NB-04 | T2 Admin | create a custom sub-agent for "Parking Fee Collection" | I can collect parking fees via WhatsApp | Custom sub-agent appears in registry; trigger intents route correctly; payment step executes |
| NB-05 | T2 Admin | test my agent in sandbox before publishing | I don't break my live agent | Sandbox mode uses Daraja sandbox; no real payments; conversation state isolated from production |
| NB-06 | T2 Admin | roll back to yesterday's agent config | I can recover from a bad publish | Previous version restored; all sub-agent configs revert; live agent reflects rolled-back state |

---

## 22. Marketplace — Functional Specification

> **Gap G-02 resolved.** The Marketplace is a platform for discovering, installing, and publishing agent templates and skill packs.

### 22.1 Overview

The Concierge AI Marketplace connects three audiences:
- **T2 Tenants** discover and install pre-built agent templates and skill packs to extend their domain suites.
- **Third-Party Developers** publish agent templates and skill packs, earning 80% of revenue (Concierge AI takes 20% commission).
- **Concierge AI Platform** curates, reviews, and hosts marketplace content.

**URL:** `https://app.concierge-ai.co/marketplace`
**Revenue stream:** $0 Year 1, $36K Year 2, $216K Year 3 (08-yc-master-plan.md §5.1, stream #3).

### 22.2 Marketplace Entities

| Entity | Description | Storage |
|---|---|---|
| **Agent Template** | A pre-configured sub-agent with workflow steps, prompts, tool assignments, and skill pack requirements. Installed into a tenant's domain suite. | R2: `marketplace/templates/{template_id}/` |
| **Skill Pack** | A reusable extension providing tools, prompt fragments, and workflow step templates. Installed into a sub-agent. | R2: `skills/{pack_name}/` |
| **Developer Account** | A registered third-party developer with verified identity, payout M-Pesa number, and published listings. | Platform D1: `marketplace_developers` |
| **Listing** | A marketplace entry with: name, description, screenshots, category, pricing (free or paid), version, reviews, install count. | Platform D1: `marketplace_listings` |
| **Review** | A tenant-submitted rating (1–5 stars) and optional text review for an installed listing. | Platform D1: `marketplace_reviews` |

### 22.3 Developer Lifecycle

```
Developer Registration
  │
  ├─ Submit: name, email, phone, Kenyan national ID, M-Pesa number
  ├─ KYC Lite verification via Smile Identity
  ├─ Accept Developer Terms of Service
  └─ Account created with status = 'pending_review'
       │
       ▼
Concierge AI Review (manual, <48h SLA)
  │
  ├─ Approved → status = 'active'; can publish listings
  └─ Rejected → feedback provided; can re-apply
       │
       ▼
Publish Listing
  │
  ├─ Upload: agent template or skill pack bundle
  ├─ Provide: name, description, category, screenshots, pricing
  ├─ Automated validation: schema check, security scan (no external API keys, no raw SQL)
  └─ Submit for review → status = 'in_review'
       │
       ▼
Listing Review (automated + manual, <72h SLA)
  │
  ├─ Automated: lint workflow steps, check tool references resolve, validate skill pack structure
  ├─ Manual: Concierge AI team reviews prompts for safety, tests in sandbox
  ├─ Approved → status = 'published'; visible in marketplace
  └─ Rejected → feedback with specific issues; can resubmit
       │
       ▼
Revenue Collection
  │
  ├─ On each tenant install (paid listing): Paystack charges tenant via card/M-Pesa
  ├─ Concierge AI retains 20% commission
  └─ Developer receives 80% payout via LangoPay B2C (monthly, minimum KES 500)
```

### 22.4 Tenant Install Flow

1. Browse marketplace → filter by domain, category, rating, price.
2. View listing detail → screenshots, description, reviews, install count, required skill packs.
3. Click "Install" → if paid: Paystack checkout (card or M-Pesa); if free: proceed immediately.
4. Select target domain and confirm configuration compatibility.
5. Agent template or skill pack is copied to tenant's R2 namespace (`tenants/{tenantId}/marketplace/{listing_id}/`).
6. If agent template: new sub-agent entry created in `tenant_sub_agents` with `source = 'marketplace'`.
7. If skill pack: pack added to the relevant sub-agent's `skill_packs` array.
8. Tenant can further customize the installed template via the No-Code Builder (§21).
9. Updates from the developer are offered as optional upgrades — tenant controls when to apply.

### 22.5 Data Model

```sql
CREATE TABLE marketplace_developers (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT NOT NULL,
  kyc_status      TEXT NOT NULL CHECK (kyc_status IN ('pending','verified','failed')),
  payout_phone    TEXT NOT NULL,          -- M-Pesa number for payouts
  status          TEXT NOT NULL CHECK (status IN ('pending_review','active','suspended')),
  created_at      INTEGER NOT NULL
);

CREATE TABLE marketplace_listings (
  id              TEXT PRIMARY KEY,
  developer_id    TEXT NOT NULL REFERENCES marketplace_developers(id),
  type            TEXT NOT NULL CHECK (type IN ('agent_template','skill_pack')),
  name            TEXT NOT NULL,
  description     TEXT NOT NULL,
  category        TEXT NOT NULL,          -- 'real-estate', 'hospitality', 'utility', etc.
  domain_ids      TEXT NOT NULL,          -- JSON array of compatible domain IDs
  version         TEXT NOT NULL,
  pricing_type    TEXT NOT NULL CHECK (pricing_type IN ('free','one_time','monthly')),
  price_kes       INTEGER DEFAULT 0,
  r2_bundle_path  TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('draft','in_review','published','rejected','deprecated')),
  install_count   INTEGER NOT NULL DEFAULT 0,
  avg_rating      REAL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE TABLE marketplace_reviews (
  id              TEXT PRIMARY KEY,
  listing_id      TEXT NOT NULL REFERENCES marketplace_listings(id),
  tenant_id       TEXT NOT NULL,
  rating          INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text     TEXT,
  created_at      INTEGER NOT NULL
);

CREATE TABLE marketplace_installs (
  id              TEXT PRIMARY KEY,
  listing_id      TEXT NOT NULL REFERENCES marketplace_listings(id),
  tenant_id       TEXT NOT NULL,
  installed_version TEXT NOT NULL,
  installed_at    INTEGER NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('active','uninstalled'))
);
```

---

## 23. T2 Tenant Onboarding Workflow

> **Gap G-03 resolved.** This defines the end-to-end journey for an SME business (T2 tenant) from first contact to first active subscriber.

### 23.1 Onboarding Stages

```
STAGE 1: DISCOVERY & SIGNUP
  │
  ├─ Founder-led demo OR self-service at https://app.concierge-ai.co/signup
  ├─ SME provides: business name, admin name, phone, email, business type
  ├─ Admin creates account → OTP verification → account created with plan = 'free' (30-day trial)
  └─ Tenant record created in Platform D1 (`tenants` table)
       │
       ▼
STAGE 2: BUSINESS CONFIGURATION
  │
  ├─ Guided wizard (5 screens):
  │   Screen 1: Select business domain(s) — Real Estate, Hospitality, Healthcare, etc.
  │   Screen 2: Enter payment details — M-Pesa paybill/till number, business short code
  │   Screen 3: Configure channels — Connect WhatsApp (Meta Embedded Signup), Telegram, USSD
  │   Screen 4: Set branding — business name as shown to subscribers, welcome message, logo
  │   Screen 5: Review & Activate — summary, confirm, and deploy agent to channels
  │
  ├─ Each step persists to D1 (`tenant_config` + `tenant_channels`)
  ├─ LangoPay A2A credentials auto-provisioned: client_id + client_secret generated, stored in KV
  └─ Sandbox mode enabled by default (no real payments until admin explicitly enables production)
       │
       ▼
STAGE 3: AGENT CUSTOMIZATION (optional)
  │
  ├─ No-Code Builder available for prompt editing, sub-agent configuration, marketplace installs
  ├─ Test sandbox: admin sends test messages to their agent, verifies responses and payment flow
  └─ Admin satisfaction checkpoint: "Ready to go live?"
       │
       ▼
STAGE 4: GO-LIVE
  │
  ├─ Admin clicks "Enable Production Payments"
  ├─ Pre-flight check: paybill number validated against Daraja, webhook URLs active, at least one channel configured
  ├─ Sandbox mode disabled → `sandbox_mode = false` in `tenant_config`
  ├─ First subscriber invite flow offered: admin can share WhatsApp link, USSD code, or QR to their customers
  └─ Onboarding completion event emitted: `TENANT_ONBOARDING_COMPLETE`
       │
       ▼
STAGE 5: FIRST SUBSCRIBER ACTIVATION
  │
  ├─ Admin shares agent access with first customer (T3 subscriber)
  ├─ Subscriber messages the WhatsApp number → Onboarding Sub-Agent activates (see 04 §5.x)
  ├─ Subscriber completes self-service onboarding → subscriber record created
  └─ Milestone: first subscriber activated → Customer Success notified; cohort tracking begins
```

### 23.2 Time Targets

| Stage | Target Duration | Metric |
|---|---|---|
| Signup to account created | <5 minutes | Time-to-account |
| Account to domain configured | <15 minutes | Time-to-configure |
| Configured to first test message | <30 minutes | Time-to-first-test |
| Go-live to first subscriber activated | <7 days | Time-to-first-subscriber |
| First subscriber to first payment | <14 days | Time-to-first-payment |

### 23.3 User Stories

| ID | As a... | I want to... | So that... | Acceptance Criteria |
|---|---|---|---|---|
| TO-01 | SME Owner | sign up for Concierge AI in under 5 minutes | I can start configuring my agent quickly | OTP verified; account created; directed to setup wizard |
| TO-02 | SME Owner | connect my WhatsApp Business number | my customers can message my agent | Meta Embedded Signup completes; webhook URL registered; test message received |
| TO-03 | SME Owner | enter my M-Pesa paybill number | payments from my customers go to my account | Paybill validated; LangoPay A2A credentials provisioned; test STK Push succeeds in sandbox |
| TO-04 | SME Owner | test my agent in sandbox before going live | I won't embarrass myself with my first customer | Sandbox messages don't trigger real payments; test conversation flows correctly |
| TO-05 | SME Owner | share a WhatsApp link with my first customer | my customer can start using the agent | Subscriber onboarding triggers; subscriber record created; personalized greeting shown |

---

## 24. Billing & Subscription Lifecycle

> **Gap G-04 resolved.** This defines the complete billing lifecycle for T2 tenant subscriptions and T3 subscriber billing.

### 24.1 T2 Tenant Billing Model

| Plan | Monthly Fee (USD) | Included Agent Credits | Payment Method | Billing Cycle |
|---|---|---|---|---|
| **Free (Trial)** | $0 | 500 credits/month | N/A | 30-day trial → auto-convert to Starter or suspend |
| **Starter** | $19/month | 2,000 credits/month | M-Pesa STK Push or Card (Paystack) | Monthly, charged on signup anniversary |
| **Growth** | $99/month | 12,000 credits/month | M-Pesa or Card (Paystack) | Monthly or Annual (15% discount) |
| **Enterprise** | $345+/month | Unlimited credits | Invoice + bank transfer or Card | Monthly or Annual, custom terms |

### 24.2 Billing State Machine

```
TRIAL
  │── 30 days expire + no plan selected → SUSPENDED
  │── Admin selects plan + payment succeeds → ACTIVE
  ▼
ACTIVE
  │── Payment succeeds on renewal → ACTIVE (renew)
  │── Payment fails → GRACE_PERIOD (3 days)
  │── Admin cancels → PENDING_CANCEL (active until period end)
  │── Admin upgrades → ACTIVE (new plan, prorated credit applied)
  │── Admin downgrades → PENDING_DOWNGRADE (applies at next renewal)
  ▼
GRACE_PERIOD (3 days)
  │── Payment retry succeeds (Day 1, Day 3) → ACTIVE
  │── All retries fail → SUSPENDED
  ▼
SUSPENDED
  │── Agent stops responding to T3 subscribers (returns "service temporarily unavailable")
  │── Admin portal remains accessible (read-only + billing page)
  │── Data retained for 90 days
  │── Admin pays outstanding balance → ACTIVE (restored immediately)
  │── 90 days elapse → OFFBOARDED (data archived to R2, tenant record marked inactive)
  ▼
PENDING_CANCEL
  │── Runs until current billing period ends → CANCELLED
  │── Admin reactivates before period end → ACTIVE
  ▼
CANCELLED
  │── Agent deactivated; data retained 90 days
  │── Admin can re-subscribe within 90 days → ACTIVE (data restored)
  │── 90 days elapse → OFFBOARDED
```

### 24.3 Payment Integration

**Paystack Subscription API** (Card + Direct Debit only — M-Pesa recurring via Daraja STK Push):
- Card-based subscriptions: Paystack Subscription API with `invoice_limit` matching plan period.
- M-Pesa recurring: Concierge AI initiates Daraja STK Push on billing date via DO alarm. NOT Paystack, because Paystack Subscription API does not support M-Pesa recurring billing.
- Failed subscription charges on Paystack are NOT retried by Paystack. Concierge AI implements its own retry: Day 0 (fail) → retry Day 1 → retry Day 3 → SUSPENDED.

**Credit System:**
- Agent credits consumed per LLM interaction: 1 credit (Tier 1/2), 2 credits (Tier 3), 3 credits (Tier 4).
- Overage: when monthly credits exhausted, tenant charged KES 0.80/credit on next invoice.
- Credits do not roll over between billing periods.
- Real-time credit balance visible in admin portal.

### 24.4 T3 Subscriber Billing (Optional)

Tenants can optionally charge their own subscribers (T3) a small monthly fee:
- T2 admin sets subscriber fee (e.g., KES 50/month) in the builder.
- Monthly Daraja STK Push to subscriber's M-Pesa.
- Revenue goes to T2 tenant's paybill (not Concierge AI).
- Concierge AI collects a 5% platform fee on T3 subscriber billing.

### 24.5 Data Model

```sql
CREATE TABLE billing_subscriptions (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id),
  plan                TEXT NOT NULL CHECK (plan IN ('free','starter','growth','enterprise')),
  status              TEXT NOT NULL CHECK (status IN ('trial','active','grace_period','suspended','pending_cancel','cancelled','offboarded')),
  billing_cycle       TEXT NOT NULL CHECK (billing_cycle IN ('monthly','annual')),
  payment_method      TEXT CHECK (payment_method IN ('mpesa','card','invoice')),
  paystack_sub_code   TEXT,              -- Paystack subscription code if card billing
  current_period_start INTEGER NOT NULL,
  current_period_end   INTEGER NOT NULL,
  credits_used        INTEGER NOT NULL DEFAULT 0,
  credits_limit       INTEGER NOT NULL,
  trial_ends_at       INTEGER,
  cancelled_at        INTEGER,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL
);
CREATE INDEX idx_billing_tenant ON billing_subscriptions(tenant_id);
CREATE INDEX idx_billing_status ON billing_subscriptions(status);

CREATE TABLE billing_invoices (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  subscription_id TEXT NOT NULL REFERENCES billing_subscriptions(id),
  amount_kes      INTEGER NOT NULL,
  amount_usd      INTEGER NOT NULL,        -- at billing-time exchange rate
  type            TEXT NOT NULL CHECK (type IN ('subscription','overage','one_time')),
  status          TEXT NOT NULL CHECK (status IN ('pending','paid','failed','refunded')),
  payment_ref     TEXT,                    -- Paystack or Daraja receipt
  due_at          INTEGER NOT NULL,
  paid_at         INTEGER,
  created_at      INTEGER NOT NULL
);
```

---

## 25. Admin Portal Feature Inventory

> **Gap G-06 resolved.** Full feature matrix for the Concierge AI admin portal, organized by user role.

### 25.1 Portal Structure

**Package:** `packages/ui` (React + Vite + Tailwind CSS 4 — 18-page SPA)
**Auth:** CF Access JWT + tenant admin session. Dev mode: `dev-token` Bearer + localStorage persistence (`concierge:user`, `concierge:token`, `concierge:tenant`).

| Section | Route | Features | Status |
|---|---|---|---|
| **Login** | `/login` | Email-only login; matches email to tenant, redirects to dashboard or onboarding | Implemented |
| **Onboarding** | `/onboarding` | 5-step wizard to create a new tenant | Implemented |
| **Dashboard** | `/dashboard` | KPI cards (customers, conversations, payments, response time), secondary metrics, refresh, setup checklist for new tenants | Implemented |
| **Agent Chat** | `/agent` | Direct streaming chat with Concierge AI; inline tool-call visualization (availability, payment, booking); workflow progress bar; human-in-the-loop approval cards | Implemented |
| **Workflows** | `/workflows` | Scalable workflow list (150+ items): Load More pagination (20/page), search by guest/phone/ID, 4 filter tabs (All/Active/Approval/Done), stats bar, compact collapsible rows with horizontal step progress bars, priority sorting (needs_approval first) | Implemented |
| **Approvals** | `/approvals` | Scalable approval queue (120+ items): Load More pagination (20/page), search, risk-level badges (high/medium/low), AI recommendations + guest context, priority sorting (high risk first), inline approve/reject, resolved items as compact rows | Implemented |
| **Conversations** | `/conversations` | Split-pane: filterable conversation list + message thread with test reply composer | Implemented |
| **Customers** | `/customers` | Searchable customer list with desktop table + mobile card layout | Implemented |
| **Live Activity** | `/live` | Real-time SSE feed showing bookings, payments, messages, alerts; connection status; quick stats | Implemented |
| **Payments** | `/payments` | Transaction list with status + date range filters, CSV export, mobile cards | Implemented |
| **Knowledge Base** | `/knowledge-base` | Tabbed: document upload (drag-and-drop, file picker + categories, R2 storage) + FAQ CRUD + third-party Connectors (Google Docs, Notion, Dropbox, HTTP) with sync scheduling | Implemented |
| **Channels** | `/channels` | Channel configs (WhatsApp, Telegram, SMS, Web) with activate/suspend toggle | Implemented |
| **Leads** | `/leads` | Lead pipeline management | Implemented |
| **Analytics** | `/analytics` | Period-selectable KPIs + area charts (Recharts) | Implemented |
| **Billing** | `/billing` | Plan comparison cards with upgrade confirmation; Enterprise → mailto:sales@concierge-ai.co | Implemented |
| **Settings** | `/settings` | Tabbed: Business Info, Assistant config (tone, language, escalation, max auto-payment), Branding, Notifications (with save) | Implemented |
| **Landing** | `/` | Public marketing page with floating guest chat widget — visitors can book rooms without login, identify by phone number for M-Pesa STK push | Implemented |
| **Hotel Demo** | `/demo` | Public hotel booking showcase: room cards, amenities, embedded chat, CTA — demonstrates the guest booking experience end-to-end | Implemented |
| **Agent Builder** | — | Full No-Code Builder (§21) | Planned (Phase 2) |
| **Team** | — | Team member management with RBAC | Planned (Phase 2) |
| **Marketplace** | — | Browse/install agent templates and skill packs | Planned (Phase 2) |

### 25.2 RBAC Permission Matrix

| Permission | `platform_admin` | `tenant_admin` | `tenant_member` |
|---|---|---|---|
| View all tenants | ✅ | ❌ | ❌ |
| Suspend tenant | ✅ (with founder approval) | ❌ | ❌ |
| View own tenant dashboard | ✅ | ✅ | ✅ |
| Configure agent | ✅ | ✅ | With `builder:write` |
| Manage subscribers | ✅ | ✅ | ✅ (read-only) |
| View payments | ✅ | ✅ | ✅ (read-only) |
| Export data | ✅ | ✅ | ❌ |
| Manage team | ✅ | ✅ | ❌ |
| Manage billing | ✅ | ✅ | ❌ |
| Change payment config (paybill) | ✅ | ✅ (step-up auth) | ❌ |
| Initiate reversal | ✅ (step-up auth) | ✅ (step-up auth) | ❌ |

---

## 26. Notifications & Communications Framework

> **Gap G-07 resolved.** Consolidated notification catalog for all system, payment, and domain events.

### 26.1 Notification Channels

| Channel | Mechanism | Use Cases |
|---|---|---|
| **WhatsApp** | Meta Cloud API template messages (pre-approved) | Payment confirmations, reminders, subscriber onboarding, status updates |
| **SMS** | Africa's Talking SMS API | OTP delivery, fallback notifications when WhatsApp unavailable, critical alerts |
| **USSD Push** | Africa's Talking USSD push | Short notifications for rural/low-data users |
| **In-App (Web)** | WebSocket push + notification bell | Admin portal alerts, real-time payment status, team mentions |
| **Email** | Transactional email (via Cloudflare Email Workers or third-party) | Invoices, onboarding confirmation, weekly reports, compliance notifications |

### 26.2 Notification Catalog

| Event | Recipients | Channel Priority | Template | Frequency Cap |
|---|---|---|---|---|
| **Payment Confirmed** | Subscriber (T3) | WhatsApp → SMS fallback | "✅ Payment of KES {amount} confirmed. Receipt: {receipt}. Thank you!" | 1 per transaction |
| **Payment Failed** | Subscriber (T3) | WhatsApp → SMS | "Payment of KES {amount} was not completed. Please try again or contact {business_name}." | 1 per transaction |
| **STK Push Sent** | Subscriber (T3) | WhatsApp (in-conversation) | "M-Pesa prompt sent to your phone. Enter your PIN on the official M-Pesa prompt." | 1 per transaction |
| **Rent Reminder (T-3 days)** | Subscriber (T3) | WhatsApp → SMS | "Reminder: Your {period} rent of KES {amount} is due on {date}. Type 'pay rent' to pay now." | 1 per billing period |
| **Rent Overdue (T+3 days)** | Subscriber (T3) | WhatsApp → SMS | "Your rent is {days} days overdue. Balance: KES {amount}. Pay now to avoid late fee." | Max 3 per billing period |
| **New Subscriber Onboarded** | Admin (T2) | In-App + WhatsApp | "{subscriber_name} has subscribed to your {domain} agent. Total subscribers: {count}." | No cap |
| **Maintenance Request Filed** | Admin (T2) | WhatsApp + In-App | "New maintenance request {ticket_id}: {issue_type}, {unit}. From: {subscriber_name}" | No cap |
| **Fraud Alert** | Admin (T2) + Compliance | In-App + SMS | "Suspicious transaction flagged: KES {amount}, Rule: {rule_id}. Action required." | No cap |
| **Monthly Invoice** | Admin (T2) | Email + In-App | Invoice PDF attachment with line items (subscription + overage + marketplace) | 1 per billing cycle |
| **Credit Limit Warning (80%)** | Admin (T2) | In-App + Email | "You've used 80% of your monthly agent credits ({used}/{limit}). Consider upgrading." | 1 per billing cycle |
| **PIN Disclosure Attempt** | Security Team | Internal Telegram + In-App | "PIN disclosure detected. Tenant: {tenant_id}. Channel: {channel}. Redacted and flow invalidated." | No cap |

### 26.3 Opt-Out & Frequency Management

- Subscribers can opt out of marketing/reminder notifications by replying "STOP" on WhatsApp or USSD.
- Transactional notifications (payment confirmations, OTPs) cannot be opted out — required for compliance.
- Admin notifications can be configured per-channel in Settings → Notifications.
- Global frequency cap: no subscriber receives more than 5 outbound template messages per 24-hour window (prevents WhatsApp quality score degradation).

---

## 27. Localization Requirements

> **Gap G-08 resolved.** Defines supported languages, translation management, and localization strategy.

### 27.1 Supported Languages

| Language | Code | Coverage | Status |
|---|---|---|---|
| **English** | `en` | Full — all UI, agent prompts, notifications, error messages, documents | ✅ Launch |
| **Swahili (Kiswahili)** | `sw` | Full — all agent prompts, subscriber-facing notifications, error messages, USSD menus. Admin portal: Phase 2 | ✅ Launch (agent); Phase 2 (admin portal) |

### 27.2 Language Selection

- **Subscriber language** is auto-detected on first interaction (NLP classification of first message) and stored in `subscribers.language_preference`.
- Subscriber can switch language by saying "English" or "Kiswahili" / "Swahili" at any time.
- **Admin portal** defaults to English. Swahili localization of the admin portal is Phase 2.
- **WhatsApp templates** are created in both `en` and `sw` via Meta's multi-language template system. The correct language variant is selected based on subscriber preference.
- **USSD menus** default to Swahili in the Agriculture domain (rural users) and English in all other domains. Language can be toggled with `*XXX*0#` (language menu).

### 27.3 Translation Workflow

1. English strings are the source of truth, stored in `i18n/en.json` in R2.
2. Swahili translations are maintained in `i18n/sw.json` in R2.
3. Agent system prompts have `{lang}` parameter; the correct localized prompt is loaded from R2 at DO initialization.
4. WhatsApp templates require Meta approval per language variant — both `en` and `sw` variants submitted simultaneously.
5. All financial amounts are formatted in KES with comma separators (e.g., "KES 25,000").
6. Date formats: `DD MMMM YYYY` in English ("14 March 2026"); `DD MMMM YYYY` in Swahili ("14 Machi 2026").

---

## 28. Reporting & Analytics Requirements

> **Gap G-09 resolved.** Defines the report catalog by audience tier.

### 28.1 T1 Platform Reports (Concierge Internal)

| Report | Description | Frequency | Consumers |
|---|---|---|---|
| **Tenant Health Dashboard** | Active tenants, churned tenants, NRR, ARPU, plan distribution | Real-time + weekly digest | CEO, GTM Lead |
| **Payment Volume Report** | Total KES transacted, transaction count, success/failure/expired breakdown, revenue per stream | Real-time + daily summary | Finance Agent, CEO Agent |
| **Fraud Summary** | Fraud flags (count by rule), escalation rate, false-positive rate, review queue depth | Real-time + daily summary | Compliance Agent, Payments Lead |
| **Infrastructure Cost Tracker** | Per-service Cloudflare billing (Workers, D1, KV, R2, AI), external service costs (AT, KYC, OpenRouter) | Monthly | CTO, Finance |
| **Agent Adoption Metrics** | Monthly Active Agents (MAA), Agent-Initiated Payments (AIP), cross-domain flywheel health | Weekly | CEO, Product |
| **Compliance Dashboard** | KYC completion rate, SAR pipeline status, audit log integrity checks, evidence package currency | Weekly + on-demand | Compliance Lead |

### 28.2 T2 Tenant Reports (Admin Portal)

| Report | Description | Access |
|---|---|---|
| **Dashboard Summary** | Active subscribers, today's payments, credit usage, open issues | All admin roles |
| **Payment Report** | Filterable transaction list with export (CSV/PDF); grouped by subscriber, date, status | `tenant_admin`, `tenant_member` (read-only) |
| **Collection Report** | Domain-specific: rent collection rate, fee payment rate, appointment conversion | `tenant_admin` |
| **Subscriber Report** | Subscriber list with status, last activity, total payments, KYC status | `tenant_admin` |
| **Agent Performance** | Conversations handled, intent accuracy, average response time, escalation rate | `tenant_admin` |
| **Arrears / Outstanding** | List of subscribers with overdue balances, aging buckets (30/60/90+ days) | `tenant_admin` |

### 28.3 T3 Subscriber Reports (Self-Service via Chat)

| Report | Trigger | Channel |
|---|---|---|
| **Payment History** | "Show my payments" / "Statement" | WhatsApp, Telegram, Web |
| **Current Balance** | "How much do I owe?" / "Balance" | All channels |
| **Receipt Re-Send** | "Send receipt for {ref}" | WhatsApp, Telegram |
| **Upcoming Payments** | "When is my next payment?" | All channels |

---

## 29. Developer API & SDK Requirements

> **Gap G-10 resolved.** Defines the developer experience for third-party agent and skill pack development.

### 29.1 Overview

The Concierge AI Developer API enables third-party developers to:
1. Build and publish agent templates and skill packs to the Marketplace.
2. Integrate external systems with tenant agent workflows via webhooks.
3. Access tenant data (with tenant consent) for analytics and reporting.

**Base URL:** `https://api.concierge-ai.co/v1/`
**Auth:** OAuth2 with developer-scoped tokens.

### 29.2 API Surface

| Endpoint Group | Methods | Description |
|---|---|---|
| `/v1/templates` | CRUD | Create, update, list, and manage agent templates |
| `/v1/skill-packs` | CRUD | Create, update, list, and manage skill packs |
| `/v1/listings` | CRUD + submit | Manage marketplace listings; submit for review |
| `/v1/webhooks` | CRUD | Register webhook URLs for tenant events (with tenant consent) |
| `/v1/tenants/{tenantId}/subscribers` | GET (read-only) | List subscribers for a tenant (requires tenant-granted `data:read` scope) |
| `/v1/tenants/{tenantId}/transactions` | GET (read-only) | List payment transactions (requires `payment:read` scope) |

### 29.3 SDK (Phase 2)

A TypeScript SDK (`@concierge/sdk`) will be published to npm:
- Agent template scaffolding CLI (`concierge init template`)
- Skill pack scaffolding CLI (`concierge init skill-pack`)
- Local testing sandbox (`concierge dev`)
- Publish command (`concierge publish`)
- Template validation (`concierge validate`)

### 29.4 Agent Template Format

```
my-template/
  manifest.json          # name, version, domain_ids, required_skill_packs, pricing
  prompts/
    system.en.md         # English system prompt
    system.sw.md         # Swahili system prompt
  workflow/
    steps.json           # Workflow step definitions (same schema as No-Code Builder)
  tools/
    tool-config.json     # MCP tool requirements and configuration
  README.md              # Description, screenshots, usage instructions
```

### 29.5 Security Constraints

- Developer tokens are scoped to their own listings and approved tenant integrations.
- No developer can access tenant data without explicit tenant consent (OAuth consent screen).
- All webhook payloads are signed (HMAC-SHA256) with the developer's webhook secret.
- Agent templates undergo automated security scanning before marketplace listing approval.
- Templates cannot include: hardcoded API keys, raw SQL statements, external fetch calls to non-allowlisted domains, or code that bypasses the skill pack sandbox.

---

## 30. Acceptance Criteria — Core Flows

> **Gap G-05 resolved.** Defines measurable acceptance criteria for the highest-priority business flows.

### 30.1 Payment Flow (C2B STK Push)

| ID | Given | When | Then |
|---|---|---|---|
| PAY-01 | User sends "Pay KES 9,000 for booking BK-123" on WhatsApp | Ingress Worker processes the message | Webhook signature verified; message normalized; routed to correct tenant domain agent |
| PAY-02 | Domain agent identifies payment intent | Agent sends confirmation message | User sees: amount, paybill/till, reference, and explicit "Confirm?" prompt |
| PAY-03 | User replies "Yes" / "Ndiyo" | A2A call dispatched to LangoPay | A2A token validated; intent created; idempotency key reserved; SSE stream opened |
| PAY-04 | LangoPay receives valid A2A request | Fraud engine evaluates | Score computed in <50ms; if <50, proceed; if 50–79, route to review; if ≥80, block with audit event |
| PAY-05 | Fraud and policy pass | STK Push sent to Daraja | HTTP 200 from Daraja; `payment_transactions` record created with state `STK_DISPATCHED` |
| PAY-06 | Customer enters PIN on SIM toolkit | Daraja sends callback | Callback verified (IP allowlist + CheckoutRequestID match); state → `SUCCEEDED`; receipt stored |
| PAY-07 | Callback `ResultCode ≠ 0` | Payment failed | State → `FAILED`; user notified with reason; audit event emitted |
| PAY-08 | No callback within 30 seconds | STK Query fallback activates | Poll every 15s, max 5 attempts; resolve to `SUCCEEDED`, `FAILED`, or `EXPIRED` |
| PAY-09 | Same payment request sent twice within 5 minutes | Idempotency check triggers | Existing transaction returned; no duplicate charge; no new Daraja call |

### 30.2 PIN Disclosure Handling

| ID | Given | When | Then |
|---|---|---|---|
| PIN-01 | User sends "my pin is 1234" in chat | PIN detection middleware runs | Pattern matched; body redacted to "my pin is ****"; original never persisted |
| PIN-02 | PIN pattern detected | Security event emitted | `PIN_DISCLOSURE_ATTEMPT` audit event with hashed correlation metadata; no PII in event |
| PIN-03 | Active payment flow exists | Flow invalidated | `payment_intents.state` → `CANCELLED`; reason = `cancelled_pin_disclosure` |
| PIN-04 | Redacted message processed | User receives safety message | Exact text: "For your safety, never share your M-Pesa PIN in chat..." (from §20 Appendix B) |

### 30.3 Tenant Isolation

| ID | Given | When | Then |
|---|---|---|---|
| ISO-01 | Request with tenant_A's valid JWT | Query attempts to read tenant_B's data | 403 returned; `TENANT_AUTHZ_DENIED` event emitted; zero rows from tenant_B returned |
| ISO-02 | Durable Object key construction | `tenantId` derived from channel surface lookup | `tenantId` NEVER taken from user-supplied input; always from `channel_surfaces` KV lookup |
| ISO-03 | tenant_A's admin lists subscribers | Query executes | `WHERE tenant_id = :tenant_A` enforced; only tenant_A subscribers returned |

### 30.4 T2 Tenant Onboarding

| ID | Given | When | Then |
|---|---|---|---|
| ON-01 | New SME visits signup page | Completes registration form + OTP | Account created in <5 minutes; directed to setup wizard |
| ON-02 | Admin enters M-Pesa paybill number | System validates | 6-digit paybill format checked; LangoPay A2A credentials auto-provisioned |
| ON-03 | Admin connects WhatsApp Business number | Meta Embedded Signup completes | Webhook URL registered; test message received within 60 seconds |
| ON-04 | Admin clicks "Enable Production Payments" | Pre-flight check runs | Paybill valid, webhook active, at least one channel configured; sandbox mode disabled |
| ON-05 | Admin shares WhatsApp link with first customer | Subscriber messages the number | Onboarding sub-agent activates; subscriber record created; welcome message sent |

### 30.5 Billing

| ID | Given | When | Then |
|---|---|---|---|
| BIL-01 | Trial period (30 days) expires | No plan selected | Tenant status → `SUSPENDED`; agent stops responding; admin portal shows billing prompt |
| BIL-02 | Admin selects Starter plan ($19/mo) and pays via M-Pesa | STK Push succeeds | Subscription created; plan = 'starter'; credits reset; agent operational |
| BIL-03 | Monthly renewal date arrives | Billing system triggers charge | STK Push or Paystack charge; on success, period extended; on failure, enter 3-day grace |
| BIL-04 | All payment retries fail after grace period | 3 days elapsed | Status → `SUSPENDED`; agent deactivated; admin notified via email + SMS |
| BIL-05 | Admin uses 100% of monthly credits | Credit limit reached | Overage charges at KES 0.80/credit; reflected on next invoice |

---

End of Document

