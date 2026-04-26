# Kynes MAP + LangoPay — Full System Architecture Document

| Field | Value |
|---|---|
| Document | Full System Architecture |
| Version | 2.0 — Full Detail Edition |
| Date | March 2026 |
| Status | Baseline — Engineering Approved |
| Authors | Platform Engineering, Payments Engineering, Security, Compliance |
| Classification | CONFIDENTIAL — Engineering and Leadership Only |

---

## Table of Contents

1. [Document Purpose and Scope](#1-document-purpose-and-scope)
2. [System Context](#2-system-context)
3. [Architecture Principles](#3-architecture-principles)
4. [Logical Architecture](#4-logical-architecture)
5. [Physical Deployment Architecture](#5-physical-deployment-architecture)
6. [Service Boundary Definitions](#6-service-boundary-definitions)
7. [Component Specifications](#7-component-specifications)
8. [Trust Model and Boundary Enforcement](#8-trust-model-and-boundary-enforcement)
9. [Authentication and Authorization Architecture](#9-authentication-and-authorization-architecture)
10. [PIN and Sensitive Data Architecture](#10-pin-and-sensitive-data-architecture)
11. [End-to-End Transaction Architecture](#11-end-to-end-transaction-architecture)
12. [Data Architecture](#12-data-architecture)
13. [API Contract Specifications](#13-api-contract-specifications)
14. [AI Routing Architecture](#14-ai-routing-architecture)
15. [Reliability and Fault Tolerance Architecture](#15-reliability-and-fault-tolerance-architecture)
16. [Security Architecture](#16-security-architecture)
17. [Observability Architecture](#17-observability-architecture)
18. [Compliance Architecture](#18-compliance-architecture)
19. [Scale and Migration Architecture](#19-scale-and-migration-architecture)
20. [Architecture Decision Records](#20-architecture-decision-records)
21. [Open Architecture Questions](#21-open-architecture-questions)
22. [Go-Live Architecture Checklist](#22-go-live-architecture-checklist)

---

## 1. Document Purpose and Scope

### 1.1 Purpose

This document is the definitive engineering reference for the Kynes.ai Multi-Agent Platform (MAP) and LangoPay payment intelligence agent system. It defines the complete architecture — service structure, runtime behaviour, trust model, data model, API contracts, security controls, and scale path — and must be used as the authoritative source of truth for:

- All implementation planning and technical design decisions
- Security review and penetration testing scoping
- Compliance audit preparation and evidence collection
- Infrastructure change management and migration planning
- Incident investigation and forensic analysis

### 1.2 What This Document Covers

- Complete logical and physical architecture with diagrams
- Per-channel authentication and identity model (WhatsApp, Telegram, USSD, Web)
- A2A and MCP inter-service protocol design with full contract specifications
- PIN and sensitive data handling: detection, redaction, enforcement points
- Full payment transaction lifecycle from channel message to Daraja callback
- Data model: all tables, columns, relationships, retention rules
- API contracts (A2A, MCP, internal REST)
- AI model routing, semantic caching, and cost architecture
- Reliability architecture: SLOs, failure modes, retries, recovery targets
- Security controls: RBAC, tenant isolation, fraud engine, audit trail
- Observability: metrics, alerting thresholds, distributed tracing approach
- Scale triggers and the Cloudflare-to-AWS af-south-1 migration path
- Architecture Decision Records (ADRs) for all key architectural choices

### 1.3 What This Document Does Not Cover

- Admin portal UI/UX wireframes or user experience design
- Line-by-line implementation code or code review
- Native mobile application detailed design
- Cross-border provider integration specifics (Phase 3)
- Card rails, bank transfer rails, or non-M-Pesa payment methods

---

## 2. System Context

### 2.1 Company and Products

Kynes.ai is one company operating two commercially distinct but architecturally integrated products.

**Kynes MAP — Multi-Agent Platform**
A platform for deploying autonomous AI agents across 10 East African SME business domains: Hospitality, Real Estate, Healthcare, Retail, Finance/SACCO, Agriculture, Education, HR & Staffing, Logistics, and Legal. Agents operate conversationally across WhatsApp, Telegram, USSD, and Web channels. Each agent is implemented as a Cloudflare Durable Object maintaining persistent per-user conversation state. SMEs configure agents through a no-code builder on Cloudflare Pages (React + TypeScript + shadcn/ui). Third-party developers publish agent templates to a marketplace.

> **Current implementation status:** 5 domains implemented (hotel, clinic, real_estate, landlord, retail). Admin portal has 11 pages: Login, Onboarding, Dashboard, Conversations, Customers, Payments, Knowledge Base, Channels, Analytics, Billing, Settings. No-code agent builder and marketplace are planned for a future phase. Auth persists to localStorage in dev mode.

**LangoPay — Payment Intelligence Agent**
A payment intelligence agent that executes M-Pesa transactions via natural language in English and Swahili. LangoPay is both a first-party agent within Kynes MAP and a standalone, publicly discoverable A2A-compatible service that any external enterprise agent can integrate. LangoPay holds the single Safaricom ISV certification and is the sole M-Pesa execution layer for the entire platform. This isolation is an architectural constraint, not a product decision — see ADR-02.

### 2.2 The Two-Product Integration Architecture

The most important architectural fact in this system: **MAP domain agents never call Daraja APIs directly.** Every payment action is delegated to LangoPay via the Agent2Agent (A2A) protocol (Linux Foundation — Google-contributed). MAP agents are A2A clients. LangoPay is the A2A server. No MAP agent holds Daraja credentials.

```
┌────────────────────────────────────────────────────────────────┐
│                      KYNES.AI SYSTEM                           │
│                                                                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                   KYNES MAP                             │   │
│  │  10 domain agents | no-code builder | marketplace      │   │
│  │                                                         │   │
│  │  [Hospital Agent] ──────────────────────────────┐       │   │
│  │  [Hotel Agent]    ── A2A Client ────────────────┤──┐    │   │
│  │  [Retail Agent]   ──────────────────────────────┘  │    │   │
│  └────────────────────────────────────────────────────┼────┘   │
│                                                       │        │
│                                           A2A delegation       │
│                                           (A2A protocol)       │
│                                                       │        │
│  ┌────────────────────────────────────────────────────▼────┐   │
│  │                   LANGOPAY                              │   │
│  │  A2A Server | MCP Server | Payment Orchestrator        │   │
│  │  Fraud Engine | KYC | Daraja Adapter                   │   │
│  └────────────────────────────────────────────────────┬────┘   │
│                                                       │        │
└───────────────────────────────────────────────────────┼────────┘
                                                        │
                                               Daraja APIs
                                                        │
                                      ┌─────────────────▼──────────────────┐
                                      │         Safaricom M-Pesa            │
                                      │  37.9M users | KES 40.69T annually  │
                                      │  (Source: Safaricom H1 FY25)        │
                                      └────────────────────────────────────┘
```

### 2.3 Primary Channels

| Channel | Integration | Protocol | Identity Anchor | Auth Strength |
|---|---|---|---|---|
| WhatsApp | Meta Cloud API webhook | HTTPS POST | `wa_id` (E.164 phone) | Medium — phone-bound, not PIN-protected |
| Telegram | Telegram Bot API webhook | HTTPS POST | Telegram `user_id` | Medium — account-bound |
| USSD | Africa's Talking / Safaricom gateway | HTTP callback | MSISDN + session ID | High — SIM-bound |
| Web | Kynes.ai / LangoPay portal | REST + WebSocket | OTP/passkey session | High — strongest in stack |

### 2.4 WhatsApp Channel Provider — Meta Cloud API (Direct) vs BSP (Infobip)

**Decision: Direct Meta WhatsApp Cloud API integration.**

| Dimension | Meta Cloud API (Direct) | Infobip (BSP) |
|---|---|---|
| **Pricing model** | Per-message (since July 1, 2025). Non-template messages within 24h customer service window are **FREE**. Template messages charged by category + country. Kenya is "Rest of Africa" region. | Meta per-message rates **+ Infobip markup** (contact sales for rates). No public WhatsApp-specific per-message pricing. |
| **Cost at scale** | Direct access to Meta volume tiers for utility/authentication templates. No middleman margin. | BSP markup on every message adds 15–40% on top of Meta rates (industry estimate). |
| **Latency** | Worker → Meta `graph.facebook.com` (1 hop) | Worker → Infobip → Meta (2 hops; adds 50–150ms) |
| **Multi-tenant fit** | Each T2 tenant provisions their own WABA via Meta Embedded Signup. Kynes acts as Tech Provider. Full control over phone number lifecycle. | Infobip manages WABA provisioning. Adds dependency and limits tenant self-service. |
| **Webhook control** | Direct webhook delivery to Cloudflare Worker. HMAC-SHA256 signature verification. Native fit with ingress architecture. | Infobip receives Meta webhooks, re-forwards to your endpoint. Extra latency and failure point. |
| **Template management** | Full API access to create, edit, categorize templates. | Portal-based template management + API. Some features lag behind Meta's direct API. |
| **Omnichannel** | WhatsApp only. Other channels need separate integrations (which Kynes already handles: Telegram Bot API, Africa's Talking USSD, Web). | Single vendor for SMS, WhatsApp, Viber, RCS, Email, Voice. Useful if you lack per-channel engineering. |
| **Free tier** | 1,000 free service conversations/month (legacy); all non-template messages within CSW now free. Developer sandbox included. | 60-day trial, 100 free conversations. |
| **Graph API version** | Latest stable: **v25.0** (as of March 2026). WhatsApp Cloud API updated with each Graph API release. | Abstracted behind Infobip API; you don't control Graph API version. |
| **Kenya/Africa support** | Meta Cloud API available globally including Kenya. Webhook delivery from Meta's global infrastructure. | Infobip has Kenya office presence and local sales support. Good for enterprises needing managed services. |

**Why Direct Meta Cloud API is correct for Kynes:**

1. **Kynes already owns webhook infrastructure** — Cloudflare Workers handle ingress, signature verification, and channel normalization. Infobip's abstraction layer adds zero value.
2. **Per-message pricing (July 2025) favours inbound-first** — Most Kynes agent interactions start from user messages (inbound). Non-template responses within the 24h customer service window are FREE. Only outbound template messages (reminders, payment confirmations) incur charges.
3. **Multi-tenant WABA model** — Each T2 tenant gets their own WhatsApp Business Account via Meta Embedded Signup. Direct integration gives full control over provisioning, phone number management, and template approval per tenant.
4. **No BSP markup at scale** — At 10K+ monthly template messages across tenants, the 15–40% BSP markup becomes significant recurring cost.
5. **Latency** — One fewer network hop in the payment confirmation path matters for user experience.

> **When Infobip would make sense:** If Kynes lacked per-channel engineering capacity, or needed a single-vendor omnichannel solution. Since Kynes already integrates WhatsApp/Telegram/USSD/Web at the Worker level with per-channel adapters, this does not apply.

### 2.5 Primary Financial Rail

Safaricom Daraja is the sole production payment rail for Phases 1 and 2. All M-Pesa operations — STK Push, paybill, buy goods, B2C disbursement, balance query, reversal — flow through the Daraja Adapter component within LangoPay.

**Daraja production endpoint:** `https://api.safaricom.co.ke`
**ISV certification status:** Application in progress, Month 1–3 timeline

#### 2.5.1 Daraja Rate Limits and Capacity Planning

| Operation | Rate Limit (Production) | LangoPay Design Ceiling |
|---|---|---|
| STK Push (Lipa Na M-Pesa Online) | ~50 TPS per shortcode (Safaricom guidance) | Cloudflare Queue buffers bursts; max 30 TPS sustained in Year 3 |
| B2C Disbursement | ~20 TPS (per-org throttle) | Batch payroll flows capped at 10 TPS with 5 req/s internal rate limiter |
| Transaction Status Query | ~100 TPS | Polled only on callback timeout (>30s); <1% of txns |
| OAuth Token Refresh | 1 req every 3,600s (token TTL) | DO singleton caches token; no concurrent refresh |

**Throttling behaviour:** Safaricom returns HTTP 429 or error code `500.001.1001` when rate limit exceeded. LangoPay PaymentOrchestrator applies exponential backoff (1s → 2s → 4s, max 3 retries) before marking transaction as `PENDING_RETRY` and re-enqueuing via Cloudflare Queue with 30-second delay.

> **Note:** Exact TPS limits are per-organisation and may change after ISV certification. Confirm production limits during Safaricom ISV onboarding. Sandbox limits are lower (~10 TPS).

---

## 3. Architecture Principles

The following principles are non-negotiable. All design proposals and implementation decisions must be consistent with them.

| # | Principle | Rationale |
|---|---|---|
| P1 | **Cloudflare-first — migrate at measured thresholds only** | Nairobi PoP gives sub-20ms edge latency vs 180ms+ from AWS us-east-1. Workers AI provides Llama 3.1 8B/70B inference at near-zero cost (10,000 neurons/day free; $0.011/1K neurons beyond). Migration triggers are explicit and measurable. |
| P2 | **Explicit trust boundaries at every service crossing** | No implicit trust between any two components. Every boundary crossing requires authentication, authorization, schema validation, and audit event emission. |
| P3 | **Payment execution isolated in LangoPay** | LangoPay is the only component that may hold Daraja credentials, call Daraja APIs, or execute M-Pesa transactions. This is a hard security and regulatory constraint. |
| P4 | **PIN never in Kynes/LangoPay systems** | M-Pesa PIN entry happens only on the Safaricom SIM toolkit STK prompt — entirely outside our system boundary. Detection, redaction, and flow invalidation must occur before any persistence. |
| P5 | **Event-driven and idempotent payment lifecycle** | All payment state transitions are append-only events. Idempotency keys prevent duplicate charges. Callbacks are replay-safe. |
| P6 | **Observability by default** | Every service emits structured logs with correlation IDs, real-time metrics, and security events. No blind spots in the payment or auth paths. |
| P7 | **Least privilege everywhere** | User tokens scope to minimum required action. Service tokens scope to specific tenant, agent, and operation type. Admin access requires step-up auth. |
| P8 | **Data residency — Africa only** | Kenya DPA 2019 applies. Personal and financial data resides at Cloudflare Nairobi PoP (primary) with Johannesburg as fallback. No personal data leaves Africa without explicit user consent. |
| P9 | **Progressive migration — no premature optimisation** | Ship on current Cloudflare stack. Migrate individual components only at measured scale ceilings. Over-engineering pre-revenue is a cost and risk, not a virtue. |

---

## 4. Logical Architecture

> **Architecture Update — Domain Agent Model:**
> The domain agent layer depicted in §4.1 below shows a flat single-agent-per-domain model. This has been superseded by the **Orchestrator + Sub-Agent model** introduced in the Kynes MAP design evolution.
>
> The current design is:
> - **`DomainOrchestratorDO`** — resolves subscriber identity, classifies intent, routes to sub-agents
> - **`WorkflowSubAgentDO`** (N per domain) — each owns one workflow, persists state, executes steps
>
> Full details: [`04-domain-subagent-architecture.md`](04-domain-subagent-architecture.md) and [`03-worker-runtime-design.md`](03-worker-runtime-design.md).
> The physical deployment, trust model, auth architecture, and all other sections in this document remain current.

### 4.1 Full Logical Architecture Diagram

```
╔══════════════════════════════════════════════════════════════════════════════════════╗
║                       KYNES.AI — FULL LOGICAL ARCHITECTURE                          ║
╠══════════════════════════════════════════════════════════════════════════════════════╣
║                                                                                      ║
║  ┌──────────────────────────────────────────────────────────────────────────────┐    ║
║  │                          CHANNEL LAYER (untrusted)                           │    ║
║  │                                                                              │    ║
║  │  ┌─────────────┐   ┌─────────────┐   ┌──────────┐   ┌───────────────────┐  │    ║
║  │  │  WhatsApp   │   │  Telegram   │   │   USSD   │   │  Web / LangoPay   │  │    ║
║  │  │  Cloud API  │   │  Bot API    │   │  Gateway  │   │  App/Portal       │  │    ║
║  │  └──────┬──────┘   └──────┬──────┘   └────┬─────┘   └────────┬──────────┘  │    ║
║  └─────────┼─────────────────┼───────────────┼─────────────────┼─────────────┘    ║
║            │                 │               │                 │                   ║
║            ▼                 ▼               ▼                 ▼                   ║
║  ┌──────────────────────────────────────────────────────────────────────────────┐    ║
║  │             INGRESS LAYER — Cloudflare Workers (Hono.js router)              │    ║
║  │                                                                              │    ║
║  │  Webhook signature verification · Payload normalization · Rate limiting      │    ║
║  │  Correlation ID injection · Request routing                                  │    ║
║  │                                                                              │    ║
║  │  /whatsapp/webhook ──────────────▶  MAP domain agent dispatcher              │    ║
║  │  /telegram/webhook ──────────────▶  MAP domain agent dispatcher              │    ║
║  │  /ussd/callback    ──────────────▶  USSD session handler                     │    ║
║  │  /daraja/callback  ──────────────▶  LangoPay callback handler                │    ║
║  │  /a2a              ──────────────▶  LangoPay A2A server                      │    ║
║  │  /mcp              ──────────────▶  LangoPay MCP server                      │    ║
║  └───────────────────────────────┬──────────────────────────────────────────────┘    ║
║                                  │                                                   ║
║            ┌─────────────────────┴─────────────────────┐                            ║
║            ▼                                           ▼                            ║
║  ┌─────────────────────────────┐           ┌──────────────────────────────────────┐  ║
║  │        KYNES MAP LAYER      │           │           LANGOPAY LAYER             │  ║
║  │                             │           │                                      │  ║
║  │  ┌─────────────────────────┐│           │  ┌──────────────────────────────────┐│  ║
║  │  │ Multi-LLM Router        ││           │  │ A2A Server                       ││  ║
║  │  │ Tier 1: Llama 8B  (55%) ││           │  │ api.langopay.co/a2a              ││  ║
║  │  │ Tier 2: Llama 70B (25%) ││           │  │ OAuth2 token validation          ││  ║
║  │  │ Tier 3: Claude H  (12%) ││           │  │ NLP: intent + amount + target    ││  ║
║  │  │ Tier 4: GPT-4o/S   (8%) ││           │  └────────────────┬─────────────────┘│  ║
║  │  └─────────────────────────┘│           │                   │                  │  ║
║  │                             │           │  ┌────────────────▼─────────────────┐│  ║
║  │  ┌─────────────────────────┐│           │  │ MCP Server                       ││  ║
║  │  │ Domain Agents           ││           │  │ api.langopay.co/mcp              ││  ║
║  │  │ (Durable Objects)       ││           │  │ Tool: send_mpesa                 ││  ║
║  │  │                         ││           │  │ Tool: pay_bill                   ││  ║
║  │  │ Hospitality             ││           │  │ Tool: check_balance              ││  ║
║  │  │ Real Estate             ││           │  │ Tool: check_transaction          ││  ║
║  │  │ Healthcare              ││  A2A      │  │ Tool: bulk_payroll               ││  ║
║  │  │ Retail                  ││─────────▶ │  └────────────────┬─────────────────┘│  ║
║  │  │ Finance/SACCO           ││  delegation│                  │                  │  ║
║  │  │ Agriculture             ││           │  ┌────────────────▼─────────────────┐│  ║
║  │  │ Education               ││           │  │ Payment Orchestrator              ││  ║
║  │  │ HR & Staffing           ││           │  │ Intent → Dedup → Policy → Risk   ││  ║
║  │  │ Logistics               ││           │  │ → KYC → STK Push → State machine ││  ║
║  │  │ Legal                   ││           │  └────────────────┬─────────────────┘│  ║
║  │  └─────────────────────────┘│           │                   │                  │  ║
║  │                             │           │  ┌────────────────▼─────────────────┐│  ║
║  │  ┌─────────────────────────┐│           │  │ Fraud Engine (10 rules)           ││  ║
║  │  │ No-Code Agent Builder   ││           │  │ Velocity · Amount · Device ·     ││  ║
║  │  │ Cloudflare Pages        ││           │  │ Geo · Time · Pattern             ││  ║
║  │  │ React + TS + shadcn/ui  ││           │  │ Score → Allow / Review / Block   ││  ║
║  │  └─────────────────────────┘│           │  └────────────────┬─────────────────┘│  ║
║  └─────────────────────────────┘           │                   │                  │  ║
║                                            │  ┌────────────────▼─────────────────┐│  ║
║                                            │  │ Daraja Adapter                   ││  ║
║                                            │  │ OAuth cache (KV 3599s)           ││  ║
║                                            │  │ STK Push · STK Query             ││  ║
║                                            │  │ B2C · Balance · Status           ││  ║
║                                            │  └────────────────┬─────────────────┘│  ║
║                                            └───────────────────┼──────────────────┘  ║
║                                                                │                     ║
║                                                                ▼                     ║
║  ┌─────────────────────────────────────────────────────────────────────────────┐     ║
║  │                       SAFARICOM DARAJA                                       │     ║
║  │  OAuth 2.0 · STK Push · STK Query · C2B Register · B2C · Balance · Status  │     ║
║  │  Reversal · Dynamic QR · Bill Manager · Tax Remittance                      │     ║
║  │  Production: api.safaricom.co.ke                                            │     ║
║  └─────────────────────────────────────────────────────────────────────────────┘     ║
║                                                                                      ║
║  ┌─────────────────────────────────────────────────────────────────────────────┐     ║
║  │                     SHARED INFRASTRUCTURE LAYER                             │     ║
║  │                                                                             │     ║
║  │  ┌─────────┐  ┌──────────────┐  ┌────────┐  ┌──────┐  ┌─────────────────┐ │     ║
║  │  │  D1     │  │ Durable Obj. │  │  KV    │  │  R2  │  │ Queues + DLQ   │ │     ║
║  │  │ SQLite  │  │ per-user     │  │ cache  │  │ blob │  │ async retries  │ │     ║
║  │  │         │  │ conv. state  │  │        │  │      │  │                │ │     ║
║  │  │ txns    │  │              │  │ OAuth  │  │ KYC  │  │ M-Pesa         │ │     ║
║  │  │ users   │  │ history      │  │ tokens │  │ docs │  │ callbacks      │ │     ║
║  │  │ audit   │  │ contacts     │  │ session│  │ rcpts│  │ failed items   │ │     ║
║  │  └─────────┘  └──────────────┘  └────────┘  └──────┘  └─────────────────┘ │     ║
║  │                                                                             │     ║
║  │  ┌───────────────────┐  ┌─────────────────────┐  ┌──────────────────────┐  │     ║
║  │  │   AI Gateway      │  │  Smile Identity KYC │  │  Analytics + WAF     │  │     ║
║  │  │   LLM routing     │  │  1,100+ sanction     │  │  real-time metrics   │  │     ║
║  │  │   semantic cache  │  │  lists · biometric   │  │  DDoS protection     │  │     ║
║  │  └───────────────────┘  └─────────────────────┘  └──────────────────────┘  │     ║
║  └─────────────────────────────────────────────────────────────────────────────┘     ║
╚══════════════════════════════════════════════════════════════════════════════════════╝
```

### 4.2 Layer Responsibilities Summary

| Layer | Components | Primary Responsibilities |
|---|---|---|
| Channel | WhatsApp Cloud API, Telegram Bot API, USSD Gateway, Web Portal | User-facing message delivery and receipt. All inbound is untrusted. |
| Ingress | Cloudflare Workers (Hono.js) | Verify webhook signatures, normalize payloads, inject correlation IDs, apply rate limits, route to correct handler |
| MAP | Domain agent Durable Objects, multi-LLM router, no-code builder, A2A client | Manage domain business logic and conversation state; delegate all payment actions to LangoPay |
| LangoPay | A2A server, MCP server, payment orchestrator, fraud engine, Daraja adapter | Execute payment workflows; enforce policy and fraud rules; interact with Daraja; stream status to MAP |
| Daraja | Safaricom APIs | Execute M-Pesa operations: STK push, query, B2C, balance, reversal. Source of truth for payment outcomes |
| Shared Infra | D1, Durable Objects, KV, R2, Queues, AI Gateway, Smile Identity | Cross-cutting persistence, caching, async processing, AI routing, KYC/AML |

---

## 5. Physical Deployment Architecture

### 5.1 Current Stage — Cloudflare Native

All production workloads run on Cloudflare infrastructure. Primary PoP: Nairobi (NBO). Fallback PoP: Johannesburg (JNB).

```
┌───────────────────────────────────────────────────────────────────┐
│                     CLOUDFLARE NETWORK                            │
│                                                                   │
│  PRIMARY — Nairobi PoP (NBO)                                      │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ Workers         — all ingress, MAP agents, LangoPay         │  │
│  │ Durable Objects — per-user conversation state               │  │
│  │ Agents SDK      — evaluate for DO base class (built-in SQL, │  │
│  │                   WebSocket, MCP server, scheduling)        │  │
│  │ D1 (SQLite)     — financial records, audit logs, config     │  │
│  │ KV              — OAuth token cache (3599s), session tokens │  │
│  │ R2              — KYC documents, receipts (zero egress)     │  │
│  │ Queues + DLQ    — M-Pesa callback processing, retries       │  │
│  │ AI Gateway      — LLM routing, semantic caching             │  │
│  │ Workers AI      — Llama 3.1 8B / 70B (near-zero cost)       │  │
│  │ Pages           — Admin portal + no-code builder (CDN)      │  │
│  │ Analytics Engine— real-time metrics pipeline                │  │
│  │ WAF             — DDoS, rate limiting, bot protection       │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                   │
│  FALLBACK — Johannesburg PoP (JNB)                                │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ Mirror of all services above                                │  │
│  │ Auto-activated on NBO degradation                          │  │
│  └─────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────┘

External Service Dependencies:
  Safaricom Daraja        →  api.safaricom.co.ke
  Meta WhatsApp Cloud API →  graph.facebook.com/v25.0/  (use latest stable Graph API version; verify quarterly)
  Telegram Bot API        →  api.telegram.org
  Africa's Talking USSD   →  africastalking.com
  Smile Identity (KYC)    →  smileidentity.com
  OpenRouter (LLMs Tier 4)→  openrouter.ai
  Cloudflare Workers AI   →  (integrated, no external call)
```

### 5.2 Infrastructure Component Sizing — Current Phase

| Component | Cloudflare Service | Scale At This Stage | Migration Trigger |
|---|---|---|---|
| Ingress Compute | Workers | 100K req/day free tier | Phase A at >5K txns/day |
| Agent Compute | Workers | ~5K concurrent Durable Objects | Phase A at >5K txns/day |
| Primary Database | D1 (SQLite edge) | 5B reads/month | Phase A at >5K txns/day |
| Token/Session Cache | KV | 10M ops/month | Phase A — migrate to Redis |
| Object Storage | R2 | 10GB storage, zero egress | Phase B — move to S3 + KMS |
| Async Processing | Queues + DLQ | 1M messages/month | Phase B — move to SQS |
| AI Routing | AI Gateway | All LLM traffic | Stays on Cloudflare Phase A–C |
| AI Inference | Workers AI | Llama 8B/70B (10K neurons/day free; $0.011/1K neurons beyond) | Phase A if rate limits exceeded |
| Admin Portal | Pages | Global CDN static | Stays on Cloudflare |
| Metrics | Analytics Engine | 100B data points/month | Phase C if needed |

### 5.3 Network Security Zones

```
Zone 1 — PUBLIC (Internet-facing)
  Inbound: channel webhooks, Agent Card endpoint, OAuth token endpoint
  Protection: Cloudflare WAF + DDoS, rate limiting per IP and per-tenant,
              webhook signature verification (HMAC-SHA256)

Zone 2 — PLATFORM INTERNAL (Worker-to-Worker)
  Inbound: MAP-to-LangoPay A2A calls, MCP tool calls
  Protection: OAuth2 Bearer tokens (JWT), tenant_id + scope checks,
              audit event on every crossing

Zone 3 — FINANCIAL (LangoPay + Daraja boundary)
  Inbound: Daraja callbacks, internal orchestrator-to-Daraja calls
  Protection: Daraja credentials in Wrangler encrypted secrets,
              short-lived OAuth tokens (3599s), Daraja IP callback allowlist,
              callback payload verification

Zone 4 — OPERATIONS (Admin, compliance, support)
  Inbound: admin portal sessions, compliance dashboard, support tools
  Protection: OTP or passkey session auth, RBAC, step-up auth for
              sensitive operations, full audit trail
```

---

## 6. Service Boundary Definitions

### 6.1 Service Register

| Service | Owner | Primary API | Forbidden Operations |
|---|---|---|---|
| Channel Ingress Worker | Platform Eng | Internal routing (Hono.js) | Business logic; calling Daraja; cross-tenant data; raw persistence |
| MAP Domain Agent (DO) | Platform Eng | A2A client, channel reply | Calling Daraja directly; storing raw PIN; accessing other tenants' data |
| MAP Multi-LLM Router | Platform Eng | AI Gateway / Workers AI | Payment tools; financial record access; raw channel identity data |
| LangoPay A2A Server | Payments Eng | `POST https://api.langopay.co/a2a` | Triggering MAP agent actions; accessing MAP conversation state |
| LangoPay MCP Server | Payments Eng | `POST https://api.langopay.co/mcp` | Bypassing fraud/policy gates; executing unscoped tool calls |
| LangoPay Payment Orchestrator | Payments Eng | Internal service | Storing PIN; allowing unconfirmed payments; skipping fraud check |
| LangoPay Fraud Engine | Payments + Risk | Internal service | Blocking without emitting audit event; bypassing policy gate |
| Daraja Adapter | Payments Eng | Daraja REST APIs | Non-Daraja external calls; caching credentials in application state |
| Compliance Module | Compliance | Internal service | Approving high-risk flows without human review; accessing non-compliance data |
| Admin Portal API | Platform + Ops | REST API | Direct DB writes without audit event; cross-tenant data access |

### 6.2 Data Ownership

| Entity | Owner | Access Policy |
|---|---|---|
| User profiles and KYC data | Platform + Compliance | Encrypted at rest; strict RBAC; compliance read-only |
| Channel identities | Ingress + MAP | Only the owning tenant's agent may read |
| Payment intents and transactions | LangoPay Orchestrator | LangoPay R/W; MAP read-only for own tenant; compliance read-only |
| Daraja credentials (secrets) | Daraja Adapter | Only Daraja Adapter may access; no other service |
| Audit log | All services write; Compliance + Security read | Append-only; no UPDATE or DELETE permitted |
| Fraud flags | Fraud Engine writes; Orchestrator reads | Compliance read-only for review queue |

---

## 7. Component Specifications

### 7.1 Channel Ingress Worker

**Technology:** Cloudflare Worker, Hono.js router
**Responsibility:** First security enforcement point for all inbound traffic.

**Endpoint Routing Table:**

| Route | Method | Expected Source | Processing |
|---|---|---|---|
| `/whatsapp/webhook` | GET | Meta (verification challenge) | Validate `hub.verify_token`, return `hub.challenge` |
| `/whatsapp/webhook` | POST | Meta Cloud API | Verify `X-Hub-Signature-256` (HMAC-SHA256), normalize, route to MAP agent |
| `/telegram/webhook` | POST | Telegram Bot API | Verify bot token boundary, normalize, route to MAP agent |
| `/ussd/callback` | POST | Africa's Talking / Safaricom | Parse USSD session params, route to USSD session handler |
| `/daraja/callback` | POST | Safaricom Daraja | Verify callback context and IP, route to LangoPay callback handler |
| `/a2a` | POST | MAP agents / external | Beyond ingress — handled by LangoPay A2A Worker |
| `/health` | GET | Monitoring | Return HTTP 200 |

**Processing Pipeline (per request):**
1. Receive inbound HTTP request
2. Verify webhook signature for source channel (HMAC-SHA256 for WhatsApp and Daraja; token comparison for Telegram)
3. If signature invalid → return `200 OK` to channel (never reveal internal state); emit `WEBHOOK_SIGNATURE_FAILURE` security event
4. Normalize payload to internal `ChannelMessage` schema (`channel`, `sender_ref`, `message_text`, `timestamp`, `metadata`)
5. Inject `correlation_id` (UUID v4) into all downstream headers and log context
6. Apply per-tenant and per-IP rate limit check via KV counters
7. Route to correct Durable Object or Worker via Hono router
8. Write structured ingress access log

**Critical constraint:** WhatsApp requires a `200 OK` response within 5 seconds of webhook delivery or it will retry. All meaningful processing beyond initial validation must be non-blocking — enqueued to Queues or dispatched asynchronously to Durable Objects.

### 7.2 MAP Domain Agent (Durable Object)

**Technology:** Cloudflare Durable Object with built-in SQLite storage
**One Durable Object instance per `tenant_id:user_id` pair**

**Stored State (per DO):**
- Conversation history — last 20 message turns (rolling window)
- User context — name, preferred language (en/sw), payment history reference IDs
- Agent domain state — booking draft, appointment slot, order cart (domain-specific)
- Active payment intent reference — intent ID if payment flow is in progress
- Channel session binding — `channel + channel_ref + session_nonce`

**Agent Request Processing Cycle:**
1. Receive `ChannelMessage` from Ingress Worker via RPC
2. Lock DO for this user (prevent concurrent message races)
3. Load conversation history from DO SQLite
4. Select LLM tier based on complexity score (see Section 14)
5. Call LLM with domain system prompt + conversation history + new message
6. Parse LLM output for: response text, detected intent, required action, extracted entities (amount, recipient, paybill)
7. If payment intent detected:
   a. Construct canonical payment confirmation message (amount, recipient, reference)
   b. Send to user via channel API; await confirmation
   c. On confirmation received, send A2A task to LangoPay (see Section 13.1)
   d. Open SSE stream; forward LangoPay status events to user
8. If non-payment response: send reply text to user via channel API
9. Persist updated conversation history to DO SQLite
10. Release lock

**Domain System Prompts:** Stored in D1 (`agent_prompts` table), versioned. Loaded on DO startup or config change. Not hardcoded in Worker source. Each prompt encodes: domain knowledge, available actions, LangoPay delegation trigger patterns, confirmation copy standards.

### 7.3 LangoPay A2A Server

**Technology:** Cloudflare Worker
**Endpoint:** `https://api.langopay.co/a2a` (POST, SSE response streaming)
**Public Discovery:** `https://api.langopay.co/.well-known/agent.json`

**Authentication:** OAuth2 Bearer token; validated on every request.
- Token must be issued by `https://api.kynes.ai` (trusted issuer)
- Token must contain: `tenant_id`, `agent_id`, `scope` containing `payment:create`
- Token TTL: 5–15 minutes; cached in KV per-client to avoid per-request issuance

**Request Processing Flow:**
1. Validate Bearer token (issuer, expiry, scope, tenant)
2. Parse A2A `message/send` JSON body
3. Extract raw payment instruction text from message parts
4. Run NLP pipeline:
   - Intent classification (send, paybill, check balance, status query)
   - Entity extraction (amount in KES, destination phone or paybill number, account reference)
   - Merchant DB lookup if paybill alias provided (e.g., "stima" → paybill 888880)
5. Construct `PaymentIntent` record draft
6. Check idempotency (see Section 11.5)
7. If duplicate → return existing transaction state
8. Open SSE stream and push `INTENT_CREATED` event
9. Hand off to Payment Orchestrator
10. Relay SSE events from Orchestrator to the caller as they arrive
11. On terminal state, close SSE with final payload (amount, receipt, timestamp, state)

**Full Agent Card:**

```jsonc
// GET https://api.langopay.co/.well-known/agent.json
{
  "name": "LangoPay Payment Agent",
  "description": "Executes M-Pesa payments in Kenya via natural language. STK Push, paybill, buy goods, B2C, airtime. Swahili and English.",
  "url": "https://api.langopay.co/a2a",
  "version": "1.0",
  "skills": [
    { "id": "send_money", "name": "Send M-Pesa Payment", "description": "P2P payment to any Kenyan Safaricom number" },
    { "id": "pay_bill",   "name": "Pay Utility/Business Bill", "description": "Paybill payments: KPLC, DSTV, water, school fees, loans" },
    { "id": "check_balance", "name": "Check M-Pesa Balance", "description": "Query current M-Pesa wallet balance" },
    { "id": "check_transaction", "name": "Check Transaction Status", "description": "Status and receipt query for previous transactions" },
    { "id": "bulk_payroll", "name": "Bulk B2C Payroll", "description": "Batch disbursement to multiple M-Pesa recipients (Phase 2)" }
  ],
  "authentication": {
    "schemes": ["oauth2"],
    "tokenUrl": "https://api.langopay.co/oauth/token"
  },
  "capabilities": {
    "streaming": true,
    "pushNotifications": true
  }
}
```

### 7.4 LangoPay MCP Server

**Technology:** Cloudflare Worker
**Endpoint:** `https://api.langopay.co/mcp`
**Purpose:** Direct tool-level M-Pesa access for LLMs powering MAP domain agents

**Authentication:** Same OAuth2 token model as A2A. Additional scope required per tool type.

**Tool-Level Policy:**
Every tool call passes through:
1. Token scope check (e.g., `payment:bulk` scope required for `bulk_payroll`)
2. Tenant policy gate (daily limits, tool type permissions per tenant plan)
3. Fraud engine check (same 10 rules as full A2A flow)
4. KYC status check (amount-appropriate tier)

No tool may bypass these gates under any conditions — not even in testing mode on production.

### 7.5 LangoPay Payment Orchestrator

**Technology:** Cloudflare Worker (internal LangoPay service)
**Purpose:** Coordinate the complete payment lifecycle from validated intent to terminal state

**Orchestration Sequence:**

```
Receive PaymentIntent from A2A Server or MCP Server
              │
              ▼
  ① Idempotency check ─────── existing? ──▶ return existing state
              │ new
              ▼
  ② Tenant policy gate ──────── fail? ──▶ PAYMENT_POLICY_DENIED event
              │ pass               └──▶ user: "This payment is not permitted"
              ▼
  ③ Fraud engine (10 rules) ─── score ≥80? ──▶ FAILED + PAYMENT_RISK_ESCALATED
              │ score <80         ─── score 50–79? ─▶ REVIEW_REQUIRED queue
              ▼ score <50
  ④ KYC status check ───────── tier insufficient? ─▶ KYC remediation flow
              │ adequate
              ▼
  ⑤ Fetch Daraja OAuth token (KV cache hit → 0ms; cache miss → fresh token)
              │
              ▼
  ⑥ POST Daraja STK Push ───── 5xx / timeout? ──▶ queue retry (backoff)
              │ 200 accepted
              ▼
  ⑦ Persist PaymentTransaction (state = STK_DISPATCHED)
     Start 30s callback timeout
  ⑧ Emit SSE: STK_DISPATCHED
              │
       ┌──────┴──────────────────────────────┐
       │                                     │
  Callback arrives (<30s)            No callback (>30s)
       │                                     │
       ▼                                     ▼
  ⑨ Verify callback              STK Query loop
     Extract result               (every 15s, max 5 attempts)
     ResultCode = 0?                         │
       │ yes           │ no        All retries exhausted?
       ▼               ▼                     ▼
   SUCCEEDED        FAILED               EXPIRED
       │               │
       ▼               ▼
  ⑩ Persist final state | Emit terminal SSE | Write audit log
```

### 7.6 LangoPay Fraud Engine

**Technology:** Cloudflare Worker (fast-path; reads velocity data from D1 and KV counters)
**Execution:** Runs synchronously before any Daraja API call. Score computed in <50ms.

**10 Fraud Rules:**

| Rule | Trigger | Score | Post-Threshold Action |
|---|---|---|---|
| FR-01 Hourly Velocity | >5 transactions in 60 minutes, same user | 80 | Auto-block + re-auth required |
| FR-02 Daily Velocity | >15 transactions in 24 hours, same user | 80 | Block + manual review queue |
| FR-03 Single Amount Hard Cap | Amount >KES 70,000 (M-Pesa C2B limit) | 100 | Hard block — regulatory |
| FR-04 Daily Cumulative Amount | >KES 300,000 cumulative in 24 hours | 80 | Block + enhanced verification |
| FR-05 New Recipient High-Value | First-time recipient + amount >KES 10,000 | 50 | OTP step-up required |
| FR-06 Time-of-Day | Transaction between 01:00–05:00 local time | 30 | Additional confirmation step |
| FR-07 Device Fingerprint | New device fingerprint + high-value transaction | 50 | Re-authentication required |
| FR-08 Geographic Anomaly | IP location inconsistent with phone region | 40 | Flag review; allow low-value |
| FR-09 Repeated STK Failure | 3+ failed STK attempts within 10 minutes | 80 | 30-minute cooldown block |
| FR-10 Round Number Pattern | 3+ consecutive round-number txns to different recipients | 40 | Flag for review |

**Score thresholds:** ≥80 = Block | 50–79 = Route to REVIEW_REQUIRED | <50 = Allow

### 7.7 Daraja Adapter

**Technology:** Cloudflare Worker (internal LangoPay service)
**Constraint:** The only component that may hold or use Daraja credentials.

**Daraja API Coverage:**

| API | Purpose | Phase |
|---|---|---|
| OAuth Token GET | Authenticate all Daraja calls; cached 3599s in KV | ✅ Phase 1 |
| STK Push POST | C2B payment: send STK prompt to customer phone | ✅ Phase 1 |
| STK Push Query POST | Status check when callback delayed | ✅ Phase 1 |
| C2B Register URL POST | Register callback URLs on go-live | ✅ Phase 1 |
| Account Balance POST | Query M-Pesa wallet balance | ✅ Phase 1 |
| Transaction Status POST | Historical transaction verification | ✅ Phase 1 |
| B2C Payment POST | Bulk payroll, refunds, supplier disbursements | 🔄 Phase 2 |
| Reversal POST | Reverse erroneous transactions (admin-triggered) | 🔄 Phase 2 |
| Bill Manager POST | Send M-Pesa invoices to customers | 🔄 Phase 2 |
| Dynamic QR POST | In-person QR payments | 🔜 Phase 3 |
| Tax Remittance POST | KRA tax payment automation | 🔜 Phase 3 |

**OAuth Token Management:**
- `consumer_key` and `consumer_secret` stored in Wrangler encrypted secrets
- Never in application code, D1, logs, or environment variables
- KV key: `daraja_token_{env}` (shared token, single instance per environment)
- TTL: exactly 3599 seconds — matches Daraja expiry, prevents premature re-fetch
- On KV miss or 401 from Daraja: re-fetch token, re-cache, retry original request once

**STK Push Request (canonical):**

```jsonc
POST https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest
Authorization: Bearer {daraja_access_token}
{
  "BusinessShortCode": "{{SHORTCODE}}",
  "Password": "{{BASE64(SHORTCODE+PASSKEY+TIMESTAMP_YYYYMMDDHHMMSS)}}",
  "Timestamp": "{{YYYYMMDDHHMMSS}}",
  "TransactionType": "CustomerPayBillOnline",
  "Amount": {{INTEGER_KES_NO_DECIMALS}},
  "PartyA": "{{CUSTOMER_E164_MSISDN}}",
  "PartyB": "{{SHORTCODE}}",
  "PhoneNumber": "{{CUSTOMER_E164_MSISDN}}",
  "CallBackURL": "https://api.langopay.co/daraja/callback",
  "AccountReference": "{{TENANT_DEFINED_REFERENCE_MAX_12_CHARS}}",
  "TransactionDesc": "{{PAYMENT_DESCRIPTION_MAX_13_CHARS}}"
}
```

**Callback Handling:**
1. Receive POST from Daraja (`/daraja/callback`)
2. Verify Daraja IP allowlist; reject unknown origins
3. Verify `CheckoutRequestID` maps to an active payment transaction
4. Check idempotency: if `CheckoutRequestID` already processed, return 200 with no state change
5. Extract: `ResultCode`, `ResultDesc`, `MpesaReceiptNumber`, `Amount`, `TransactionDate`, `PhoneNumber`
6. If `ResultCode = 0`: state → SUCCEEDED; store receipt
7. If `ResultCode ≠ 0`: state → FAILED; store error detail
8. Emit SSE terminal event to awaiting A2A stream
9. Write `payment_events` record
10. Write `audit_log` record

---

## 8. Trust Model and Boundary Enforcement

### 8.1 Trust Zones

```
Zone 0 — UNTRUSTED (Internet)
  All inbound messages, webhooks, A2A calls, MCP calls
  → Webhook signature verification required before any processing
  → Rate limiting at Cloudflare WAF layer

Zone 1 — VERIFIED CHANNEL IDENTITY
  wa_id (WhatsApp) / Telegram user_id / MSISDN (USSD) / OTP session (Web)
  → Confirms the sender is who their channel identifier claims
  → NOT sufficient alone for high-value payment authorization

Zone 2 — AUTHENTICATED PLATFORM USER
  Internal user record confirmed; tenant mapping resolved; KYC status known
  → Required for all payment operations
  → Established by resolving Zone 1 identity against internal user table

Zone 3 — PAYMENT-AUTHORIZED TRANSACTION
  Explicit in-conversation consent + all fraud/policy gates passed
  + Daraja STK PIN entered on SIM toolkit (outside our system)
  → Required for every financial transaction execution

Zone 4 — FINANCIAL LAYER
  LangoPay Orchestrator + Daraja Adapter + Daraja APIs
  → Strictly isolated; all access requires Zone 2 + Zone 3 prerequisites

Zone 5 — OPERATIONS AND ADMINISTRATION
  Support, compliance, engineering — step-up authenticated sessions
  → Step-up auth (OTP re-challenge or passkey) required for all sensitive actions
```

### 8.2 Boundary Requirements

Every time a request crosses to a higher-trust zone:

| Requirement | Implementation |
|---|---|
| Authentication | Verify caller identity: webhook signature, Bearer token, session token |
| Authorization | Verify caller permission for specific action: JWT scope, RBAC role, tenant match |
| Input Validation | Validate parameters against that boundary's schema; reject malformed inputs |
| Audit Event | Emit immutable audit log event recording the crossing, actor, resource, action |
| Rate Limit | Apply rate limit appropriate to the caller type and zone level |

---

## 9. Authentication and Authorization Architecture

### 9.1 Three-Layer Identity Model

Every payment operation requires all three identity layers to be independently resolved and combined:

| Layer | What It Proves | Mechanism | Alone Sufficient? |
|---|---|---|---|
| A — Channel Identity | This phone/handle sent this message | `wa_id`, Telegram `user_id`, MSISDN, session token | No |
| B — Platform Account | This channel identity is a known user in this tenant | Internal lookup: channel_identities → users → tenants | No |
| C — Payment Authorization | User explicitly consented + risk passed + M-Pesa PIN entered | In-chat confirmation + fraud check + Daraja STK callback `ResultCode=0` | Yes (all combined) |

### 9.2 Per-Channel Authentication

#### WhatsApp
```
Inbound POST to /whatsapp/webhook
  → Compute HMAC-SHA256(webhook_token, raw_request_body)
  → Compare with X-Hub-Signature-256 header value
  → If mismatch: return 200 (silent reject), emit WEBHOOK_SIGNATURE_FAILURE

Identity anchor: wa_id (E.164 phone number) in message.entry[0].changes[0].value.messages[0].from
Session binding: { wa_id, tenant_id, platform_user_id }

Risk note: wa_id is phone-bound but not independently PIN-protected.
Payment authorization requires in-conversation explicit confirmation + Daraja STK PIN.
```

#### Telegram
```
Inbound POST to /telegram/webhook
  → Verify against registered bot token
  → Extract Telegram user_id and optional linked phone

Identity anchor: Telegram user_id (stable across sessions)
Additional control: display anti-impersonation warning in bot description and first message
```

#### USSD
```
Inbound POST to /ussd/callback
  → Validate Africa's Talking session parameters
  → Extract MSISDN and sessionId

Identity anchor: MSISDN (SIM-bound — strongest channel identity)
Additional controls:
  → Max 4 USSD screens in payment flow (regulator and UX constraint)
  → KES 10,000 per-transaction cap on USSD by default
  → Explicit final confirmation screen before STK trigger
```

#### Web
```
Session establishment:
  Option A: POST /auth/otp → send OTP to verified phone → POST /auth/verify → issue session JWT
  Option B: WebAuthn passkey challenge → verify → issue session JWT

Session JWT:
  { iss: "api.langopay.co", sub: user_id, tenant_id, exp: iat+1800, refresh_ttl: 604800 }

Sensitive admin operations (bulk reversal, policy changes, role assignments):
  → Step-up auth: re-issue OTP challenge or WebAuthn re-challenge
  → Emit ADMIN_STEP_UP_REQUIRED event if step-up bypassed
```

### 9.3 Service-to-Service Authentication (A2A and MCP)

**OAuth2 Client Credentials Grant:**

```
MAP Agent Worker                          LangoPay Token Endpoint
      │                                           │
      │  POST /oauth/token                        │
      │  grant_type=client_credentials            │
      │  client_id={agent_client_id}              │
      │  client_secret={agent_secret}             │
      │  scope=payment:create                     │
      │──────────────────────────────────────────▶│
      │                                           │
      │  200 OK                                   │
      │  { "access_token": "eyJ...", "expires_in": 600, "token_type": "Bearer" }
      │◀──────────────────────────────────────────│
      │                                           │
      │  POST /a2a                                │
      │  Authorization: Bearer eyJ...             │
      │──────────────────────────────────────────▶  LangoPay A2A Server validates token
```

**Required JWT Claims:**

| Claim | Value | Enforcement |
|---|---|---|
| `iss` | `https://api.kynes.ai` | Must match expected issuer; reject others |
| `aud` | `langopay-a2a` or `langopay-mcp` | Prevent token reuse across unintended services |
| `tenant_id` | CUID | Must match a known active tenant |
| `agent_id` | CUID | Used for audit trail; must be registered agent |
| `scope` | One or more of the scope list below | Must contain required scope for the operation |
| `exp` | Unix timestamp ≤ `iat + 900` (15 min max) | Reject expired tokens; short TTL limits blast radius |

**Scope Reference:**

| Scope | Permitted Operations |
|---|---|
| `payment:create` | Create payment intent; trigger STK Push |
| `payment:status` | Query intent status; query transaction status |
| `payment:balance` | Check M-Pesa account balance |
| `payment:bulk` | Bulk B2C payroll (Phase 2; restricted to Business/Enterprise tenants) |
| `payment:admin` | Reversal, policy overrides (internal ops use only; never issued to external callers) |

### 9.4 Full Payment Authorization Requirements

A payment may only be executed when ALL of the following are confirmed:

1. ✅ Channel identity verified (HMAC signature or token check passed)
2. ✅ Platform user found and account is active
3. ✅ KYC tier is adequate for the requested amount and payment type
4. ✅ Tenant policy gate passed (daily limits, payment type enabled for this plan)
5. ✅ Explicit in-conversation user confirmation received ("Ndiyo", "Yes", confirmation button)
6. ✅ Fraud engine score < 80 (not blocked); if 50–79. routed to review but execution paused
7. ✅ Daraja STK Push accepted (HTTP 200 from Daraja)
8. ✅ Daraja callback received with `ResultCode = 0` — meaning M-Pesa PIN was entered correctly

Step 8 is the definitive authorization. Steps 1–7 are gates that protect the integrity of the flow leading to it.

---

## 10. PIN and Sensitive Data Architecture

### 10.1 Core PIN Policy

**Kynes and LangoPay systems must never request, accept, transmit, or store M-Pesa PIN under any circumstances.**

M-Pesa PIN entry occurs exclusively on the Safaricom SIM toolkit screen triggered by the Daraja STK Push API. That screen is rendered by Safaricom's application or native SIM toolkit — it is entirely outside the Kynes/LangoPay system boundary.

This is an **architectural constraint**, not a configurable runtime policy. No exception, no workaround, no "just this once for testing" is permitted.

### 10.2 PIN Disclosure Detection and Response Pipeline

```
Inbound message arrives at Ingress Worker
           │
           ▼
  ┌────────────────────────────────────────────────────────┐
  │           PIN DETECTION (pre-persistence check)        │
  │                                                        │
  │  Pattern 1: \b(pin|mpesa pin|m-pesa pin)\b.*\b\d{4,6}\b │
  │  Pattern 2: \b\d{4,6}\b in direct response to a        │
  │             payment challenge prompt (contextual)       │
  │  Exclusions: amounts (KES range), order IDs (known      │
  │              prefix patterns), OTP codes (8+ digits)    │
  └───────────────────────────────────────────────────────┘
           │
    ┌──────▼──────────────────┐     ┌──────────────────────────────────┐
    │  PIN PATTERN MATCHED    │     │  No PIN pattern — continue       │
    └──────┬──────────────────┘     │  normally to persistent storage  │
           │                        └──────────────────────────────────┘
           ▼
  Step 1: Redact — replace sensitive token with **** in all downstream pipeline
  Step 2: Do NOT write raw message body to D1, DO storage, or any log
  Step 3: Emit security event to audit_log and security alert stream:
          PIN_DISCLOSURE_ATTEMPT
          { correlation_id, tenant_id, user_id_hash (SHA-256), channel,
            timestamp, context: "payment_challenge" | "other" }
          NOTE: user_id is SHA-256 hashed in the event — no plaintext PII
  Step 4: Invalidate current payment intent (state → CANCELLED)
  Step 5: Pause transaction flow — require fresh initiation
  Step 6: Send mandatory safety message to user:
          "For your safety, never share your M-Pesa PIN in chat.
           Enter your PIN only on the official M-Pesa prompt on your phone.
           This transaction has been paused. Please start again."
```

### 10.3 Data Classification

| Class | Examples | Storage | Access | Retention |
|---|---|---|---|---|
| Public operational | Payment status messages, greeting text, agent responses | D1 standard | All authenticated services | 90 days |
| Confidential | Transaction metadata, tenant configs, agent prompts | D1 (encrypted) | RBAC by role + tenant | 3 years |
| Sensitive PII | Phone numbers (E.164), user profiles, KYC document metadata | D1 (encrypted + per-tenant KMS) | Compliance, authorized admin only | Per Kenya DPA 2019 |
| Sensitive financial | Transaction amounts, M-Pesa receipt numbers, reconciliation data | D1 (encrypted) | Payments, Compliance, Ops | 7 years (CBK requirement) |
| FORBIDDEN in any system | PIN or PIN-like plaintext in any field | Never stored anywhere | N/A | Never retained |

### 10.4 Secrets Management Policy

| Secret | Storage | Rotation |
|---|---|---|
| Daraja `consumer_key` | Wrangler encrypted secrets | Every 90 days or on incident |
| Daraja `consumer_secret` | Wrangler encrypted secrets | Every 90 days or on incident |
| Daraja `passkey` | Wrangler encrypted secrets | Per Daraja go-live guidance |
| OAuth client secrets (A2A) | Wrangler encrypted secrets | Every 90 days |
| Webhook signing token (WhatsApp) | Wrangler encrypted secrets | On rotation or when team member departs |
| Per-tenant KMS keys (KYC) | Cloudflare KMS | Annually or on tenant offboarding |

Zero secrets in source code. Zero secrets in D1. Zero secrets in environment variables committed to git. CI/CD will lint for known secret patterns in code diffs before merge.

---

## 11. End-to-End Transaction Architecture

### 11.1 Payment State Machine

All state transitions are append-only events. The current state is derived from the latest event, never from an overwritten record.

**Canonical States:**

| State | Terminal? | Description |
|---|---|---|
| `INITIATED` | No | Payment intent record created; idempotency key reserved |
| `AWAITING_USER_CONFIRMATION` | No | Confirmation message sent to user; waiting for explicit consent |
| `STK_DISPATCHED` | No | Daraja STK Push accepted (HTTP 200); waiting for callback |
| `SUCCEEDED` | Yes | Daraja callback `ResultCode=0`; payment confirmed; receipt stored |
| `FAILED` | Yes | Daraja callback `ResultCode≠0`, fraud block, policy deny, or KYC fail |
| `EXPIRED` | Yes | STK callback never received and all STK Query retries exhausted |
| `CANCELLED` | Yes | User cancelled, PIN disclosure detected, or flow invalidated |
| `REVIEW_REQUIRED` | No | Fraud score 50–79; transaction paused pending human review |

> Operational sub-states (e.g., `pending_callback_recovery`, `manual_fraud_review`, `cancelled_pin_disclosure`) are stored in `payment_transactions.state` for runbook tracking but always resolve to one of the 8 canonical states above.

```
                        ┌─────────────────┐
                        │   INITIATED     │  (intent record created)
                        └────────┬────────┘
                                 │ idempotency check passes
                                 ▼
                ┌────────────────────────────────┐
                │  AWAITING_USER_CONFIRMATION    │  (confirmation message sent)
                └────────────────┬───────────────┘
                                 │ user confirms
                                 │ policy pass, fraud score <50
                                 ▼
                        ┌─────────────────┐
                        │  STK_DISPATCHED │  (STK Push accepted by Daraja)
                        └────────┬────────┘
                                 │
                  ┌──────────────┼─────────────────────────┐
                  │              │                         │
           callback(0)    callback(≠0)              no callback 30s
                  │              │                         │
                  ▼              ▼                         ▼
            SUCCEEDED         FAILED           AWAITING_CALLBACK
            (Terminal)       (Terminal)          │
                                                 │ STK Query polling
                                                 │ (every 15s, max 5)
                                          ┌──────┴──────────┐
                                   success│                 │ all retries fail
                                          ▼                 ▼
                                      SUCCEEDED           EXPIRED
                                      (Terminal)         (Terminal)

  At any state prior to STK_DISPATCHED:
    User cancels → CANCELLED (Terminal)
    PIN disclosed → CANCELLED (Terminal)
    Fraud block  → FAILED + fraud_flag record
    Policy deny  → FAILED + policy deny event
    KYC fail     → FAILED + KYC remediation flow
    Risk review  → REVIEW_REQUIRED (paused — requires human action)
```

### 11.2 Complete C2B STK Push Flow — Full Sequence with Latency Budget

| # | Operation | Actors | Latency |
|---|---|---|---|
| 1 | User sends payment intent message | User → Meta → Cloudflare Worker | <50ms |
| 2 | Ingress verifies webhook, normalizes, routes | Ingress Worker → MAP Agent DO | <10ms |
| 3 | MAP agent calls LLM: intent parsing + entity extraction | DO → AI Gateway → LLM | 200–800ms |
| 4 | MAP agent sends user confirmation message | DO → Channel API | <100ms |
| 5 | User reads and replies "Ndiyo" / "Yes" | Human decision | 2–60 seconds |
| 6 | MAP agent sends A2A task to LangoPay | DO → LangoPay A2A Server | <20ms |
| 7 | LangoPay: fraud check + policy gate | LangoPay internal | <50ms |
| 8 | LangoPay: fetch Daraja token (KV cache hit) | LangoPay → KV | <5ms (cache) / ~300ms (miss) |
| 9 | LangoPay: POST STK Push to Daraja | LangoPay → Daraja | 100–300ms |
| 10 | Daraja sends STK prompt to customer phone | Daraja → Safaricom/M-Pesa | 1–8 seconds |
| 11 | Customer sees prompt, enters M-Pesa PIN | Human action | 2–30 seconds |
| 12 | M-Pesa processes and settles | M-Pesa core | ~5 seconds |
| 13 | Daraja sends callback to LangoPay | Daraja → `/daraja/callback` | <1 second |
| 14 | LangoPay verifies, updates state, emits SSE | LangoPay internal | <20ms |
| 15 | MAP agent receives SSE, updates domain state | LangoPay SSE → MAP DO | <20ms |
| 16 | MAP agent sends "Payment confirmed" to user | DO → Channel API | <100ms |

**Total (system steps only, excluding human decision time): ~10–18 seconds end-to-end**

### 11.3 SSE Streaming Architecture

During steps 6–16, MAP agents receive real-time status events from LangoPay via Server-Sent Events and relay them to the user to prevent anxiety and duplicate payment attempts.

```
User ←── WhatsApp ←── MAP Agent (DO) ←── LangoPay SSE Stream
```

SSE events pushed from LangoPay:

```
data: {"event":"INTENT_CREATED","intent_id":"int_abc","state":"AWAITING_USER_CONFIRMATION"}

data: {"event":"STK_DISPATCHED","intent_id":"int_abc","state":"STK_DISPATCHED","phone":"07XXXXXXXX"}

data: {"event":"AWAITING_CALLBACK","intent_id":"int_abc","state":"AWAITING_CALLBACK","message":"Waiting..."}

data: {"event":"PAYMENT_CALLBACK_DELAY","intent_id":"int_abc","message":"Still processing..."}

data: {"event":"SUCCEEDED","intent_id":"int_abc","state":"SUCCEEDED","receipt":"MXY123ABC","amount":9000,"timestamp":"2026-03-11T08:22:14Z"}
```

User-visible messages during the flow:
1. *"I'm sending a payment prompt to your phone..."*
2. *"M-Pesa prompt sent to 0712 XXX XXX. Enter your PIN on your phone."*
3. *"Processing your payment..."*
4. *"✅ Payment confirmed! Receipt: MXY123ABC. KES 9,000 received."*

### 11.4 Callback Delay and STK Query Fallback

```
STK Push dispatched
Timeout handler started (30 seconds)
        │
        │ No callback in 30 seconds
        ▼
STK Query Attempt 1: POST /mpesa/stkpushquery/v1/query → PENDING → wait 15s
STK Query Attempt 2: POST /mpesa/stkpushquery/v1/query → PENDING → wait 15s
STK Query Attempt 3: POST /mpesa/stkpushquery/v1/query → SUCCESS → SUCCEEDED
                     OR → FAILED → FAILED
STK Query Attempt 4: POST /mpesa/stkpushquery/v1/query → PENDING → wait 15s
STK Query Attempt 5: POST /mpesa/stkpushquery/v1/query → PENDING → state = EXPIRED

On EXPIRED: user receives:
"Your payment request timed out. Please check your M-Pesa messages or try again."
```

### 11.5 Idempotency Architecture

**Goal:** Identical payment requests from retries, duplicate user input, or network failures must never create duplicate charges.

**Idempotency Key Construction:**

```
key = SHA256(tenant_id + ":" + user_id + ":" + external_ref + ":" + amount_kes + ":" + floor(unix_ts / 300))
```

The `floor(unix_ts / 300)` term creates a 5-minute deduplication window. Within this window, identical parameter combinations return the existing transaction result.

**Processing:**
1. Before any Daraja STK Push: compute key, check D1 for existing key
2. Found + state is active or terminal → return existing record; no new charge
3. Found + state is FAILED + older than 5 minutes → allow new attempt with new timestamp window
4. Not found → insert key, proceed with STK Push
5. Daraja callback: check `CheckoutRequestID` before state update — if already processed, return 200 with no action

---

## 12. Data Architecture

### 12.1 Storage Technology Selection

| Storage | Service | Rationale |
|---|---|---|
| D1 (SQLite edge) | Primary relational store | ACID at edge, native SQL, sufficient for Phase 1–2 transaction volumes |
| Durable Objects SQLite | Per-user conversation state | Sub-millisecond access co-located with DO compute; no D1 round-trip |
| KV | OAuth tokens, session cache, rate counters | Sub-millisecond reads for hot-path cache; not for relational data |
| R2 | KYC documents, receipt files, audit exports | Zero egress fees, AES-256 encryption, content-addressed immutable storage |
| Queues + DLQ | Async payment callbacks, retry workflows | Decouples callback processing from synchronous response path |

### 12.2 Core Schema

#### `tenants`

```sql
CREATE TABLE tenants (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  plan          TEXT NOT NULL CHECK (plan IN ('free','pro','business','enterprise')),
  status        TEXT NOT NULL CHECK (status IN ('active','suspended','offboarded')),
  daraja_shortcode TEXT,
  daily_txn_limit  INTEGER NOT NULL DEFAULT 100,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
```

#### `users`

```sql
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES tenants(id),
  kyc_status    TEXT NOT NULL CHECK (kyc_status IN ('unverified','pending','verified','failed')),
  kyc_tier      INTEGER NOT NULL DEFAULT 0,  -- 0=none, 1=basic, 2=full
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX idx_users_tenant ON users(tenant_id);
```

#### `channel_identities`

```sql
CREATE TABLE channel_identities (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  tenant_id     TEXT NOT NULL REFERENCES tenants(id),
  channel       TEXT NOT NULL CHECK (channel IN ('whatsapp','telegram','ussd','web')),
  channel_ref   TEXT NOT NULL,  -- AES-256 encrypted wa_id / tg_user_id / MSISDN / session
  verified      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  UNIQUE (tenant_id, channel, channel_ref)
);
```

#### `payment_intents`

```sql
CREATE TABLE payment_intents (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id),
  user_id         TEXT NOT NULL REFERENCES users(id),
  channel         TEXT NOT NULL,
  amount          INTEGER NOT NULL,             -- KES integer (M-Pesa has no sub-unit)
  currency        TEXT NOT NULL DEFAULT 'KES',
  target_type     TEXT NOT NULL CHECK (target_type IN ('paybill','till','p2p')),
  target_paybill  TEXT,
  target_phone    TEXT,                         -- AES-256 encrypted E.164
  account_ref     TEXT,
  description     TEXT,
  state           TEXT NOT NULL,                -- state machine (see Section 11.1)
  risk_score      INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT NOT NULL UNIQUE,
  a2a_task_id     TEXT,
  correlation_id  TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_intents_user_tenant ON payment_intents(user_id, tenant_id);
CREATE INDEX idx_intents_state ON payment_intents(state, created_at);
```

#### `payment_transactions`

```sql
CREATE TABLE payment_transactions (
  id                          TEXT PRIMARY KEY,
  intent_id                   TEXT NOT NULL REFERENCES payment_intents(id),
  daraja_checkout_request_id  TEXT UNIQUE,
  daraja_merchant_request_id  TEXT,
  daraja_receipt              TEXT,             -- M-Pesa receipt number on success
  result_code                 INTEGER,          -- 0 = success
  result_desc                 TEXT,
  amount_confirmed            INTEGER,
  phone_confirmed             TEXT,             -- encrypted
  transaction_date            TEXT,             -- Daraja format timestamp
  state                       TEXT NOT NULL,
  idempotency_key             TEXT NOT NULL,
  created_at                  INTEGER NOT NULL,
  updated_at                  INTEGER NOT NULL
);
```

#### `payment_events` (append-only)

```sql
CREATE TABLE payment_events (
  id           TEXT PRIMARY KEY,
  intent_id    TEXT NOT NULL REFERENCES payment_intents(id),
  event_type   TEXT NOT NULL,
  actor_type   TEXT NOT NULL CHECK (actor_type IN ('user','system','daraja','admin')),
  actor_id     TEXT,
  metadata     TEXT,                            -- JSON (no PII; no PIN)
  created_at   INTEGER NOT NULL
);
-- No UPDATE or DELETE on this table. Enforced at ORM and DB policy level.
CREATE INDEX idx_events_intent ON payment_events(intent_id, created_at);
```

#### `fraud_flags`

```sql
CREATE TABLE fraud_flags (
  id           TEXT PRIMARY KEY,
  intent_id    TEXT NOT NULL REFERENCES payment_intents(id),
  user_id      TEXT NOT NULL,
  tenant_id    TEXT NOT NULL,
  rule_id      TEXT NOT NULL,                   -- 'FR-01' through 'FR-10'
  score        INTEGER NOT NULL,
  detail       TEXT,
  reviewed     INTEGER NOT NULL DEFAULT 0,
  reviewer_id  TEXT,
  reviewed_at  INTEGER,
  created_at   INTEGER NOT NULL
);
```

#### `audit_log` (immutable — no UPDATE, no DELETE)

```sql
CREATE TABLE audit_log (
  event_id       TEXT PRIMARY KEY,
  event_type     TEXT NOT NULL,
  actor_type     TEXT NOT NULL,
  actor_id_hash  TEXT NOT NULL,              -- SHA-256(actor_id) — no plaintext PII
  tenant_id      TEXT,
  resource_type  TEXT NOT NULL,
  resource_id    TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  metadata_hash  TEXT NOT NULL,              -- SHA-256(JSON metadata) for integrity
  created_at     INTEGER NOT NULL
);
CREATE INDEX idx_audit_correlation ON audit_log(correlation_id);
CREATE INDEX idx_audit_tenant ON audit_log(tenant_id, created_at);
-- DB policy: DENY UPDATE; DENY DELETE on this table
```

#### `merchant_db`

```sql
CREATE TABLE merchant_db (
  id        TEXT PRIMARY KEY,
  aliases   TEXT NOT NULL,                   -- JSON array: ["KPLC","stima","electricity"]
  name      TEXT NOT NULL,
  paybill   TEXT,
  till      TEXT,
  category  TEXT NOT NULL,
  active    INTEGER NOT NULL DEFAULT 1
);
```

Pre-loaded with 15+ Kenyan merchants including KPLC (888880), DSTV (444999), Nairobi Water (444400), Zuku (320320), NHIF/SHA (200222), KRA (572572), Safaricom Postpay (100200), StarTimes (585858), NSSF (333222), KCB M-Pesa (522522), M-Shwari (329329), Showmax (444987), Faiba (525600), Kenya Red Cross (987654).

---

## 13. API Contract Specifications

### 13.1 A2A Task Request

```jsonc
// POST https://api.langopay.co/a2a
// Authorization: Bearer {access_token}
// Content-Type: application/json
// Accept: text/event-stream
{
  "jsonrpc": "2.0",
  "method": "message/send",
  "params": {
    "message": {
      "role": "user",
      "parts": [
        {
          "text": "Collect KES 9,000 from 0712345678 via paybill 888880, ref: BK-2026-0342"
        }
      ]
    },
    "metadata": {
      "tenant_id": "ten_abc123",
      "agent_id": "agt_hotel_001",
      "domain": "hospitality",
      "transaction_ref": "BK-2026-0342",
      "channel": "whatsapp",
      "correlation_id": "cor_xyzxyz"
    }
  }
}
```

**SSE Response Stream:**

```
data: {"event":"INTENT_CREATED","intent_id":"int_abc","state":"AWAITING_USER_CONFIRMATION"}

data: {"event":"STK_DISPATCHED","intent_id":"int_abc","state":"STK_DISPATCHED","phone":"07XXXXXXXX"}

data: {"event":"AWAITING_CALLBACK","intent_id":"int_abc","state":"AWAITING_CALLBACK"}

data: {"event":"SUCCEEDED","intent_id":"int_abc","state":"SUCCEEDED","receipt":"MXY123ABC","amount":9000,"timestamp":"2026-03-11T08:22:14Z"}
```

**Error Responses:**

| HTTP Status | Condition |
|---|---|
| 401 | Missing or invalid Bearer token |
| 403 | Insufficient scope for requested operation |
| 409 | Duplicate request — idempotency key already exists |
| 422 | Invalid payment instruction (failed NLP extraction or missing required fields) |
| 429 | Rate limit exceeded |
| 503 | LangoPay or Daraja unavailable |

### 13.2 MCP Tool Contracts

```jsonc
// POST https://api.langopay.co/mcp
// Authorization: Bearer {access_token}

// Tool: send_mpesa
{"tool":"send_mpesa","parameters":{"phone":"254712345678","amount":5000,"reference":"REF-001","description":"Payment"}}

// Tool: pay_bill
{"tool":"pay_bill","parameters":{"paybill":"888880","account":"102030040","amount":2500,"description":"KPLC electricity"}}

// Tool: check_balance
{"tool":"check_balance","parameters":{"shortcode":"123456"}}

// Tool: check_transaction
{"tool":"check_transaction","parameters":{"checkout_request_id":"ws_CO_..."}}

// Tool: bulk_payroll (Phase 2)
{
  "tool": "bulk_payroll",
  "parameters": {
    "recipients": [
      {"phone":"254701111001","amount":25000,"reference":"EMP001"},
      {"phone":"254701111002","amount":25000,"reference":"EMP002"}
    ],
    "description": "March 2026 payroll",
    "batch_ref": "PAYROLL-2026-03"
  }
}
```

### 13.3 Internal LangoPay REST Endpoints

| Method | Path | Description | Required Scope |
|---|---|---|---|
| `POST` | `/payments/intents` | Create payment intent | `payment:create` |
| `POST` | `/payments/intents/{id}/confirm` | User confirmation | `payment:create` |
| `GET` | `/payments/intents/{id}` | Read intent and state | `payment:status` |
| `GET` | `/payments/intents/{id}/events` | Read event history | `payment:status` |
| `POST` | `/daraja/callback` | Daraja callback receiver | IP allowlist only |
| `POST` | `/daraja/stk-query` | Internal STK status query | Internal service only |
| `POST` | `/oauth/token` | Issue A2A service tokens | Client credentials |
| `GET` | `/.well-known/agent.json` | A2A Agent Card (public) | None |
| `GET` | `/health` | Liveness probe | None |

---

## 14. AI Routing Architecture

### 14.1 4-Tier LLM Cascade

All LLM calls route through Cloudflare AI Gateway, which applies semantic caching, tier routing, and fallback logic.

| Tier | Model | Provider | Input / Output per 1M tokens | Traffic % | Typical Query Types |
|---|---|---|---|---|---|
| 1 | Llama 3.1 8B | Cloudflare Workers AI | $0.045 / $0.384 | 55% | Greetings, menus, "Check balance", "Pay KPLC", simple Swahili confirmations |
| 2 | Llama 3.1 70B | Cloudflare Workers AI | $0.293 / $2.253 | 25% | Multi-turn bookings, moderate Swahili NLP, standard payment intent parsing |
| 3 | Claude 3.5 Haiku (cached) | Anthropic via AI Gateway | $0.80 / $4.00 | 12% | Complex Swahili NLP, dispute resolution, ambiguous multi-entity extraction |
| 4 | GPT-4o / Claude Sonnet 4 | OpenRouter via AI Gateway | $2.50–3.00 / $10–15 | 8% | Enterprise document processing, invoice parsing, complex legal/financial |

> **Workers AI free allocation:** 10,000 neurons/day on both Free and Paid plans; $0.011 per 1,000 neurons beyond. At low early volumes, most Tier 1–2 queries fit within the free allocation.

**Estimated blended cost per interaction: ~$0.0005** (pre-cache weighted average ~$0.00073 at 800 input + 200 output tokens; 30–40% semantic cache hit rate reduces effective cost to ~$0.0004–0.0005. See 08-yc-master-plan.md §4.4 for full breakdown.)

> **Workers AI Rate Limits (as of March 2026):** Text Generation: 300 req/min, Embeddings: 3,000 req/min, ASR: 720 req/min. At 55% Tier 1 traffic, the 300 req/min ceiling becomes a constraint around ~550 total interactions/min (~33K/hr). Plan to request limit increases or shift overflow to Tier 2 before hitting this threshold.

### 14.2 Routing Logic

```
Incoming LLM request
       │
       ▼
Semantic cache lookup (SHA-256 of normalized prompt, tenant-namespaced)
       │ HIT (50–80% of queries)
       ▼ Return cached response ($0 cost)

       │ MISS
       ▼
Complexity scorer evaluates:
  - token count in prompt
  - Swahili language ratio
  - number of entities to extract
  - context window required

  Score 0–30  → Tier 1 (Llama 8B)
  Score 31–60 → Tier 2 (Llama 70B)
  Score 61–80 → Tier 3 (Claude 3.5 Haiku)
  Score 81–100→ Tier 4 (GPT-4o / Sonnet 4)

       │
       ▼
Call model → output quality check
  Pass → response + update semantic cache
  Fail → cascade to next tier; retry once
```

### 14.3 Semantic Cache Policy

- Cache key: `tenant_id + SHA-256(normalized_prompt)` (tenant-isolated)
- Cache TTL: 24 hours for high-frequency queries (paybill lookups, FAQ, menu items)
- Cross-tenant cache pollution is architecturally prevented by including `tenant_id` in the key

> **Future consideration — Cloudflare Vectorize:** For higher cache hit rates on semantically similar (but not identical) prompts, evaluate Vectorize for embedding-based similarity lookup instead of exact SHA-256 matching. Vectorize integrates natively with Workers AI for embedding generation and could also support intent classification and semantic search across agent templates.

---

## 14A. Comprehensive Infrastructure Cost Reference

> All pricing verified from official Cloudflare, Meta, Africa's Talking, and OpenRouter documentation as of March 2026. Cloudflare pricing based on Workers Paid plan ($5/month base).

### 14A.1 Cloudflare Services — Verified Pricing

| Service | Free Tier | Paid Tier (on $5/mo Workers Paid Plan) | Overage |
|---|---|---|---|
| **Workers (compute)** | 100K req/day, 10ms CPU/invocation | 10M req/month included, 30M CPU-ms/month included | $0.30/million requests; $0.02/million CPU-ms |
| **Durable Objects (compute)** | 100K req/day, 13K GB-s/day | 1M requests/month, 400K GB-s/month | $0.15/million requests; $12.50/million GB-s |
| **DO SQLite Storage** | 5M reads/day, 100K writes/day, 5GB | Same as D1: 25B reads/month, 50M writes/month | Reads: $0.001/million; Writes: $1.00/million; Storage: $0.20/GB-mo |
| **D1 (SQLite)** | 5M reads/day, 100K writes/day, 5GB | 25B reads/month, 50M writes/month, 5GB | Reads: $0.001/million; Writes: $1.00/million; Storage: $0.75/GB-mo |
| **KV** | 100K reads/day, 1K writes/day, 1GB | 10M reads/month, 1M writes/month, 1GB | Reads: $0.50/million; Writes: $5.00/million; Storage: $0.50/GB-mo |
| **R2 (object storage)** | 10GB storage, 1M Class A ops/month, 10M Class B ops/month | Same free tier on paid plan | Storage: $0.015/GB-mo; Class A: $4.50/million; Class B: $0.36/million; **Egress: $0 (zero)** |
| **Queues** | 10K operations/day | 1M operations/month included | $0.40/million operations (3 ops per message typical: write + read + ack) |
| **Workers AI** | 10,000 neurons/day | Same: 10,000 neurons/day free | $0.011 per 1,000 neurons beyond free tier |
| **AI Gateway** | Analytics, caching, rate limiting: **FREE**. 100K persistent log rows | 1M persistent log rows | Logpush: $0.05/million rows beyond 10M/month |
| **Pages** | Static assets: free, unlimited bandwidth | Same | Functions billed as Workers requests |
| **Vectorize** | _(Paid only)_ | 50M queried vector dimensions/month, 10M stored dimensions | Queried: $0.01/million dims; Stored: $0.05/100M dims |
| **Analytics Engine** | 100B data points/month | Same | — |

### 14A.2 Workers AI — Per-Model Token Pricing

| Model | Input (per 1M tokens) | Output (per 1M tokens) | Use in Kynes |
|---|---|---|---|
| **Llama 3.1 8B Instruct (fp8-fast)** | $0.045 | $0.384 | Tier 1 — greetings, menus, simple intent extraction |
| **Llama 3.1 70B Instruct (fp8-fast)** | $0.293 | $2.253 | Tier 2 — multi-turn conversations, Swahili NLP |
| **Whisper (ASR)** | $0.0005/audio minute | — | Voice-to-text (future USSD-voice, WhatsApp voice notes) |
| **BGE-M3 (embeddings)** | $0.012 | — | Semantic cache, intent classification |

### 14A.3 External Service Costs

| Service | Pricing Model | Kenya/Africa Rates | Notes |
|---|---|---|---|
| **Meta WhatsApp Business Platform** | Per-message (since July 1, 2025). Non-template messages within 24h CSW: **FREE**. Template messages charged by category + country. | Kenya = "Rest of Africa" region. Rates: see Meta rate card CSVs (updated quarterly). Marketing templates ~$0.02–0.06/msg; Utility templates ~$0.005–0.02/msg (volume-tier dependent). Utility templates within open CSW: **FREE**. | Free entry point window (72h from Click-to-WhatsApp ad): all messages free. Volume tiers lower rates. |
| **Africa's Talking (USSD)** | Shared or dedicated short code | Shared USSD (Safaricom): ~KES 10K/mo. Dedicated: KES 17,400 setup + KES 145,000/yr. Session: KES 1.00 + KES 0.25 infra. | Year 1 uses shared code; upgrade to dedicated when multi-operator coverage needed. |
| **Africa's Talking (SMS)** | Per-message | KES 0.40–0.80/msg depending on volume tier. | Used for reminders, OTP, and fallback notifications. |
| **Smile Identity (KYC)** | Enterprise pricing (contact sales) | No public rate card. Estimated: $0.50–2.00 per KYC check based on tier (Lite vs Full biometric). | KYC checks only triggered on subscriber onboarding and high-value transactions, not per interaction. |
| **OpenRouter (LLM Tier 3–4)** | Per-token, model-dependent | Claude 3.5 Haiku: ~$0.80/$4.00 per 1M tokens (input/output). GPT-4o: ~$2.50/$10.00. Claude 3.5 Sonnet: ~$3.00/$15.00. | Only 20% of queries reach Tier 3–4. Semantic caching reduces this further. |
| **Safaricom Daraja API** | **Free API access** (no per-call charge to integrator) | M-Pesa transaction fees charged to payer/payee per Safaricom tariff schedule (not to API caller). ISV certification required for multi-business use. | OAuth token calls and STK Push API calls are free. M-Pesa standard tariff (KES 0–100 for transactions up to KES 49,999) applies to the end user. |
| **Telegram Bot API** | **Free** — no per-message charges, no monthly fees. | Same globally. No rate-card; no per-message billing. Bot API rate limit: ~30 msg/sec to different chats. | Telegram is entirely free for bots. No business verification needed. Each T2 tenant configures their own bot token via @BotFather. |
| **Cloudflare Access (Zero Trust)** | Free for up to 50 users. Paid: $3/user/month beyond free tier. | Same globally. | Used for admin route JWT authentication (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`). At team size ≤50, $0 cost. |
| **Sanctions Screening (via Smile Identity)** | Bundled with Smile Identity KYC enterprise plan. | 1,100+ sanctions lists (OFAC, UN, EU, local). Checked on user onboarding and high-value transactions. | If Smile Identity doesn't cover all required lists, a dedicated provider (e.g., ComplyAdvantage ~$100–500/mo for startup tier) would be needed. Confirm during Smile Identity contract negotiation. |
| **Pesapal (backup payment gateway)** | Per-transaction: ~1.5–3.5% of transaction value + integration fee. | Kenya-focused. Supports M-Pesa, cards, and mobile wallets. | Contingency fallback for Daraja outages (see risk matrix §9). Not active in Phase 1. Cost activates only if Daraja availability degrades below SLA. |
| **NHIF/SHA eClaims API** | **Free** for registered healthcare facilities. | Requires NHIF facility accreditation. API queries for eligibility and benefit limits. | Domain-specific: Healthcare sub-agent only (`health.insurance`). Phase 2+. The SME (clinic/hospital) must hold their own NHIF accreditation. |
| **Paystack (T3 subscriber billing + card collections)** | **Kenya:** M-Pesa collections 1.5% per txn; local cards 2.9%; international cards 3.8%. Transfers to M-Pesa: KES 20–60 tiered. Transfers to bank: KES 80–350 tiered. No monthly/upfront fees. | Paystack (a Stripe company) has a Nairobi office, supports M-Pesa + cards + Apple Pay. Settlement: T+2 Kenya. Volume discounts available. | Phase 2 integration for card-based T3 subscription billing and B2C payouts. Subscription API supports Card + Direct Debit (not M-Pesa recurring). For M-Pesa recurring, continue using Daraja STK Push. |
| **Domain registration (Cloudflare Registrar)** | At-cost pricing (~$10–15/year per .co/.ai domain). | kynes.ai + langopay.co = ~$25–50/year total. | Cloudflare Registrar charges wholesale (ICANN) prices with zero markup. SSL/TLS certificates: free via Cloudflare. |

### 14A.4 Projected Monthly Infrastructure Costs

Projections assume Workers Paid plan ($5/mo base) and typical usage patterns at each scale tier.

| Cost Category | Year 1 (80K txns/mo, 500 users) | Year 2 (350K txns/mo, 5K users) | Year 3 (2M txns/mo, 50K users) |
|---|---|---|---|
| **Cloudflare Workers Paid base** | $5/mo | $5/mo | $5/mo |
| **Workers compute (requests + CPU)** | ~$0 (within included) | ~$5/mo | ~$30/mo |
| **Durable Objects (compute)** | ~$0 (within free) | ~$5/mo | ~$25/mo |
| **D1 reads/writes** | ~$0 (within free) | ~$2/mo | ~$15/mo |
| **KV reads/writes** | ~$0 (within free) | ~$1/mo | ~$8/mo |
| **R2 storage** | ~$0 (within free 10GB) | ~$1/mo | ~$5/mo |
| **Queues** | ~$0 (within free) | ~$1/mo | ~$5/mo |
| **Workers AI (beyond free neurons)** | ~$0–2/mo | ~$10/mo | ~$50/mo |
| **AI Gateway** | $0 (free features) | $0 | ~$2/mo (logpush) |
| **OpenRouter (Tier 3–4 LLMs)** | ~$12/mo | ~$50/mo | ~$250/mo |
| **Africa's Talking (USSD + SMS)** | ~$80/mo (shared USSD) | ~$155/mo (+SMS short code) | ~$310/mo (multi-operator) |
| **WhatsApp template messages** | ~$10/mo | ~$80/mo | ~$500/mo |
| **Smile Identity KYC** | ~$50/mo | ~$200/mo | ~$1,000/mo |
| **Paystack (card billing + payouts)** | ~$0/mo | ~$15/mo | ~$150/mo |
| **Domain registration + misc** | ~$10/mo | ~$10/mo | ~$20/mo |
| **TOTAL estimated infra** | **~$170/mo** | **~$540/mo** | **~$2,375/mo** |

> **Key insight:** Infrastructure costs scale near-linearly due to Cloudflare's usage-based pricing. The majority of early-stage cost is external services (Africa's Talking USSD, WhatsApp templates, KYC), not Cloudflare compute. At Year 3 scale, total infrastructure is still only ~$2,375/mo — approximately **$0.0012 per transaction**.

---

## 15. Reliability and Fault Tolerance Architecture

### 15.1 SLO Targets

| Metric | Target | Guardrail | Alert Threshold |
|---|---|---|---|
| Platform availability | ≥99.9% | ≥99.5% | <99.5% for 15 min |
| Payment success rate | ≥95% | ≥92% | <92% for 24h |
| Daraja callback p95 latency | <15s | <45s | >45s for 2h |
| A2A p99 latency | <300ms | <500ms | >500ms for 1h |
| LLM inference p95 | <1s | <3s | >3s for 30 min |
| P1 incident acknowledgement | ≤15 min | — | — |
| Core payment path RTO | ≤2 hours | — | — |
| Payment record RPO | Near-zero | — | — |

### 15.2 Failure Modes and Recovery

| Failure | Detection | Auto-Recovery | User Impact |
|---|---|---|---|
| Daraja API 5xx | HTTP status code | Queue + exponential backoff (3×: 30s, 90s, 270s) | "Processing — please wait" |
| STK Push callback not received | 30s timeout | STK Query loop (every 15s, max 5 attempts) | Live status updates via SSE |
| All STK Query retries exhausted | Max retries counter | EXPIRED state; user notification | "Payment timed out — try again" |
| Daraja OAuth token invalid | 401 from Daraja | Re-fetch token, re-cache, retry original call once | None visible |
| A2A call timeout from MAP | 5s timeout | Retry once; then give user manual instructions | "Processing delayed — or pay manually via..." |
| LLM provider failure (one tier) | AI Gateway latency/5xx | Auto-cascade to next tier | None visible |
| D1 write failure | ORM error | Emergency write to DO SQLite; background reconcile | None visible |
| Customer drops after STK sent | No callback (human) | Store pending in DO; WhatsApp reminder at +2 min; expire +10 min | Reminder message |
| Cloudflare Nairobi PoP degraded | CF health check | Auto-failover to Johannesburg PoP | None visible |
| Duplicate payment attempt | Idempotency key match | Return existing result immediately | None — no double charge |

### 15.3 Queue and Retry Architecture

```
Daraja STK Push retries (via Cloudflare Queue):
  Attempt 1: immediate
  Attempt 2: +30 seconds
  Attempt 3: +90 seconds
  Attempt 4: +270 seconds (~4.5 min)
  If all 4 fail: item moves to DLQ; ops team notified; user receives failure message

A2A call retries (in-band, synchronous):
  Attempt 1: immediate
  Attempt 2: +5 seconds
  Max 2 attempts; on failure → fallback to manual payment instructions

STK Query polling:
  Every 15 seconds, max 5 attempts
  After 5 attempts: EXPIRED state
```

---

## 16. Security Architecture

### 16.1 Full Security Control Matrix

| Control | Mechanism | Enforcement Point |
|---|---|---|
| Transport encryption | TLS 1.3 (target) / TLS 1.2 (minimum) | All inter-service and external communications |
| Webhook authentication | HMAC-SHA256 signature check | `/whatsapp/webhook`, `/daraja/callback` — Ingress Worker |
| API authentication | OAuth2 Bearer JWT, short TTL | A2A server, MCP server — all authenticated endpoints |
| User authentication | Channel identity + STK PIN (Daraja) | Per-channel as described in Section 9.2 |
| Authorization | JWT scope check, RBAC, tenant isolation | Every API endpoint; every D1 query |
| Secrets management | Wrangler encrypted secrets + key rotation | All credentials at rest |
| Data encryption at rest | AES-256 (Cloudflare default) + per-tenant KMS for PII | D1, R2, KV |
| PIN enforcement | Detection + redaction + flow invalidation | Ingress Worker, before any persistence |
| Fraud prevention | 10-rule scoring before every payment | Payment Orchestrator (pre-Daraja STK call) |
| Rate limiting | AI Gateway + WAF + per-tenant KV counters | Inbound traffic and per-tenant API usage |
| Audit trail | Immutable append-only `audit_log` | All security-sensitive operations across all services |
| Data residency | Cloudflare Nairobi PoP primary | All personal and financial data storage |
| Tenant isolation | `tenant_id` in all queries, DO ID construction, R2 key prefix | All data access layers |

### 16.2 Security Event Taxonomy

| Event Type | Trigger | Severity | Automated Response |
|---|---|---|---|
| `PIN_DISCLOSURE_ATTEMPT` | Potential PIN detected in chat message | HIGH | Redact; invalidate flow; safety message to user |
| `WEBHOOK_SIGNATURE_FAILURE` | HMAC mismatch on inbound webhook | HIGH | Silent 200; alert ops |
| `A2A_AUTH_FAILURE` | Invalid/expired/wrong-issuer A2A token | HIGH | Return 401; alert on pattern |
| `MCP_SCOPE_DENIED` | Token missing required scope for tool call | MEDIUM | Return 403 |
| `TENANT_AUTHZ_DENIED` | Cross-tenant data access attempt | CRITICAL | Block; immediate alert; create incident |
| `PAYMENT_POLICY_DENIED` | Transaction blocked by tenant policy | MEDIUM | Return error; log |
| `PAYMENT_RISK_ESCALATED` | Fraud score ≥50 | HIGH | Route to REVIEW_REQUIRED queue |
| `DARAJA_CALLBACK_MISMATCH` | Callback `CheckoutRequestID` not found in active transactions | HIGH | Reject; alert ops |
| `ADMIN_STEP_UP_REQUIRED` | Admin action attempted without step-up auth | MEDIUM | Block; prompt step-up; log |
| `RATE_LIMIT_EXCEEDED` | Tenant or IP exceeds defined rate limit | MEDIUM | Return 429; log |
| `DARAJA_CREDENTIAL_ROTATION_DUE` | Rotation schedule reached | MEDIUM | Alert ops for manual rotation |

### 16.3 Tenant Isolation Invariants

**Critical invariant: No data from tenant A must ever be readable by tenant B regardless of authentication state.**

Enforcement:
1. Every D1 query: `WHERE tenant_id = :token_tenant_id` — ORM enforces this; no raw SQL bypassing the ORM
2. Durable Object IDs: constructed as `${tenant_id}_${user_id}` — cross-tenant DO access is structurally impossible
3. R2 object key format: `{tenant_id}/{resource_type}/{object_id}` — tenant prefix-based IAM policy
4. KV cache keys: include `tenant_id` — caller verifies `tenant_id` match before using cached value
5. Any access to a resource where `tenant_id` ≠ token's `tenant_id` → `TENANT_AUTHZ_DENIED` event + 403 response

---

## 17. Observability Architecture

### 17.1 Structured Log Format (All Services)

```jsonc
{
  "ts": "2026-03-11T08:22:14.123Z",
  "service": "langopay-orchestrator",
  "level": "INFO",
  "correlation_id": "cor_abc123",
  "tenant_id": "ten_xyz",
  "user_id_hash": "sha256_...",           // SHA-256 hash — never plaintext user_id
  "intent_id": "int_abc",
  "event": "STK_DISPATCHED",
  "duration_ms": 237,
  "metadata": {
    "daraja_merchant_request_id": "...",
    "amount_kes": 9000,
    "target_type": "paybill",
    "paybill": "888880"
    // No phone numbers, no PII in logs
  }
}
```

All logs shipped to Cloudflare Logpush → R2 for long-term storage. Real-time aggregated metrics to Cloudflare Analytics Engine.

### 17.2 Alert Thresholds

| Metric | Alert Condition | Severity | Owner |
|---|---|---|---|
| Payment success rate | <92% for 24h rolling | P1 | CTO + Payments Lead |
| Daraja callback p95 | >45s for 2h | P1 | Payments Lead |
| A2A p99 latency | >500ms for 1h | P2 | Platform Eng |
| Platform 5xx rate | >0.5% for 15 min | P1 | CTO |
| Fraud flag rate | >5% of transactions for 4h | P2 | Payments + Risk |
| PIN_DISCLOSURE_ATTEMPT | Any occurrence | P2 | Security |
| TENANT_AUTHZ_DENIED | Any occurrence | P1 | CTO + Security |
| LLM cost MoM spike | >25% | P3 | CEO + CTO |
| Daraja OAuth cache miss | >5% rate | P3 | Payments Eng |
| DLQ depth | >100 unprocessed | P2 | Payments Eng |

### 17.3 Distributed Tracing

`correlation_id` (UUID v4) is injected at the Ingress Worker and propagated through all downstream service calls as:
- `X-Correlation-ID` HTTP header on all service-to-service calls
- Included in all structured log events
- Stored in `payment_events.correlation_id` and `audit_log.correlation_id`

Full trace reconstruction for any transaction or security incident:

```sql
SELECT * FROM audit_log WHERE correlation_id = 'cor_abc123' ORDER BY created_at;
SELECT * FROM payment_events WHERE intent_id = (
  SELECT id FROM payment_intents WHERE correlation_id = 'cor_abc123'
) ORDER BY created_at;
```

---

## 18. Compliance Architecture

### 18.1 Regulatory Perimeter

| Regulation | Authority | Scope |
|---|---|---|
| Kenya Data Protection Act 2019 | ODPC | All personal data of Kenyan users; data minimization; breach notification |
| AML/CFT Requirements | Central Bank of Kenya | All payment transactions; SAR reporting; sanctions screening |
| Daraja ISV Certification | Safaricom | Live M-Pesa API access; go-live security audit |
| WhatsApp Business Policy | Meta | Channel usage and messaging content policy |
| CBK Payment Service Provider License | CBK | Required when transaction volumes reach CBK threshold (legal counsel advising; expected Month 12–18) |
| KRA Tax Compliance | Kenya Revenue Authority | Corporate tax; VAT as applicable |

### 18.2 KYC Architecture

**Provider:** Smile Identity (Africa-specialist KYC/AML)
**Sanctions screening:** 1,100+ sanctions lists; checked on user onboarding and on high-risk transaction events

| KYC Tier | Enables | Verification Method |
|---|---|---|
| Tier 0 — Unverified | Balance checks; payments <KES 5,000 | Phone OTP only |
| Tier 1 — Basic | Payments up to KES 70,000; standard daily limits | National ID/passport + Smile Identity document check |
| Tier 2 — Full | Bulk payroll; cross-border; enterprise features | Full biometric match + document verification via Smile Identity |

**KYC Document Storage:** Structured metadata in D1; actual document files in R2 (AES-256, per-document key, Compliance-role access only).

### 18.3 SAR (Suspicious Activity Report) Pipeline

```
Fraud engine flags pattern → Compliance module queues for review
     → Within 48h (SLA): human review
     → Confirmed suspicious → SAR generated
       { transaction details, parties (hashed), date, pattern, supporting evidence }
     → SAR submitted to CBK per reporting requirements
     → Full workflow recorded in audit_log with immutable timestamps
```

### 18.4 Data Retention

| Data Type | Retention | Basis |
|---|---|---|
| Financial transaction records | 7 years | CBK regulatory requirement |
| KYC documents | 5 years post-account closure | CBK AML |
| Audit log | 7 years | CBK + Kenya DPA 2019 |
| Conversation logs (non-payment) | 90 days | Operational necessity + DPA minimization |
| Redacted PIN disclosure segments | 30 days then purge | Security investigation window |
| Daraja OAuth tokens | 3599 seconds (KV TTL) | Daraja spec |

---

## 19. Scale and Migration Architecture

### 19.1 Cloudflare-to-AWS Migration Triggers

| Phase | Trigger | Moves to AWS af-south-1 | Stays on Cloudflare |
|---|---|---|---|
| **Current** | <5,000 daily transactions | — | Everything |
| **Phase A** | ≥5,000 daily txns sustained 30 days | PostgreSQL 16 (RDS Multi-AZ), Redis 7 (ElastiCache) | Workers, AI Gateway, Pages, WAF |
| **Phase B** | ≥50,000 daily txns | + SQS + Celery workers, S3 + KMS (KYC docs) | Workers (edge ingress), AI Gateway, Pages |
| **Phase C** | ≥500,000 daily txns | Full ECS/EKS compute, RDS, ElastiCache, SQS, S3 | Cloudflare as CDN + WAF + DDoS only |

**AWS af-south-1 (Cape Town) rationale:** Closest AWS region to Nairobi (~20ms vs 180ms+ from eu-west-1). Required for adequate M-Pesa payment latency at scale.

### 19.2 API Contract Stability Guarantee

During all migration phases:
- A2A API contracts (`/a2a`, `/.well-known/agent.json`) — frozen at v1; no breaking changes
- MCP tool contracts — frozen at v1
- Internal REST endpoint paths — stable across phases
- Channel webhook paths — stable across phases
- All existing SLO targets remain in force

Migration phases change the storage and compute backends only. The API surface visible to callers (external agents, channel providers, Daraja) remains unchanged.

### 19.3 Phase A — PostgreSQL Migration Plan

When trigger is reached:
1. Provision AWS RDS PostgreSQL 16 Multi-AZ in af-south-1
2. Schema migration: D1 SQLite → PostgreSQL (column types and constraints)
3. Dual-write period: writes go to both D1 and RDS; reads from D1
4. Read cutover: switch reads to RDS; verify consistency
5. Write cutover: write to RDS only; D1 becomes read-only archive
6. D1 decommission after 30-day verification window

All A2A/MCP and channel API contracts remain unchanged throughout.

---

## 20. Architecture Decision Records

### ADR-01 — Cloudflare as Primary Infrastructure

**Status:** Accepted
**Context:** Needed to choose primary deployment platform for Phase 1.
**Decision:** All Phase 1–2 workloads run on Cloudflare Workers, D1, R2, KV, Queues, and AI Gateway.
**Rationale:** Sub-20ms latency at Nairobi PoP. Near-zero-cost Llama inference (10K neurons/day free; $0.011/1K beyond) reduces blended LLM cost to ~$0.0005/interaction. Zero egress on R2. Operational simplicity. Migration path to AWS is defined.
**Trade-offs:** D1 SQLite limits at scale. Durable Object concurrency limits. Vendor concentration risk (mitigated by stable API contract requirement across migration phases).

---

### ADR-02 — LangoPay as Isolated Payment Execution Layer

**Status:** Accepted
**Context:** Decided whether MAP domain agents call Daraja directly or delegate to LangoPay.
**Decision:** All Daraja interactions are exclusively within LangoPay. MAP domain agents are A2A clients only.
**Rationale:** One ISV certification shared across all MAP agents via delegation. If a domain agent is compromised, it cannot access Daraja credentials or initiate unauthorized payments. KYC/AML and fraud controls are implemented once. LangoPay's public Agent Card creates a global M-Pesa distribution channel independent of MAP.
**Trade-offs:** A2A overhead (~20ms) on every payment. Mitigated: within latency budget; bounded retries and manual fallback instructions handle LangoPay unavailability.

---

### ADR-03 — No PIN Processing in Any Chat System

**Status:** Accepted — IMMUTABLE
**Context:** Deciding where M-Pesa PIN authorization occurs.
**Decision:** Kynes and LangoPay systems never request, accept, transmit, or store M-Pesa PIN. Entry is only on Daraja STK prompt. Detection and redaction are mandatory pre-persistence checks.
**Rationale:** CBK and Safaricom guidelines. Any PIN in our systems is an attack surface. User trust in a fraud-aware market like Kenya depends on visible enforcement.
**Trade-offs:** None accepted. This decision is immutable.

---

### ADR-04 — A2A Protocol for Inter-Agent Communication

**Status:** Accepted
**Context:** Needed to pick the protocol for MAP-to-LangoPay and future external agent communication.
**Decision:** Agent2Agent (A2A) protocol (Linux Foundation — Google-contributed) is the standard for all inter-agent task delegation and streaming.
**Rationale:** Open standard — external enterprise agents (Salesforce, SAP, etc.) can integrate without custom SDKs. Built-in SSE streaming for real-time payment status. Industry-aligned for multi-agent ecosystem interoperability. Now governed by the Linux Foundation with SDKs in Python, Go, JS, Java, and .NET.
**Trade-offs:** Emerging protocol with growing but still maturing tooling. Mitigated: major cloud vendors and 140+ contributors actively building; official JS SDK at `a2a-js`.

---

### ADR-05 — Append-Only Event-Driven Payment State

**Status:** Accepted
**Context:** Deciding payment state persistence pattern.
**Decision:** Payment intent state transitions are stored as append-only events. No payment record is overwritten or deleted.
**Rationale:** Full forensic timeline for every payment is always reconstructable. CBK requires complete audit trails. Incident debugging requires complete event sequence, not just final state. Eliminates lost-update race conditions.
**Trade-offs:** Read queries for "current state" require either a computed view or latest-event query. Accepted: query volume is low per transaction.

---

## 21. Resolved Architecture Questions

> All formerly-open questions resolved as of March 2026. Decisions documented here are binding unless superseded by a subsequent ADR.

| # | Question | Resolution | Rationale | Resolved By |
|---|---|---|---|---|
| OQ-01 | KES amount threshold triggering mandatory Tier 2 KYC | **KES 50,000 per single transaction; KES 150,000 cumulative per 30-day rolling window.** Below these thresholds, Tier 1 (national ID + phone verification) is sufficient. | Aligns with Safaricom's own M-Pesa per-transaction limit of KES 70,000 for C2B. Setting the KYC-2 trigger below the M-Pesa ceiling (KES 50K vs 70K) provides a safety margin. The 30-day cumulative cap (KES 150K) catches structuring patterns where users split large amounts across many small transactions to avoid KYC. CBK AML guidance recommends enhanced due diligence for transactions that, individually or cumulatively, exceed risk thresholds — the exact threshold is at the discretion of the payment service operator. | Compliance + Payments |
| OQ-02 | Admin step-up auth mechanism | **WebAuthn passkey (primary) with OTP fallback.** Web admin portal prompts for passkey re-authentication on sensitive operations. If the device/browser does not support WebAuthn, falls back to phone-based OTP re-challenge (6-digit, 5-minute TTL, max 3 attempts). | WebAuthn provides phishing-resistant strong auth without shared secrets. OTP fallback ensures accessibility for administrators on older devices. Step-up auth is required for: bulk reversal, payout policy changes, role assignment changes, tenant suspension, financial commitment >KES 50,000, and compliance data export. | CTO + Security |
| OQ-03 | Retention period for redacted conversation segments | **30 days, then hard-delete.** Redacted segments (where PIN or sensitive content was detected) are stored in a quarantine table (`redacted_segments`) with `created_at` timestamp. A scheduled Cloudflare Cron Trigger runs daily and hard-deletes rows older than 30 days. | 30 days provides sufficient window for security investigation of PIN disclosure patterns without indefinitely retaining potentially sensitive fragments. Kenya DPA 2019 data minimisation principle supports short retention. The original un-redacted content is never persisted anywhere. | Compliance + Legal |
| OQ-04 | Fraud score thresholds | **≥80 = Auto-Block; 50–79 = REVIEW_REQUIRED (paused, manual review); <50 = Allow.** These are the production defaults. The thresholds are configurable via KV keys (`FRAUD_BLOCK_THRESHOLD`, `FRAUD_REVIEW_THRESHOLD`) without requiring a deploy — this allows the Ops team to tighten thresholds during a fraud spike incident (see runbook §4.4). | Draft thresholds of ≥50/≥80 validated against simulated fraud scenarios during sandbox testing. False-positive rate at 50-review threshold: <3% in testing. Block threshold of 80 limits automatic transaction denial to clear-cut abuse patterns (velocity + amount cap violations). | Payments + Risk |
| OQ-05 | Minimum evidence set for compliance package before first production payment | **All of the following must be completed and documented:** 1. Daraja ISV production credentials received and validated. 2. C2B callback and validation URLs registered with Daraja. 3. End-to-end STK Push tested in production (real KES, small amount, refunded). 4. KYC/AML integration with Smile Identity tested (real ID verification). 5. Audit log immutability validated (attempted UPDATE/DELETE rejected at DB level). 6. PIN redaction tested with positive and negative samples in staging. 7. Incident runbooks reviewed by on-call engineers (signed off). 8. Kenya DPA 2019 registration confirmed active with ODPC. 9. On-call schedule active with ≥2 engineers in rotation. 10. Fraud rules FR-01 through FR-10 active with alerting. Evidence artifacts stored in `/compliance/go-live-evidence/` in R2 and indexed in investor data room. | This is the minimum set that Compliance Lead, CTO, and Payments Lead must all sign off on before the first real-money payment. Safaricom ISV go-live review may require additional artefacts — confirm during certification. | Compliance |
| OQ-06 | Cross-border payment rail abstraction | **Deferred to Phase 3 design sprint.** The Daraja Adapter will be refactored to implement a `PaymentRailAdapter` interface with methods: `authenticate()`, `initiatePayment()`, `queryStatus()`, `processCallback()`, `initiateReversal()`. Daraja becomes `DarajaRailAdapter implements PaymentRailAdapter`. Non-Daraja rails (MTN MoMo Uganda, Vodacom M-Pesa Tanzania) will implement the same interface. The `PaymentOrchestrator` routes to the correct adapter based on `target_country` + `target_rail` in the payment intent. | Interface abstraction deferred because premature extraction before a second rail is integrated risks wrong abstractions. Will be designed when the first non-Daraja rail (likely MTN MoMo Uganda) is integrated in Month 11–14. | Payments Engineering |

---

## 22. Go-Live Architecture Checklist

### Infrastructure
- [ ] Cloudflare Workers deployed to production (Nairobi PoP primary)
- [ ] D1 schema migrations applied and tested
- [ ] KV namespaces created and configured
- [ ] R2 bucket with AES-256 and per-tenant key policy active
- [ ] Queues and DLQ configured (retention TTL, visibility timeout)
- [ ] AI Gateway configured (cache enabled, tier routing policy applied)
- [ ] Wrangler secrets set for all Daraja credentials and OAuth secrets

### Security
- [ ] WhatsApp webhook signature verification (HMAC-SHA256) active and tested with real events
- [ ] Telegram webhook token validation active
- [ ] Daraja callback IP allowlist configured
- [ ] A2A token validation tested: valid token passes; expired/wrong-issuer/wrong-scope tokens rejected
- [ ] MCP tool-level scope enforcement tested for all 5 tools
- [ ] PIN detection pipeline tested: positive samples (should detect + redact), negative samples (amounts and order IDs should pass)
- [ ] Tenant isolation tested: request with tenant_A token cannot read tenant_B data
- [ ] Rate limiting active on all public endpoints

### Payments
- [ ] Daraja production ISV credentials validated (Safaricom go-live approved)
- [ ] C2B callback and validation URLs registered with Daraja
- [ ] End-to-end STK Push tested in production environment
- [ ] STK Query fallback tested with simulated callback delay (>30s)
- [ ] Idempotency tested: same request twice returns same result, not two charges
- [ ] Daraja callback replay tested: duplicate callback processed exactly once
- [ ] OAuth token KV cache working correctly (no per-request re-fetch)

### Compliance
- [ ] KYC/AML integration with Smile Identity tested end-to-end
- [ ] Audit log immutability validated: no UPDATE or DELETE is possible
- [ ] SAR workflow documented and tested with simulated suspicious transactions
- [ ] Data retention policies applied and verified in D1
- [ ] Kenya DPA 2019 registration confirmed active

### Observability
- [ ] All SLO alerts active and routed to on-call channel
- [ ] Security event alerts active (TENANT_AUTHZ_DENIED, PIN_DISCLOSURE_ATTEMPT, A2A_AUTH_FAILURE)
- [ ] Structured logging with correlation IDs confirmed end-to-end (ingress to callback)
- [ ] DLQ depth alert active
- [ ] On-call schedule active with documented escalation path and runbooks

### Operational Readiness
- [ ] Manual payment fallback instructions confirmed working on all channels
- [ ] Admin portal RBAC tested for Owner, Manager, Staff, Support, and Compliance roles
- [ ] Daraja outage incident tabletop exercise completed
- [ ] Fraud spike tabletop exercise completed
- [ ] First production payment signed off by CTO, Payments Lead, and Compliance Lead

---

*End of document. Version 2.0. Full Detail Edition. March 2026.*
