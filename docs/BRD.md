# Kynes.ai — Business Requirements Document (BRD)

| Field | Value |
|---|---|
| Document | Business Requirements Document |
| Version | 1.0 |
| Date | March 2026 |
| Status | Draft — Awaiting Stakeholder Sign-Off |
| Company | Kynes.ai |
| Products | Kynes Multi-Agent Platform (MAP) + LangoPay Payment Intelligence Agent |
| Classification | CONFIDENTIAL — Founding Team, Engineering, and Investors |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Business Context & Opportunity](#2-business-context--opportunity)
3. [Business Objectives](#3-business-objectives)
4. [Stakeholders](#4-stakeholders)
5. [Scope](#5-scope)
6. [Product Descriptions](#6-product-descriptions)
7. [Functional Requirements — Kynes MAP](#7-functional-requirements--kynes-map)
8. [Functional Requirements — LangoPay](#8-functional-requirements--langopay)
9. [Functional Requirements — Shared Platform](#9-functional-requirements--shared-platform)
10. [Non-Functional Requirements](#10-non-functional-requirements)
11. [System Architecture Overview](#11-system-architecture-overview)
12. [Data Requirements](#12-data-requirements)
13. [Integration Requirements](#13-integration-requirements)
14. [User Roles & Permissions](#14-user-roles--permissions)
15. [Billing & Revenue Model](#15-billing--revenue-model)
16. [User Stories](#16-user-stories)
17. [Acceptance Criteria](#17-acceptance-criteria)
18. [Localization & Accessibility](#18-localization--accessibility)
19. [Security & Compliance Requirements](#19-security--compliance-requirements)
20. [Risks, Assumptions & Constraints](#20-risks-assumptions--constraints)
21. [Product Roadmap & Phasing](#21-product-roadmap--phasing)
22. [Success Metrics & KPIs](#22-success-metrics--kpis)
23. [Dependencies](#23-dependencies)
24. [Appendices & Cross-References](#24-appendices--cross-references)

---

## 1. Executive Summary

### 1.1 Purpose

This Business Requirements Document (BRD) defines the complete business, functional, and non-functional requirements for Kynes.ai — an autonomous AI agent platform and payment intelligence system targeting East African SMEs. It consolidates requirements from all technical and business documentation into a single authoritative reference for stakeholders, engineering, and investors.

### 1.2 Products

Kynes.ai operates **two commercially distinct but architecturally integrated products**:

- **Kynes MAP (Multi-Agent Platform)** — Deploys domain-specific AI agents for East African SMEs across 10 business verticals: Hospitality, Real Estate, Healthcare, Retail, Finance/SACCO, Agriculture, Education, HR & Staffing, Logistics, and Legal. Agents operate conversationally across WhatsApp, Telegram, USSD, and Web.

- **LangoPay (Payment Intelligence Agent)** — A payment agent that executes M-Pesa transactions via natural language in English and Swahili. LangoPay is both a first-party agent within MAP and a standalone A2A-compatible service discoverable by any external enterprise agent.

### 1.3 Core Value Proposition

**Before Kynes.ai:** SME workflows are fragmented — chat in one app, payments in another, reconciliation done manually. A hotel booking takes 15–45 minutes, payment errors are high, and conversion is ~45%.

**After Kynes.ai:** A hotel booking takes ~23 seconds. The customer messages on WhatsApp, the AI agent checks availability, quotes a price, delegates payment to LangoPay, the customer enters their M-Pesa PIN on their phone, and the booking is auto-confirmed with a receipt — all in one conversation. Payment conversion: ~78%. Reconciliation: automatic.

### 1.4 Key Numbers

| Metric | Value |
|---|---|
| Combined Year 3 Revenue Target | $4.57M |
| M-Pesa Users (Kenya) | 37.9M addressable |
| Agent Domains on Kynes MAP | 10+ |
| Inter-Agent Protocol | A2A (Linux Foundation) |
| Pre-Seed + YC Funding | $750K ($250K + $500K) |
| BRD Readiness | ~97% (per Session 4 audit) |

---

## 2. Business Context & Opportunity

### 2.1 Market Opportunity

| Market | Size | Source |
|---|---|---|
| Africa AI Market (2030) | $4.2B | MarketsandMarkets |
| M-Pesa Kenya Annual Transaction Value | $314B (KES 40.69T) | Safaricom H1 FY25 |
| M-Pesa Active Users (Kenya 30-day) | 37.9M | Safaricom H1 FY25 |
| M-Pesa Active Users (East Africa) | 66.2M | Vodacom Group |
| East Africa SMEs | 44M+ | IFC/World Bank |
| Kenya SME Contribution to GDP | 40%+ | KNBS |

> **Data freshness:** Market data sourced from Safaricom H1 FY25 (October 2024). Direction of travel is growth: M-Pesa revenue +17.1% YoY.

**Serviceable Addressable Market (SAM):** Kenya tech-forward SMEs in 10 verticals with WhatsApp presence → ~500K businesses.

**Serviceable Obtainable Market (SOM):** 5,200 paying MAP customers by Year 3 (1% of SAM) → $4.57M revenue.

### 2.2 Problem Statement

East African SMEs operate in a mobile-first economy where M-Pesa is the dominant financial rail. Today, these businesses face:

1. **Fragmented workflows** — Customer communication on WhatsApp/SMS, payments on M-Pesa separately, reconciliation done manually in spreadsheets.
2. **Payment friction** — Customers must switch apps, type paybill numbers, enter amounts manually. This causes errors, drop-offs, and delayed payments.
3. **No automation** — Booking, invoicing, reminders, and collections are all manual processes consuming 4–8 hours per week per business.
4. **No AI agent access** — Existing AI assistants (ChatGPT, Claude) cannot execute real financial transactions on local payment rails.

### 2.3 Solution

Kynes.ai solves all four problems with a single platform:

- **Unified agent experience** — One WhatsApp conversation handles booking, payment, confirmation, and follow-up.
- **In-conversation payments** — LangoPay executes M-Pesa STK Push within the agent conversation. No app switching.
- **Full automation** — Scheduling, reminders, collections, reconciliation, and reporting are automated by domain agents.
- **A2A interoperability** — Any agent (internal or external) can delegate payments to LangoPay via the A2A protocol.

### 2.4 Competitive Advantage — Five-Layer Moat

| Layer | Moat | Time to Replicate |
|---|---|---|
| 1. Daraja ISV Certification | Single certification shared across all MAP agents via LangoPay | 3–6 months per agent |
| 2. Cross-Domain Payment Data | Transaction data across all 10 verticals = most complete picture of East African SME financial behaviour | 2+ years |
| 3. Merchant DB + Swahili NLP | 15+ pre-loaded paybills; Swahili payment intent accuracy at 94% | 12+ months of training data |
| 4. A2A Network Effect | Every agent that connects to LangoPay increases value for all participants | Exponential |
| 5. Developer Ecosystem Lock-In | Marketplace developers use LangoPay MCP tools by default | Grows with marketplace |

---

## 3. Business Objectives

### 3.1 Strategic Objectives

| ID | Objective | Success Measure | Timeline |
|---|---|---|---|
| BO-01 | Become the default payment execution layer for AI agents in East Africa | First production AI-agent-initiated M-Pesa transaction | Month 3 |
| BO-02 | Prove product-market fit with East African SMEs | 50 paying MAP customers with ≥40% LangoPay payment adoption | Month 6 |
| BO-03 | Achieve repeatable B2B sales motion | ≥35% pilot-to-paid conversion, <5% monthly churn | Month 9 |
| BO-04 | Build platform flywheel (agents → payments → data → better agents) | 15+ marketplace agents with LangoPay payments enabled | Month 9 |
| BO-05 | Demonstrate Series A readiness | 100+ customers, $35K+ MRR, first external A2A enterprise integration | Month 12 |
| BO-06 | Expand to East Africa | Uganda + Tanzania pilots with M-Pesa Global cross-border | Month 15–18 |

### 3.2 Financial Objectives

| Metric | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Total Revenue | $132,000 | $752,000 | $4,568,000 |
| Gross Margin | 65% | 75% | 80% |
| EBITDA | ($294,000) | ($56,000) | $2,285,000 |
| MAP Paying Customers (year-end) | 92 | 314 | 5,200 |
| Combined MRR (Month 12) | $51,000 | — | — |

**Path to profitability:** EBITDA-positive by Month 22.

---

## 4. Stakeholders

### 4.1 Stakeholder Register

| Stakeholder | Role | Interest | Engagement Level |
|---|---|---|---|
| **Founding Team** | Product direction, engineering, fundraising | Full product and business ownership | Decision-maker |
| **T2 SME Tenants** | Primary customers (B2B) | Operational efficiency, payment automation, customer retention | Key user — direct feedback loop |
| **T3 Subscribers** | End-user consumers (B2B2C) | Pay rent, fees, bills via WhatsApp/USSD; self-service queries | End user — experience quality |
| **Third-Party Developers** | Marketplace ecosystem | Publish agent templates and skill packs; earn revenue | Contributor — ecosystem growth |
| **Safaricom** | ISV certification, Daraja API provider | Platform adoption, API usage volume | Partner — regulatory dependency |
| **Central Bank of Kenya (CBK)** | Financial services regulator | AML/KYC compliance, consumer protection | Regulator — compliance obligation |
| **ODPC Kenya** | Data protection authority | DPA 2019 compliance | Regulator — compliance obligation |
| **Y Combinator** | Investor (SAFE, $500K) | Revenue growth, product milestones, defensibility | Investor — governance |
| **Angel Investors** | Pre-seed (KES 30M / ~$250K) | Return on investment, milestone achievement | Investor — governance |

### 4.2 User Tiers (B2B2C Model)

| Tier | Definition | Example | Relationship to Kynes |
|---|---|---|---|
| **T1** | Kynes platform | Kynes.ai itself | Operator |
| **T2** | SME tenants (business customers) | Hotel, real estate agency, clinic | Paying SaaS subscriber |
| **T3** | End-user subscribers (consumers) | Hotel guest, rental tenant, patient | Interacts via agent channels |

---

## 5. Scope

### 5.1 In Scope (V1 — Phase 1)

| Area | Scope |
|---|---|
| **Kynes MAP** | Agent orchestration (Orchestrator + Sub-Agent pattern), No-Code Builder, 5 initial domains (Hospitality, Real Estate, Healthcare, Retail, Finance/SACCO), Admin Portal, Agent Marketplace (framework) |
| **LangoPay** | STK Push (C2B), Paybill resolution, Buy Goods, Contact Memory, A2A Server, MCP Server, Fraud Engine (10 rules), KYC/AML (Smile Identity), Swahili + English NLP |
| **Channels** | WhatsApp (Meta Cloud API direct), Telegram (Bot API), USSD (Africa's Talking), Web (Cloudflare Pages portal) |
| **Billing** | T2 subscription tiers (Free/Starter/Growth/Enterprise), credit system, Paystack (card) + Daraja STK Push (M-Pesa) billing |
| **Infrastructure** | Cloudflare-native stack (Workers, D1, DO, KV, R2, Queues, AI Gateway, Pages) |
| **Compliance** | KYC Tiers 1–3, AML heuristics, CBK SAR generation, Kenya DPA 2019, audit trail |
| **Localization** | English + Swahili (agent-facing at launch; admin portal Swahili in Phase 2) |

### 5.2 Out of Scope (Deferred to Future Phases)

| Area | Phase | Notes |
|---|---|---|
| Remaining 5 domains (Agriculture, Education, HR, Logistics, Legal) | Phase 1 Month 5–14 | Rolled out incrementally per roadmap |
| B2C Disbursement, Bulk Payroll | Phase 2 (Month 4–5) | Requires B2C API approval from Safaricom |
| Scheduled Payments, Bill Manager | Phase 2 (Month 6) | Recurring billing via Daraja Bill Manager |
| Cross-Border (Uganda, Tanzania, Rwanda) | Phase 3 (Month 11–14) | M-Pesa Global; regulatory per-country |
| Voice Payments, Dynamic QR | Phase 3 (Month 10–12) | Whisper transcription, retail POS |
| Native Mobile Application | Phase 3+ | Web-first at launch |
| Non-M-Pesa Payment Rails (Airtel Money, T-Kash, Card-Present) | Phase 3+ | Deferred; `PaymentRailAdapter` interface designed |
| AWS Migration | Scale-triggered | Triggered at 10K concurrent payment sessions |

### 5.3 Boundary Constraints

- **LangoPay is the sole M-Pesa execution layer.** No MAP domain agent may hold Daraja credentials or call Daraja APIs directly. All payment execution is delegated via A2A.
- **M-Pesa PIN never enters Kynes systems.** PIN entry occurs exclusively on the Safaricom SIM toolkit (STK prompt). PIN disclosure in chat is detected, redacted, and the flow is invalidated.
- **Data residency: Africa only.** Personal and financial data resides at Cloudflare Nairobi PoP (primary) with Johannesburg as fallback. No personal data leaves Africa without explicit user consent.

---

## 6. Product Descriptions

### 6.1 Kynes MAP — Multi-Agent Platform

**What:** A platform for deploying autonomous AI agents for East African SMEs across 10 business domains.

**How it works:**
1. T2 SME admin signs up, selects a business domain (e.g., Real Estate), and configures their agent via the No-Code Builder.
2. The agent deploys to WhatsApp, Telegram, USSD, and/or Web.
3. T3 subscribers (e.g., rental tenants) interact with the agent conversationally — pay rent, report maintenance, query balances.
4. The agent delegates all payment operations to LangoPay via A2A.
5. Admin monitors everything via the Admin Portal: payments, subscribers, analytics, billing.

**Architecture pattern:** Each domain agent consists of a `DomainOrchestratorDO` (resolves identity, classifies intent, routes) + N `WorkflowSubAgentDO` instances (each owns one workflow, persists state, executes steps). All implemented as Cloudflare Durable Objects.

**Key capabilities:**
- No-Code Agent Builder: 12 features, 10 workflow step types (see §7.1)
- Marketplace: developer-published agent templates and skill packs (see §7.2)
- Admin Portal: 11 implemented pages + 3 planned (Phase 2) with full RBAC (see §7.5)
- Multi-channel: WhatsApp, Telegram, USSD, Web — all from one builder configuration

### 6.2 LangoPay — Payment Intelligence Agent

**What:** A payment agent that executes M-Pesa transactions via natural language in English and Swahili.

**How it works:**
1. User or agent says "Pay KES 9,000 for booking BK-123" (or "Lipa stima" for electricity).
2. LangoPay's NLP engine extracts amount, recipient (paybill/phone), and reference.
3. Fraud engine scores the transaction (<50 allow, 50–79 review, ≥80 block).
4. User confirms → STK Push sent to customer's phone via Daraja.
5. Customer enters M-Pesa PIN on SIM toolkit (never in Kynes systems).
6. Daraja callback → payment confirmed → receipt sent.

**Dual interface:**
- **A2A Server** (`api.langopay.co/a2a`) — Agent-to-agent delegation. Any A2A-compatible agent can discover and use LangoPay.
- **MCP Server** (`api.langopay.co/mcp`) — 5 tools (`send_mpesa`, `pay_bill`, `check_balance`, `check_transaction`, `bulk_payroll`) accessible to any LLM.

**Agent Card:** Publicly discoverable at `api.langopay.co/.well-known/agent.json`.

### 6.3 The Flywheel

```
More MAP agents deployed → More payments through LangoPay
        ↓                           ↓
  More agent templates        Better fraud detection
  in marketplace              Better merchant DB
        ↓                     Better Swahili NLP
  More developers                    ↓
  publish agents            Higher payment success rates
        ↓                           ↓
  More SME customers          More SMEs trust the
  subscribe                   payment flow
        ↓                           ↓
  More MAP agents deployed → More payments through LangoPay → ...
```

---

## 7. Functional Requirements — Kynes MAP

### 7.1 FR-MAP-01: No-Code Agent Builder

**Priority:** HIGH | **Phase:** 1 | **Source:** 05-technical-design.md §21

The No-Code Agent Builder is a React + TypeScript web application on Cloudflare Pages enabling T2 admins to configure, customize, and deploy agent suites without writing code.

**URL:** `https://app.kynes.ai/{tenantId}/builder`

| Req ID | Requirement | RBAC |
|---|---|---|
| FR-MAP-01.1 | Admin shall activate/deactivate domain suites (e.g., Real Estate, Hospitality) | `tenant_admin` |
| FR-MAP-01.2 | Admin shall enable/disable individual sub-agents and configure trigger intents, prompts, and workflow step overrides | `tenant_admin` or `builder:write` |
| FR-MAP-01.3 | Admin shall create custom sub-agents from blank or marketplace templates with workflow steps, tools, and intents | `tenant_admin` |
| FR-MAP-01.4 | Admin shall use a visual workflow step editor supporting 10 step types: Message, User Input, Payment, Data Query, Data Write, Document, Notification, Approval, Conditional, Delay | `tenant_admin` or `builder:write` |
| FR-MAP-01.5 | Admin shall edit system prompts, greeting messages, and per-step instructions in English and Swahili with preview | `tenant_admin` or `builder:write` |
| FR-MAP-01.6 | Admin shall assign MCP tools and skill packs to sub-agents from the platform catalog and marketplace | `tenant_admin` |
| FR-MAP-01.7 | Admin shall configure channels: WhatsApp (Meta Embedded Signup), Telegram bot token, USSD code, Web widget embed | `tenant_admin` |
| FR-MAP-01.8 | Admin shall configure M-Pesa paybill/till, LangoPay A2A credentials, transaction limits, and payment message templates | `tenant_admin` |
| FR-MAP-01.9 | Admin shall set branding: display name, welcome message, logo (R2), colour scheme | `tenant_admin` or `builder:write` |
| FR-MAP-01.10 | Admin shall test agent conversations in a sandbox (no real payments; sandbox Daraja) | `tenant_admin` or `builder:write` |
| FR-MAP-01.11 | Admin shall publish/deploy agent to production channels with `tenant_admin` confirmation | `tenant_admin` |
| FR-MAP-01.12 | Admin shall view version history and roll back to previous configurations (versioned snapshots in R2) | `tenant_admin` |

### 7.2 FR-MAP-02: Agent Marketplace

**Priority:** HIGH | **Phase:** 1 (framework) + Phase 2 (full launch) | **Source:** 05-technical-design.md §22

| Req ID | Requirement |
|---|---|
| FR-MAP-02.1 | T2 tenants shall browse marketplace listings filtered by domain, category, rating, and price |
| FR-MAP-02.2 | T2 tenants shall install agent templates and skill packs into their domain suite (free listings: immediate; paid: via Paystack checkout) |
| FR-MAP-02.3 | Installed templates shall be customizable via the No-Code Builder |
| FR-MAP-02.4 | Third-party developers shall register with KYC Lite verification (Smile Identity), accept Developer ToS, and await Kynes review (< 48h SLA) |
| FR-MAP-02.5 | Developers shall upload agent template or skill pack bundles with metadata (name, description, category, screenshots, pricing) |
| FR-MAP-02.6 | Listings shall undergo automated validation (schema, security scan) and manual Kynes review (< 72h SLA) |
| FR-MAP-02.7 | Revenue split shall be 80% developer / 20% Kynes commission, paid monthly via LangoPay B2C (minimum KES 500) |
| FR-MAP-02.8 | T2 tenants shall rate and review installed listings (1–5 stars + optional text) |
| FR-MAP-02.9 | Developer updates shall be offered as optional upgrades; tenant controls when to apply |

### 7.3 FR-MAP-03: Domain Agent Orchestration

**Priority:** HIGH | **Phase:** 1 | **Source:** 04-domain-subagent-architecture.md

| Req ID | Requirement |
|---|---|
| FR-MAP-03.1 | Each domain shall be implemented as a `DomainOrchestratorDO` that resolves subscriber identity, classifies intent, and routes to the correct sub-agent |
| FR-MAP-03.2 | Each workflow shall be implemented as a `WorkflowSubAgentDO` that owns one workflow, persists state, and executes steps |
| FR-MAP-03.3 | The platform shall support 10 business domains: Hospitality, Real Estate, Healthcare, Retail, Finance/SACCO, Agriculture, Education, HR & Staffing, Logistics, Legal |
| FR-MAP-03.4 | Domains shall be extensible via the Domain Registry (`domain_registry` D1 table) — new domains require only data inserts, no core code changes |
| FR-MAP-03.5 | Each domain agent shall delegate ALL payment operations to LangoPay via A2A; no domain agent may call Daraja directly |
| FR-MAP-03.6 | The 4-tier LLM routing engine shall route queries: Tier 1 Llama 8B (55%), Tier 2 Llama 70B (25%), Tier 3 Claude Haiku (12%), Tier 4 GPT-4o/Sonnet (8%) via AI Gateway |

### 7.4 FR-MAP-04: T2 Tenant Onboarding

**Priority:** HIGH | **Phase:** 1 | **Source:** 05-technical-design.md §23

| Req ID | Requirement |
|---|---|
| FR-MAP-04.1 | SME admin shall sign up via `https://app.kynes.ai/signup` with business name, admin name, phone, email, business type; OTP verification; account created with 30-day free trial |
| FR-MAP-04.2 | Guided wizard (5 screens): select domain → enter payment details → configure channels → set branding → review & activate |
| FR-MAP-04.3 | LangoPay A2A credentials (client_id + client_secret) shall be auto-provisioned during onboarding and stored encrypted in KV |
| FR-MAP-04.4 | Sandbox mode shall be enabled by default; production payments require explicit admin action ("Enable Production Payments") |
| FR-MAP-04.5 | Pre-flight check before go-live: paybill validated against Daraja, webhook URLs active, at least one channel configured |
| FR-MAP-04.6 | Time targets: signup < 5 min, configured < 15 min, first test < 30 min, first subscriber < 7 days, first payment < 14 days |

### 7.5 FR-MAP-05: Admin Portal

**Priority:** HIGH | **Phase:** 1 | **Source:** 05-technical-design.md §25

**URL:** `https://app.kynes.ai/{tenantId}/admin`
**Auth:** CF Access JWT (production) / `dev-token` Bearer (dev). State persists to localStorage (`kynes:user`, `kynes:token`, `kynes:tenant`).

| Section | Route | Key Features | Status |
|---|---|---|---|
| **Login** | `/login` | Email-only login; matches email to tenant, redirects to dashboard or onboarding | Implemented |
| **Onboarding** | `/onboarding` | 5-step wizard to create a new tenant | Implemented |
| **Dashboard** | `/dashboard` | KPI cards (customers, conversations, payments, response time), refresh, setup checklist for new tenants | Implemented |
| **Conversations** | `/conversations` | Split-pane: filterable conversation list + message thread with test reply composer | Implemented |
| **Customers** | `/customers` | Searchable customer list with desktop table + mobile card layout | Implemented |
| **Payments** | `/payments` | Filterable transaction list (status + date range), CSV export, mobile card layout | Implemented |
| **Knowledge Base** | `/knowledge-base` | Tabbed: document upload (file picker + categories, R2 storage) + FAQ CRUD | Implemented |
| **Channels** | `/channels` | Channel configs (WhatsApp, Telegram, SMS, Web) with activate/suspend toggle | Implemented |
| **Analytics** | `/analytics` | Period-selectable KPIs + area charts (Recharts) | Implemented |
| **Billing** | `/billing` | Plan comparison cards, upgrade confirmation; Enterprise → mailto:sales@kynes.co | Implemented |
| **Settings** | `/settings` | Business profile, assistant config (tone, language, escalation, max auto-payment), branding, notifications (with save) | Implemented |
| **Agent Builder** | — | Full No-Code Builder (FR-MAP-01) | Planned (Phase 2) |
| **Team** | — | Invite members, assign roles, remove access, audit log | Planned (Phase 2) |
| **Marketplace** | — | Browse, install, manage installed templates and skill packs | Planned (Phase 2) |

---

## 8. Functional Requirements — LangoPay

### 8.1 FR-LP-01: Payment Execution

**Priority:** CRITICAL | **Phase:** 1 | **Source:** 08-yc-master-plan.md §2, 02-system-architecture.md §11

| Req ID | Requirement | Phase |
|---|---|---|
| FR-LP-01.1 | Execute C2B STK Push (Lipa Na M-Pesa) — core payment: customer pays business | V1 |
| FR-LP-01.2 | Resolve merchant paybills from natural language (e.g., "KPLC" → 888880, "DSTV" → 444999); pre-loaded with 15+ paybills | V1 |
| FR-LP-01.3 | Execute Buy Goods (till number) payments | V1 |
| FR-LP-01.4 | Maintain Contact Memory — "Pay John" resolves from payment history | V1 |
| FR-LP-01.5 | Process B2C disbursements — business pays customer (payroll, refunds) | V2 (Month 4–5) |
| FR-LP-01.6 | Execute bulk payroll batch processing (up to 12 recipients per batch) | V2 |
| FR-LP-01.7 | Support scheduled/recurring payments ("Pay rent on the 1st") | V2 (Month 6) |
| FR-LP-01.8 | Generate dynamic QR codes for in-person payments | V3 (Month 10) |
| FR-LP-01.9 | Support cross-border M-Pesa Global (Uganda, Tanzania, Rwanda) | V3 (Month 11–14) |
| FR-LP-01.10 | Support voice command payments (Whisper transcription) | V3 |

### 8.2 FR-LP-02: A2A Server

**Priority:** CRITICAL | **Phase:** 1 | **Source:** 08-yc-master-plan.md §3

| Req ID | Requirement |
|---|---|
| FR-LP-02.1 | LangoPay shall expose an A2A Server endpoint at `api.langopay.co/a2a` conforming to the A2A protocol (Linux Foundation, Google-contributed) |
| FR-LP-02.2 | Agent Card shall be publicly discoverable at `api.langopay.co/.well-known/agent.json` with skills, authentication scheme (OAuth2), and streaming capability |
| FR-LP-02.3 | A2A server shall support SSE streaming for real-time payment status updates ("STK sent" → "awaiting PIN" → "processing" → "confirmed") |
| FR-LP-02.4 | All A2A calls shall require OAuth2 token validation with JWT claims: `iss`, `aud`, `tenant_id`, `scope` |
| FR-LP-02.5 | A2A server shall support push notifications for asynchronous callback delivery |

### 8.3 FR-LP-03: MCP Server

**Priority:** HIGH | **Phase:** 1 | **Source:** 08-yc-master-plan.md §3.2

| MCP Tool | Description |
|---|---|
| `send_mpesa` | Send P2P payment to Safaricom number |
| `pay_bill` | Pay any paybill (KPLC, DSTV, water, school fees, etc.) |
| `check_balance` | Query M-Pesa wallet balance via Daraja Account Balance API |
| `check_transaction` | Query status of a previous transaction |
| `bulk_payroll` | Batch B2C disbursement (Phase 2+) |

**Endpoint:** `https://api.langopay.co/mcp`

### 8.4 FR-LP-04: NLP Engine

**Priority:** HIGH | **Phase:** 1

| Req ID | Requirement |
|---|---|
| FR-LP-04.1 | NLP shall support English and Swahili (Kiswahili) payment intent extraction |
| FR-LP-04.2 | NLP shall extract: amount (KES), recipient (phone/paybill/till), reference, and payment type from natural language |
| FR-LP-04.3 | Intent accuracy shall be ≥94% at launch, ≥96% by Month 12, ≥98% by Month 24 |
| FR-LP-04.4 | NLP shall route through the 4-tier LLM cascade via AI Gateway with semantic caching |

### 8.5 FR-LP-05: Fraud Engine

**Priority:** CRITICAL | **Phase:** 1 | **Source:** 08-yc-master-plan.md §11.4

The fraud engine shall implement 10 scoring rules:

| Rule | Trigger | Action |
|---|---|---|
| FR-01 Velocity Hourly | >5 txns in 1 hour from same user | Block + re-auth |
| FR-02 Velocity Daily | >15 txns in 24 hours from same user | Block + manual review |
| FR-03 Amount Single | >KES 70,000 (C2B max) | Block |
| FR-04 Amount Daily | >KES 300,000 cumulative in 24h | Block + enhanced verification |
| FR-05 New Recipient | First-time recipient + >KES 10,000 | Explicit confirmation + OTP |
| FR-06 Time-of-Day | 1:00 AM – 5:00 AM | Extra confirmation step |
| FR-07 Device Fingerprint | New device + high value | Re-authentication |
| FR-08 Geo-Anomaly | IP/phone region mismatch | Flag; allow low-value |
| FR-09 Repeated Failure | 3+ failed STK Push in 10 min | 30 min cooldown |
| FR-10 Round Numbers | 3+ consecutive round-number txns to different recipients | Flag for review |

**Scoring:** ≥80 block, 50–79 queue for manual review, <50 allow. Configurable per-tenant. Score computed in <50ms.

---

## 9. Functional Requirements — Shared Platform

### 9.1 FR-SP-01: Channel Ingress

**Priority:** CRITICAL | **Phase:** 1 | **Source:** 02-system-architecture.md §4, §6

| Req ID | Requirement |
|---|---|
| FR-SP-01.1 | Ingress Worker (Hono.js) shall handle webhooks for all 4 channels: WhatsApp, Telegram, USSD, Web |
| FR-SP-01.2 | Webhook signature verification shall occur before any processing (HMAC-SHA256 for WhatsApp, token comparison for Telegram, signature for AT USSD) |
| FR-SP-01.3 | All inbound requests shall receive a Correlation ID (`kynes_{timestamp}_{random}`) propagated through all downstream calls |
| FR-SP-01.4 | Payload normalization shall convert channel-specific formats to a canonical internal message format |
| FR-SP-01.5 | Channel routing: `/whatsapp/webhook` → MAP domain dispatcher, `/telegram/webhook` → MAP, `/ussd/callback` → USSD handler, `/daraja/callback` → LangoPay, `/a2a` → LangoPay A2A, `/mcp` → LangoPay MCP |

### 9.2 FR-SP-02: Tenant Isolation

**Priority:** CRITICAL | **Phase:** 1 | **Source:** 03-worker-runtime-design.md §9

| Req ID | Requirement |
|---|---|
| FR-SP-02.1 | Every database query shall enforce `WHERE tenant_id = :current_tenant` — no cross-tenant data access |
| FR-SP-02.2 | `tenantId` shall be derived from `channel_surfaces` KV lookup, NEVER from user-supplied input |
| FR-SP-02.3 | Unauthorized cross-tenant access attempts shall return 403 and emit `TENANT_AUTHZ_DENIED` audit event |
| FR-SP-02.4 | Each tenant's R2 storage shall be namespaced: `tenants/{tenantId}/...` |
| FR-SP-02.5 | Durable Object IDs shall encode tenant scope to prevent cross-tenant state access |

### 9.3 FR-SP-03: Notification Framework

**Priority:** HIGH | **Phase:** 1 | **Source:** 05-technical-design.md §26

**5 notification channels:** WhatsApp (Meta Cloud API templates), SMS (Africa's Talking), USSD Push (AT), In-App (WebSocket), Email (Cloudflare Email Workers).

**11-event catalog:** Payment Confirmed, Payment Failed, STK Push Sent, Rent Reminder (T-3 days), Rent Overdue (T+3 days), New Subscriber Onboarded, Maintenance Request Filed, Fraud Alert, Monthly Invoice, Credit Limit Warning (80%), PIN Disclosure Attempt.

| Req ID | Requirement |
|---|---|
| FR-SP-03.1 | Transactional notifications (payment confirmations, OTPs) shall not be opt-out-able |
| FR-SP-03.2 | Marketing/reminder notifications shall support opt-out via "STOP" reply |
| FR-SP-03.3 | No subscriber shall receive more than 5 outbound template messages per 24-hour window |
| FR-SP-03.4 | Notification channel fallback: WhatsApp → SMS if WhatsApp unavailable |

### 9.4 FR-SP-04: Reporting & Analytics

**Priority:** MEDIUM | **Phase:** 1 (basic) + Phase 2 (advanced) | **Source:** 05-technical-design.md §28

| Tier | Reports |
|---|---|
| **T1 Platform (Kynes Internal)** | Tenant Health Dashboard, Payment Volume Report, Fraud Summary, Infrastructure Cost Tracker, Agent Adoption Metrics, Compliance Dashboard |
| **T2 Tenant (Admin Portal)** | Dashboard Summary, Payment Report (CSV/PDF export), Collection Report, Subscriber Report, Agent Performance, Arrears/Outstanding |
| **T3 Subscriber (Self-Service via Chat)** | Payment History ("Show my payments"), Current Balance ("How much do I owe?"), Receipt Re-Send, Upcoming Payments |

---

## 10. Non-Functional Requirements

### 10.1 Performance

| Req ID | Requirement | Target |
|---|---|---|
| NFR-01 | Platform uptime | ≥99.9% |
| NFR-02 | Payment success rate | ≥95% (target), ≥92% (minimum guardrail) |
| NFR-03 | A2A call latency (p99) | <500ms short-term, <300ms medium-term |
| NFR-04 | Webhook processing latency | <50ms (Ingress Worker) |
| NFR-05 | LLM inference latency (cached) | 200–800ms |
| NFR-06 | End-to-end payment time | ~10–18 seconds |
| NFR-07 | Daraja STK callback receipt (p95) | <30 seconds |
| NFR-08 | DO cold-start (p99) | <200ms |
| NFR-09 | Fraud score computation | <50ms |

### 10.2 Scalability

| Req ID | Requirement |
|---|---|
| NFR-10 | D1 database capacity: 10GB per database, 50,000 databases per account |
| NFR-11 | Durable Objects: 10GB per DO (SQLite), unlimited objects, 1,000 req/s soft limit per object |
| NFR-12 | Daraja STK Push: ~50 TPS per shortcode; LangoPay design ceiling 30 TPS sustained (Year 3) |
| NFR-13 | AWS migration trigger: >10K concurrent payment sessions (Phase C architecture) |

### 10.3 Reliability

| Req ID | Requirement |
|---|---|
| NFR-14 | All payment state transitions shall be append-only events; idempotency keys shall prevent duplicate charges |
| NFR-15 | STK Push timeout fallback: poll Daraja STK Query API every 15s, max 5 attempts |
| NFR-16 | LLM provider outage: auto-fallback to next tier in the 4-tier cascade |
| NFR-17 | D1 write failure: fallback to DO SQLite; reconcile on next successful D1 write |
| NFR-18 | Dead Letter Queue (DLQ) for failed payment callbacks and undeliverable messages |

### 10.4 Security

| Req ID | Requirement |
|---|---|
| NFR-19 | TLS 1.3 on all inter-service, client, and API traffic |
| NFR-20 | M-Pesa PIN shall never enter Kynes systems; PIN disclosure detection shall trigger redaction, audit event, and flow invalidation before any persistence |
| NFR-21 | Credential storage: Wrangler secrets (encrypted at rest); Daraja keys never in code |
| NFR-22 | Per-tenant encryption keys for KYC data; AES-256 at rest (Cloudflare default) |
| NFR-23 | Immutable `audit_log` table — no UPDATE/DELETE operations |
| NFR-24 | Rate limiting: AI Gateway + Cloudflare WAF + per-tenant transaction limits |
| NFR-25 | RBAC scoping: per-tenant, per-agent, per-operation with least-privilege enforcement |

### 10.5 Data Retention & Privacy

| Req ID | Requirement |
|---|---|
| NFR-26 | Conversation logs: 30 days in D1 hot storage → R2 archive → hard-delete |
| NFR-27 | Compliance audit logs: 7 years retention in `compliance_audit_log` table |
| NFR-28 | Data residency: Cloudflare Nairobi PoP (primary), Johannesburg (fallback); no personal data leaves Africa without explicit consent |
| NFR-29 | Kenya DPA 2019 compliance: ODPC registration, consent management, right-to-erasure support |

### 10.6 Observability

| Req ID | Requirement |
|---|---|
| NFR-30 | All services shall emit structured logs with correlation IDs |
| NFR-31 | Real-time metrics: CF Analytics Engine for agent performance, payment monitoring, fraud scoring |
| NFR-32 | Distributed tracing approach for end-to-end transaction tracking |
| NFR-33 | Incident acknowledgement: ≤15 min for P1 incidents |

---

## 11. System Architecture Overview

### 11.1 Architecture Principles

| # | Principle |
|---|---|
| P1 | Cloudflare-first — migrate at measured thresholds only |
| P2 | Explicit trust boundaries at every service crossing |
| P3 | Payment execution isolated in LangoPay |
| P4 | PIN never in Kynes/LangoPay systems |
| P5 | Event-driven and idempotent payment lifecycle |
| P6 | Observability by default |
| P7 | Least privilege everywhere |
| P8 | Data residency — Africa only |
| P9 | Progressive migration — no premature optimisation |

### 11.2 Infrastructure Stack

| Layer | Service | Purpose |
|---|---|---|
| Edge Compute | Cloudflare Workers (Hono.js) | All agent logic, webhook handlers, A2A/MCP servers |
| Stateful Sessions | Cloudflare Durable Objects | Per-user conversation state, payment sessions, contact memory |
| Primary DB | Cloudflare D1 (SQLite) | Financial records, transactions, users, KYC, agent configs, audit logs |
| Cache | Cloudflare KV | Daraja OAuth token (3599s TTL), session cache, rate limit counters |
| Object Storage | Cloudflare R2 | KYC documents, payment receipts, audit exports, i18n files |
| Async Processing | Cloudflare Queues + DLQ | M-Pesa callback retry, failed payment dead-letter, USSD queues |
| AI Gateway | Cloudflare AI Gateway | LLM routing, caching (50–80% savings), fallback, cost analytics |
| Near-Zero AI | Cloudflare Workers AI | Llama 3.1 8B/70B — 10K neurons/day free; handles 80% of queries |
| Analytics | CF Analytics Engine | Real-time agent performance, payment monitoring |
| Frontend | Cloudflare Pages | Admin portal, No-Code Builder (React + TypeScript + shadcn/ui) |

### 11.3 Logical Architecture

```
  CHANNELS                    KYNES MAP                         LANGOPAY
  ─────────                   ─────────                         ────────
  WhatsApp ─┐                ┌─ Multi-LLM Router              ┌─ A2A Server
  Telegram ─┤  → Ingress  → │  (4-tier cascade)               │  (api.langopay.co/a2a)
  USSD     ─┤    Worker      │                                 │
  Web      ─┘    (Hono.js)   ├─ Domain Orchestrator DO   ──→  ├─ MCP Server
                              │  └─ Sub-Agent DOs              │  (api.langopay.co/mcp)
                              │                                 │
                              ├─ No-Code Builder (Pages)       ├─ NLP Engine
                              ├─ Admin Portal (Pages)          ├─ Fraud Engine (10 rules)
                              ├─ Marketplace                   ├─ KYC/AML (Smile Identity)
                              └─ Domain Registry (D1)          ├─ Daraja Adapter
                                                               └─ Payment Orchestrator
                                                                        │
                                                              Safaricom Daraja API
                                                              (M-Pesa: 37.9M users)
```

### 11.4 Transaction Flow (End-to-End)

1. Customer sends message on WhatsApp → Ingress Worker (<50ms)
2. Worker verifies webhook signature, normalizes payload, injects Correlation ID
3. Routes to `DomainOrchestratorDO` → classifies intent → dispatches to Sub-Agent
4. Sub-Agent processes domain logic (LLM Tier 1–4, 200–800ms)
5. If payment: Sub-Agent sends A2A task to LangoPay (<20ms)
6. LangoPay: NLP extract → Fraud check (<50ms) → User confirm → STK Push to Daraja (100–300ms)
7. Customer enters M-Pesa PIN on SIM toolkit (1–8 seconds)
8. M-Pesa processes + sends callback (~8 seconds)
9. LangoPay receives callback → updates state → A2A response to MAP agent
10. MAP agent confirms booking + sends WhatsApp receipt
11. **Total end-to-end: ~10–18 seconds**

### 11.5 Scale Migration Path

| Phase | Trigger | Moves to AWS af-south-1 | Stays on Cloudflare |
|---|---|---|---|
| Current | Pre-scale | — | Everything |
| Phase A | >5K daily txns | PostgreSQL (RDS), Redis (cache) | Workers, AI Gateway, KV, R2, Pages |
| Phase B | >50K daily txns | + SQS + Celery (queue), S3 + KMS (KYC) | Workers (edge routing), AI Gateway, CDN |
| Phase C | >500K daily txns | Full AWS af-south-1 | Cloudflare as CDN + WAF + DDoS only |

---

## 12. Data Requirements

### 12.1 Database Architecture

| Database | Type | Contents |
|---|---|---|
| **Platform D1** | Shared D1 (SQLite) | Tenant registry, domain registry, audit events, billing, marketplace, users |
| **Domain D1** (per domain) | Per-domain D1 | Domain-specific operational data (property units, bookings, appointments, etc.) |
| **LangoPay D1** | Dedicated D1 | Payment transactions, idempotency records, fraud scores, merchant DB |

### 12.2 Key Tables

**Payment domain (LangoPay D1):**
- `payment_transactions` — Full payment lifecycle (states: `CREATED`, `STK_DISPATCHED`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `REVERSED`, `CANCELLED`)
- `payment_intents` — Pre-execution intent records with idempotency keys
- `idempotency_records` — Key format: `{tenant_id}:{user_id}:{external_ref}:{amount}:{5min_window}`
- `merchant_db` — Pre-loaded paybill/till database (15+ merchants)
- `fraud_scores` — Per-transaction fraud evaluation history

**Platform (Platform D1):**
- `tenants` — T2 SME tenant registry
- `subscribers` — T3 end-user subscriber registry
- `domain_registry` — Extensible domain definitions
- `channel_surfaces` — Maps channel IDs to tenant IDs (lookup source for tenant isolation)
- `audit_log` — Immutable; no UPDATE/DELETE
- `compliance_audit_log` — 7-year retention for regulatory evidence
- `billing_subscriptions` — Subscription lifecycle state machine
- `billing_invoices` — Invoice records with payment references
- `marketplace_developers`, `marketplace_listings`, `marketplace_reviews`, `marketplace_installs`

**Builder (Platform D1):**
- `builder_versions` — Versioned agent config snapshots per publish

### 12.3 Retention Policies

| Data Type | Hot Storage (D1) | Archive (R2) | Hard Delete |
|---|---|---|---|
| Conversation logs | 30 days | 30–365 days | After archive |
| Payment transactions | Indefinite | N/A | Never (regulatory) |
| Audit events (operational) | 90 days | 90 days – 2 years | After archive |
| Compliance audit log | 7 years | N/A | After 7 years |
| KYC documents | Active subscriber lifetime | 7 years post-closure | After archive |
| Tenant config (active) | Active | Archived on offboard | 90 days post-offboard |

---

## 13. Integration Requirements

### 13.1 External Service Dependencies

| Service | Provider | Purpose | Protocol | Phase |
|---|---|---|---|---|
| M-Pesa | Safaricom Daraja API | STK Push, B2C, Balance, Status, Reversal | HTTPS REST + callbacks | V1 (STK Push), V2 (B2C), V3 (QR, Cross-border) |
| WhatsApp | Meta Cloud API (v25.0, direct) | Inbound/outbound messaging, template messages | HTTPS webhooks + Graph API | V1 |
| Telegram | Telegram Bot API | Inbound/outbound messaging | HTTPS webhooks | V1 |
| USSD | Africa's Talking | USSD sessions (`*XXX#`) | HTTP callbacks | V1 |
| KYC/AML | Smile Identity | Document verification, liveness, 1,100+ sanctions lists | HTTPS API | V1 |
| Card Billing | Paystack | T2 tenant subscription billing (Card + Direct Debit) | HTTPS API + webhooks | V1 |
| LLM (Tier 1–2) | Cloudflare Workers AI | Llama 3.1 8B/70B inference | Workers AI binding | V1 |
| LLM (Tier 3–4) | OpenRouter via AI Gateway | Claude Haiku, GPT-4o, Sonnet | HTTPS API | V1 |

### 13.2 Internal Integration Points (All 10 Domains × LangoPay)

| # | Domain | Agent Action | LangoPay A2A Task | Revenue Per Txn |
|---|---|---|---|---|
| 1 | Hospitality | Guest books room | Collect deposit via STK Push | KES 6.60–9.60 |
| 2 | Real Estate | Tenant pays rent | Paybill payment | KES 7.40–10.40 |
| 3 | Healthcare | Patient books appointment | Collect fee via STK Push | KES 6.60–9.60 |
| 4 | Finance/SACCO | Member repays loan | Process repayment | KES 7.40–10.40 |
| 5 | Retail | Customer orders | Collect purchase payment | KES 6.60–9.60 |
| 6 | Agriculture | Farmer buys inputs | Pay supplier | KES 6.60–9.60 |
| 7 | Education | Parent pays fees | Collect via paybill | KES 7.40–10.40 |
| 8 | HR & Staffing | Payroll processing | Bulk B2C disbursement | KES 5.40–7.40/recipient |
| 9 | Logistics | COD collection | Collect COD payment | KES 6.60–9.60 |
| 10 | Legal | Retainer deposit | Collect retainer | KES 7.40–10.40 |

---

## 14. User Roles & Permissions

### 14.1 RBAC Model

| Role | Tier | Scope | Description |
|---|---|---|---|
| `platform_admin` | T1 | Full platform | Kynes internal; manages all tenants |
| `tenant_admin` | T2 | Own tenant | SME business owner; full control of own agent, billing, team |
| `tenant_member` | T2 | Own tenant (limited) | Staff member; read access + optional `builder:write` |
| `subscriber` | T3 | Own data | End-user; interacts via channels; self-service queries only |

### 14.2 Permission Matrix

| Permission | `platform_admin` | `tenant_admin` | `tenant_member` | `subscriber` |
|---|---|---|---|---|
| View all tenants | ✅ | ❌ | ❌ | ❌ |
| Suspend tenant | ✅ (+ founder approval) | ❌ | ❌ | ❌ |
| View own tenant dashboard | ✅ | ✅ | ✅ | ❌ |
| Configure agent (builder) | ✅ | ✅ | With `builder:write` | ❌ |
| Manage subscribers | ✅ | ✅ | ✅ (read-only) | ❌ |
| View payments | ✅ | ✅ | ✅ (read-only) | Own only |
| Export data | ✅ | ✅ | ❌ | ❌ |
| Manage team | ✅ | ✅ | ❌ | ❌ |
| Manage billing | ✅ | ✅ | ❌ | ❌ |
| Change payment config | ✅ | ✅ (step-up auth) | ❌ | ❌ |
| Initiate reversal | ✅ (step-up auth) | ✅ (step-up auth) | ❌ | ❌ |

### 14.3 Authentication

| Channel / Surface | Primary Auth | Step-Up Auth |
|---|---|---|
| Admin Portal (Web) | CF Access JWT + tenant session | WebAuthn (FIDO2) for sensitive ops |
| WhatsApp | `wa_id` (phone-bound) | OTP via SMS for >KES 50K transactions |
| Telegram | `user_id` (account-bound) | OTP via SMS for >KES 50K transactions |
| USSD | MSISDN + session ID (SIM-bound) | Inherent (SIM-bound = high assurance) |
| Web Portal (subscriber) | OTP/passkey session | OTP for payments |
| A2A / MCP | OAuth2 JWT (`iss`, `aud`, `tenant_id`, `scope`) | N/A (machine-to-machine) |

---

## 15. Billing & Revenue Model

### 15.1 T2 Tenant SaaS Plans

| Plan | Monthly Fee | Included Credits | Payment Methods | Notes |
|---|---|---|---|---|
| **Free (Trial)** | $0 | 500/month | N/A | 30 days → convert or suspend |
| **Starter** | $19/month | 2,000/month | M-Pesa STK Push or Card (Paystack) | Monthly billing |
| **Growth** | $99/month | 12,000/month | M-Pesa or Card | Monthly or Annual (15% discount) |
| **Enterprise** | $345+/month | Unlimited | Invoice + bank transfer or Card | Custom terms |

### 15.2 Credit Consumption

| LLM Tier | Credits/Interaction |
|---|---|
| Tier 1 (Llama 8B) / Tier 2 (Llama 70B) | 1 credit |
| Tier 3 (Claude Haiku) | 2 credits |
| Tier 4 (GPT-4o / Sonnet) | 3 credits |
| **Overage rate** | KES 0.80/credit on next invoice |

Credits do not roll over between billing periods.

### 15.3 LangoPay Transaction Pricing

| Tier | Monthly Fee | Per-Transaction Fee | Target |
|---|---|---|---|
| Free | $0 | KES 8 (~$0.06) | Individuals, testing |
| Pro | $9/mo | KES 5 (~$0.04) | Power users, small businesses |
| Business | $29/mo | KES 3 (~$0.02) | High-volume SMEs on MAP |

### 15.4 Nine Revenue Streams

| # | Stream | Product | Year 1 | Year 2 | Year 3 |
|---|---|---|---|---|---|
| 1 | MAP SaaS Subscriptions | MAP | $62K | $310K | $1,240K |
| 2 | Agent Credits | MAP | $12K | $72K | $360K |
| 3 | Marketplace Commission (20%) | MAP | $0 | $36K | $216K |
| 4 | White-Label Licensing | MAP | $0 | $24K | $240K |
| 5 | Data & Analytics API | MAP | $0 | $12K | $120K |
| 6 | LangoPay Transaction Fees | LangoPay | $50K | $220K | $1,600K |
| 7 | LangoPay SaaS Tiers | LangoPay | $8K | $48K | $420K |
| 8 | LangoPay A2A API | LangoPay | $0 | $18K | $180K |
| 9 | Outcome-Based B2B (0.3–0.5%) | LangoPay | $0 | $12K | $192K |
| | **TOTAL** | | **$132K** | **$752K** | **$4,568K** |

### 15.5 Billing State Machine

States: `TRIAL` → `ACTIVE` → `GRACE_PERIOD` (3 days) → `SUSPENDED` (90-day data retention) → `OFFBOARDED`

Transitions also support: `ACTIVE` → `PENDING_CANCEL` → `CANCELLED` → `OFFBOARDED`; and `ACTIVE` → `PENDING_DOWNGRADE` (applies at next renewal).

See [05-technical-design.md §24.2](05-technical-design.md) for the full state machine diagram.

### 15.6 Unit Economics

| Metric | Value |
|---|---|
| Blended LLM cost/interaction | ~$0.0005 |
| Daraja API cost/transaction | ~$0 (API access free) |
| Cloudflare infra/user/month | ~$0.05 |
| LTV (MAP SME customer) | ~$1,200 |
| CAC (founder-led) | ~$35 |
| LTV:CAC | 34:1 |

---

## 16. User Stories

### 16.1 No-Code Builder User Stories

| ID | As a... | I want to... | So that... |
|---|---|---|---|
| NB-01 | T2 Admin | activate the Real Estate domain for my business | I can deploy property management agents |
| NB-02 | T2 Admin | configure my M-Pesa paybill number | rent payments go to my business account |
| NB-03 | T2 Admin | edit the welcome message in Swahili | my tenants see a localized greeting |
| NB-04 | T2 Admin | create a custom sub-agent for "Parking Fee Collection" | I can collect parking fees via WhatsApp |
| NB-05 | T2 Admin | test my agent in sandbox before publishing | I don't break my live agent |
| NB-06 | T2 Admin | roll back to yesterday's agent config | I can recover from a bad publish |

### 16.2 T2 Tenant Onboarding User Stories

| ID | As a... | I want to... | So that... |
|---|---|---|---|
| TO-01 | SME Owner | sign up for Kynes MAP in under 5 minutes | I can start configuring my agent quickly |
| TO-02 | SME Owner | connect my WhatsApp Business number | my customers can message my agent |
| TO-03 | SME Owner | enter my M-Pesa paybill number | payments from my customers go to my account |
| TO-04 | SME Owner | test my agent in sandbox before going live | I won't embarrass myself with my first customer |
| TO-05 | SME Owner | share a WhatsApp link with my first customer | my customer can start using the agent |

### 16.3 Payment User Stories

| ID | As a... | I want to... | So that... |
|---|---|---|---|
| PY-01 | T3 Subscriber | say "pay rent" on WhatsApp | my rent is collected automatically via M-Pesa |
| PY-02 | T3 Subscriber | say "Lipa stima" (Pay electricity) | KPLC paybill is resolved and payment executes |
| PY-03 | T3 Subscriber | see real-time payment status in conversation | I know the payment is processing and don't try to pay twice |
| PY-04 | T2 Admin | see all payments in the admin portal | I can track collections and reconcile automatically |
| PY-05 | External Agent | discover LangoPay via Agent Card and delegate a payment | I can add M-Pesa capability to my agent without building it |

### 16.4 Subscriber Self-Service User Stories

| ID | As a... | I want to... | So that... |
|---|---|---|---|
| SS-01 | T3 Subscriber | say "Show my payments" | I see my payment history in the chat |
| SS-02 | T3 Subscriber | say "How much do I owe?" | I see my current balance |
| SS-03 | T3 Subscriber | report a maintenance issue via WhatsApp | the landlord is notified and can dispatch repair |
| SS-04 | T3 Subscriber | switch language by saying "Kiswahili" | the agent responds in Swahili |

---

## 17. Acceptance Criteria

### 17.1 Payment Flow (C2B STK Push)

| ID | Given | When | Then |
|---|---|---|---|
| PAY-01 | User sends "Pay KES 9,000 for booking BK-123" on WhatsApp | Ingress Worker processes | Webhook verified; normalized; routed to correct tenant agent |
| PAY-02 | Domain agent identifies payment intent | Confirmation sent | User sees amount, paybill/till, reference, "Confirm?" |
| PAY-03 | User replies "Yes" / "Ndiyo" | A2A dispatched to LangoPay | Token validated; intent created; idempotency key reserved |
| PAY-04 | LangoPay receives valid A2A request | Fraud engine evaluates | Score <50: proceed; 50–79: review; ≥80: block with audit event |
| PAY-05 | Fraud and policy pass | STK Push sent | HTTP 200 from Daraja; record created with `STK_DISPATCHED` |
| PAY-06 | Customer enters PIN | Daraja callback | Verified; state → `SUCCEEDED`; receipt stored |
| PAY-07 | Callback `ResultCode ≠ 0` | Payment failed | State → `FAILED`; user notified; audit event emitted |
| PAY-08 | No callback in 30s | STK Query fallback | Poll 15s intervals, max 5 attempts; resolve to final state |
| PAY-09 | Duplicate request in 5 min | Idempotency check | Existing transaction returned; no duplicate charge |

### 17.2 PIN Disclosure Handling

| ID | Given | When | Then |
|---|---|---|---|
| PIN-01 | User sends "my pin is 1234" | PIN detection runs | Redacted to "my pin is ****"; original never persisted |
| PIN-02 | PIN detected | Security event | `PIN_DISCLOSURE_ATTEMPT` audit event; no PII in event |
| PIN-03 | Active payment flow | Flow invalidated | Intent cancelled; reason = `cancelled_pin_disclosure` |
| PIN-04 | Redacted message processed | Safety message sent | "For your safety, never share your M-Pesa PIN in chat..." |

### 17.3 Tenant Isolation

| ID | Given | When | Then |
|---|---|---|---|
| ISO-01 | Request with tenant_A JWT | Attempts tenant_B data | 403; `TENANT_AUTHZ_DENIED`; zero rows returned |
| ISO-02 | DO key construction | tenantId derived | Always from `channel_surfaces` KV; NEVER user input |
| ISO-03 | Admin lists subscribers | Query executes | `WHERE tenant_id` enforced; only own data |

### 17.4 Tenant Onboarding

| ID | Given | When | Then |
|---|---|---|---|
| ON-01 | New SME visits signup | Completes form + OTP | Account in <5 min; directed to wizard |
| ON-02 | Admin enters paybill | Validation runs | 6-digit format; A2A credentials provisioned |
| ON-03 | Admin connects WhatsApp | Meta Embedded Signup | Webhook registered; test message in <60s |
| ON-04 | "Enable Production" clicked | Pre-flight check | Paybill valid, webhook active, channel configured; sandbox off |
| ON-05 | Admin shares link | Subscriber messages | Onboarding activates; record created; greeting sent |

### 17.5 Billing

| ID | Given | When | Then |
|---|---|---|---|
| BIL-01 | Trial expires | No plan selected | SUSPENDED; agent stops; billing prompt shown |
| BIL-02 | Admin selects Starter plan | M-Pesa payment succeeds | Subscription active; credits reset; agent operational |
| BIL-03 | Monthly renewal | Charge triggered | On success: period extended; on failure: 3-day grace |
| BIL-04 | All retries fail | 3 days elapsed | SUSPENDED; agent off; admin notified email + SMS |
| BIL-05 | 100% credits used | Limit reached | Overage at KES 0.80/credit on next invoice |

---

## 18. Localization & Accessibility

### 18.1 Language Support

| Language | Code | Launch Coverage |
|---|---|---|
| **English** | `en` | Full: UI, agent prompts, notifications, error messages, documents |
| **Swahili (Kiswahili)** | `sw` | Full: agent prompts, subscriber notifications, error messages, USSD menus. Admin portal: Phase 2 |

### 18.2 Language Behaviour

- Subscriber language auto-detected on first message (NLP classification); stored in `subscribers.language_preference`.
- Subscriber can switch anytime: "English" or "Kiswahili" / "Swahili".
- WhatsApp templates created in both `en` and `sw` (Meta requires per-language creation; no auto-translation).
- USSD menus default to Swahili in Agriculture domain (rural), English elsewhere.
- Financial amounts: KES with comma separators (e.g., "KES 25,000").
- Dates: `DD MMMM YYYY` in both languages ("14 March 2026" / "14 Machi 2026").

### 18.3 Translation Workflow

1. English source: `i18n/en.json` in R2.
2. Swahili translations: `i18n/sw.json` in R2.
3. Agent prompts loaded from R2 at DO initialization with `{lang}` parameter.
4. WhatsApp templates require Meta approval per language variant.

---

## 19. Security & Compliance Requirements

### 19.1 Regulatory Compliance

| Requirement | Authority | Timeline | Status |
|---|---|---|---|
| Daraja ISV Certification | Safaricom | Month 1–3 | Application in progress |
| AML/KYC Program | CBK | Month 1–2 | Smile Identity integrated |
| Data Protection Registration | ODPC (Kenya DPA 2019) | Month 1 | Registration filed |
| Business Registration | Registrar of Companies (Kenya) | Complete | Active |
| Tax Compliance | KRA | Complete | Active |
| WhatsApp Business API | Meta | Month 1 | Application submitted |
| PSP License | CBK (at scale) | Month 12–18 | Legal counsel advising on threshold |

### 19.2 KYC Tiers

| Tier | Transaction Limit | Verification | Storage |
|---|---|---|---|
| **Tier 1** (Phone-only) | <KES 50,000/txn, <KES 150,000/30d | Phone number only | Standard D1 |
| **Tier 2** (ID Verified) | KES 50,000/txn, KES 150,000/30d | National ID + selfie via Smile Identity | Per-tenant encrypted R2 |
| **Tier 3** (Full KYC) | >KES 50,000/txn | Full doc verification + liveness + EDD | Encrypted R2, 7-year retention |

### 19.3 Go-Live Evidence Checklist

1. CBK Payment Service Provider (PSP) license or confirmation of ISV exemption
2. Safaricom ISV agreement (Daraja production credentials)
3. Smile Identity KYC integration certificate (sandbox + production)
4. ODPC Data Protection registration confirmation
5. Security penetration test report (by qualified assessor)
6. AML/KYC policy document (board-approved)
7. Incident response plan (tested with tabletop exercise)
8. Business continuity plan covering Daraja outage
9. Staff training records (KYC procedures, AML red flags)
10. First SAR (Suspicious Activity Report) template approved by compliance counsel

### 19.4 PIN Security Architecture

- M-Pesa PIN entry occurs ONLY on Safaricom SIM toolkit (STK Push prompt).
- PIN detection middleware runs BEFORE any persistence (regex pattern matching).
- On detection: body redacted, audit event emitted, active payment flow invalidated.
- Safety message sent to user.
- No M-Pesa PIN ever stored, logged, cached, or transmitted through Kynes systems.

### 19.5 Incident Severity

| Severity | Definition | Response |
|---|---|---|
| P0 | Security breach: data exfiltration, PIN exposure, unauthorized payment | Immediate — founder required |
| P1 | Payment execution or auth degraded/unavailable | ≤15 min acknowledgement |
| P2 | Partial degradation, workaround exists | ≤1 hour |
| P3 | Minor, limited impact | Same business day |

---

## 20. Risks, Assumptions & Constraints

### 20.1 Risk Matrix

| # | Risk | Prob | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Daraja API instability | Medium | High | Queue + retry (3× exponential backoff); Pesapal backup; graceful degradation |
| 2 | Safaricom ISV go-live delays | Medium | High | Start Month 1; parallel sandbox dev; Pesapal interim if delayed >Month 4 |
| 3 | WhatsApp API policy change | Low | High | Multi-channel from Day 1; no single-channel dependency |
| 4 | CBK regulatory intervention | Low | High | Proactive compliance: KYC, AML, SAR; legal counsel; CBK sandbox |
| 5 | LLM cost spike | Medium | Medium | 4-tier cascade; 55% free tier; semantic caching; provider switching via AI Gateway |
| 6 | Competitor replication | Medium | Medium | 5-layer moat; cross-domain data flywheel (2+ years to replicate) |
| 7 | Fraud / unauthorized payments | Low | Critical | 10-rule fraud engine; HITL on every payment; daily reconciliation |
| 8 | Cloudflare D1 scale limits | Medium | Medium | AWS migration path at measured ceilings |
| 9 | Team key-person risk | Medium | Medium | Technical docs; IaC; cross-training |
| 10 | Currency fluctuation (KES/USD) | Medium | Low | Fees in KES; costs in USD; natural hedge |

### 20.2 Assumptions

| # | Assumption | Risk if Wrong |
|---|---|---|
| A-01 | Safaricom ISV certification achievable within 3 months | Revenue timeline delays; mitigate with Pesapal interim |
| A-02 | 35%+ pilot-to-paid conversion for MAP | Revenue shortfall; mitigate with ICP narrowing |
| A-03 | WhatsApp template message pricing stable quarterly | COGS increase; mitigate with SMS/USSD fallback |
| A-04 | Cloudflare Workers AI maintains 10K neurons/day free tier | LLM cost increase ~$0.011/1K neurons; budgeted in COGS contingency |
| A-05 | Paystack Subscription API does not add M-Pesa recurring support | Must continue operating own M-Pesa billing via Daraja STK Push |
| A-06 | M-Pesa C2B per-transaction limit remains KES 70,000 | Potential cap on high-value transactions; rare in target market |
| A-07 | Meta WhatsApp Cloud API remains available in Kenya without region-specific restrictions | Channel availability; mitigated by Telegram/USSD/Web channels |

### 20.3 Constraints

| # | Constraint | Impact |
|---|---|---|
| C-01 | LangoPay is the sole M-Pesa execution layer; no domain agent may call Daraja directly | Architecture constraint; simplifies compliance surface |
| C-02 | PIN never enters Kynes systems | Security constraint; detection + redaction before any persistence |
| C-03 | Data residency: Africa only (NBO primary, JNB fallback) | Infrastructure constraint; Kenya DPA 2019 |
| C-04 | Single Daraja ISV certification shared across all agents | Regulatory efficiency; any ISV disruption affects all payment flows |
| C-05 | Maximum 6,000 WhatsApp templates per verified WABA | Template management constraint; shared across all tenants on one WABA or per-tenant WABAs |
| C-06 | D1 limit: 10GB per database | Scale ceiling; AWS migration triggered at threshold |
| C-07 | Funding: $750K total ($250K pre-seed + $500K YC) | ~20-month runway; milestone-gated spending |

---

## 21. Product Roadmap & Phasing

### 21.1 24-Month Timeline

```
2026 Q1         Q2           Q3           Q4         2027 Q1        Q2
──────┬──────────┬────────────┬────────────┬──────────┬─────────────┬──────
      │          │            │            │          │             │
      ▼          ▼            ▼            ▼          ▼             ▼
 M1: A2A/MCP   M3: First    M5: 50       M7: Market- M9: East     M11: Series
     sandbox    real M-Pesa  customers    place 15+   Africa       A raise
     live       payment by   w/payments   payment-    expansion
               AI agent                  enabled      3 countries
 M2: Hotel                   M6: 5        agents
     agent                   domains      M8: 100    M10: A2A
     end-to-end              payment-     customers   enterprise
                             ready        w/payments  tier live
```

### 21.2 LangoPay Development Phases

| Phase | Timing | Features |
|---|---|---|
| 1 — Core | Months 1–2 | STK Push, Paybill, Buy Goods, Contact Memory, Swahili NLP, A2A, MCP |
| 2 — Daraja Go Live | Month 3 | ISV certification, production credentials, first real M-Pesa by AI agent |
| 3 — B2C & Bulk | Months 4–5 | B2C disbursement, bulk payroll |
| 4 — Bill Manager | Month 6 | M-Pesa invoices, scheduled payments, recurring billing |
| 5 — Advanced NLP | Months 7–9 | Voice payments (Whisper), predictive payments, improved Swahili |
| 6 — Dynamic QR | Month 10 | In-person QR payments, retail POS |
| 7 — Cross-Border | Months 11–14 | M-Pesa Global (Uganda, Tanzania, Rwanda) |
| 8 — Enterprise A2A | Months 12–18 | External enterprise agents, premium SLA |

### 21.3 Kynes MAP Domain Launch Schedule

| Domain | Launch Month | Payment Integration |
|---|---|---|
| Hospitality | Month 1 (Pilot) | STK Push for booking deposits |
| Real Estate | Month 2 | Paybill for rent collection |
| Healthcare | Month 3 | STK Push for appointment fees |
| Retail | Month 4 | Buy Goods + WhatsApp storefront |
| Finance/SACCO | Month 5 | Loan repayment via paybill |
| Agriculture | Month 6 | Supplier payments |
| Education | Month 8 | School fee collection |
| HR & Staffing | Month 10 | Bulk B2C payroll |
| Logistics | Month 12 | COD collection |
| Legal | Month 14 | Retainer deposits |

---

## 22. Success Metrics & KPIs

### 22.1 North Star Metrics

| Product | North Star | Why |
|---|---|---|
| Kynes MAP | Monthly Active Agents (MAA) — agents handling >10 conversations/month | Measures adoption beyond sign-up |
| LangoPay | Monthly Payment Volume (MPV) — total KES transacted | Directly drives revenue |
| Combined | Agent-Initiated Payments (AIP) — payments triggered by MAP agents via LangoPay | Measures flywheel health |

### 22.2 KPI Targets

| Category | Metric | Month 6 | Month 12 | Month 24 |
|---|---|---|---|---|
| Users | MAP paying customers | 92 | 314 | 1,800 |
| Users | LangoPay direct users | 25,000 | 120,000 | 400,000 |
| Users | % MAP customers using LangoPay | 40% | 65% | 80% |
| Payments | Monthly txns (total) | 80,500 | 450,000 | 900,000 |
| Payments | Payment success rate | >92% | >95% | >97% |
| Payments | Avg payment latency | <12s | <10s | <9s |
| Revenue | MAP MRR | $6,200 | $26,000 | $100,000 |
| Revenue | LangoPay MRR | $4,800 | $25,000 | $115,000 |
| Revenue | Combined MRR | $11,000 | $51,000 | $215,000 |
| Performance | NLP intent accuracy | >94% | >96% | >98% |
| Performance | A2A latency (p99) | <500ms | <300ms | <200ms |
| Performance | Uptime | >99.5% | >99.9% | >99.95% |
| Growth | MAP NRR | >105% | >110% | >115% |

### 22.3 GTM Proof Gates

| By When | Gate | If Not Met |
|---|---|---|
| Month 3 | First production AI-agent M-Pesa payment | Technical risk; escalate ISV certification |
| Month 6 | 50 paying MAP customers, ≥40% payment adoption | Narrow ICP; reposition packaging |
| Month 9 | ≥35% pilot-to-paid, <5% monthly churn | Pause paid acquisition; retention sprint |
| Month 12 | 100+ paying customers, first external A2A integration | Assess Series A readiness; adjust timeline |

---

## 23. Dependencies

### 23.1 Critical Path Dependencies

| Dependency | Owner | Impact if Delayed | Mitigation |
|---|---|---|---|
| Safaricom ISV Certification | Safaricom + Kynes Legal | Cannot process real M-Pesa payments | Pesapal interim gateway (2-week sprint) |
| Meta WhatsApp Business API approval | Meta | Primary channel unavailable | Launch on Telegram + USSD + Web; add WhatsApp when approved |
| Cloudflare Workers Paid Plan | Cloudflare | Cannot exceed free tier limits | Already on paid plan |
| Smile Identity Integration | Smile Identity | KYC flows blocked | Manual KYC review fallback |
| Paystack Account Activation | Paystack | Card billing for T2 subscriptions blocked | M-Pesa-only billing (Daraja STK Push) |

### 23.2 External Service SLA Expectations

| Service | Expected Availability | Fallback |
|---|---|---|
| Daraja API | ~99.5% | Queue + retry; Pesapal backup |
| WhatsApp Cloud API | ~99.9% | Telegram + USSD + Web |
| Africa's Talking (USSD/SMS) | ~99.5% | SMS via alternative provider |
| Cloudflare Workers | ~99.99% | Multi-region (NBO + JNB) |
| OpenRouter (LLM Tier 3–4) | ~99.5% | Down-tier to Workers AI (Tier 1–2) |

---

## 24. Appendices & Cross-References

### 24.1 Source Documents

This BRD is derived from and fully traceable to the following source documents:

| Doc | File | Purpose |
|---|---|---|
| A | [00-AGENTS.md](00-AGENTS.md) | Agent instructions and workspace guide |
| B | [01-glossary.md](01-glossary.md) | Term definitions (referenced throughout) |
| C | [02-system-architecture.md](02-system-architecture.md) | Canonical full system architecture (§1–§22) |
| D | [03-worker-runtime-design.md](03-worker-runtime-design.md) | Worker runtime, multi-tenant architecture, company agents |
| E | [04-domain-subagent-architecture.md](04-domain-subagent-architecture.md) | Orchestrator + Sub-Agent design for all 10 domains |
| F | [05-technical-design.md](05-technical-design.md) | Implementation guide + gap specifications (§1–§30) |
| G | [06-sequence-diagrams.md](06-sequence-diagrams.md) | Channel flow diagrams |
| H | [07-security-reliability-runbook.md](07-security-reliability-runbook.md) | Incident response, security, compliance dossier |
| I | [08-yc-master-plan.md](08-yc-master-plan.md) | Full business plan, financials, roadmap, KPIs |
| J | [09-yc-partner-memo.md](09-yc-partner-memo.md) | YC partner memo (executive summary) |
| K | [AUDIT-REPORT.md](AUDIT-REPORT.md) | Documentation audit trail (4 sessions, 41 issues resolved) |

### 24.2 Traceability Matrix

| BRD Section | Primary Source |
|---|---|
| §2 Business Context | 08 §1, §2, §6 |
| §3 Business Objectives | 08 §7, §8, §11; 09 §7 |
| §6 Product Descriptions | 08 §1, §2, §3; 02 §2 |
| §7 MAP Functional Reqs | 05 §21–§25; 04 §3–§5 |
| §8 LangoPay Functional Reqs | 08 §2, §3; 02 §11 |
| §9 Shared Platform Reqs | 02 §4–§9; 05 §26–§29; 03 §9 |
| §10 Non-Functional Reqs | 07 §1; 02 §15–§17 |
| §11 Architecture | 02 §3–§5; 08 §4; 03 §6 |
| §12 Data Requirements | 02 §12; 05 §24.5, §22.5 |
| §13 Integrations | 08 §3, §4.5; 02 §2.3–§2.5 |
| §15 Billing & Revenue | 08 §5; 05 §24 |
| §16 User Stories | 05 §21.5, §23.3 |
| §17 Acceptance Criteria | 05 §30 |
| §18 Localization | 05 §27 |
| §19 Security & Compliance | 07 §2–§5; 02 §8–§10, §16, §18 |
| §20 Risks | 08 §10; 02 §21 |
| §21 Roadmap | 08 §7, §8 |
| §22 KPIs | 08 §11 |

### 24.3 Document Control

| Version | Date | Author | Changes |
|---|---|---|---|
| 1.0 | March 2026 | Kynes.ai | Initial BRD — consolidation of all source documentation post-Session 4 audit |

### 24.4 Approval

| Role | Name | Date | Signature |
|---|---|---|---|
| CEO / Founder | | | |
| CTO | | | |
| Head of Product | | | |
| Head of Payments | | | |
| Compliance Lead | | | |

---

*End of Document*
