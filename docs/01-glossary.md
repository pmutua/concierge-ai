# Glossary — Concierge AI

Definitions for terms used across Concierge AI documentation.

---

## A

**A2A (Agent-to-Agent Protocol)**
Open inter-agent communication protocol (Linux Foundation — Google-contributed). In Concierge AI, "External A2A" refers specifically to MAP domain agents delegating payment operations to LangoPay using the A2A protocol with full OAuth2 authentication. "Internal A2A" refers to intra-platform calls between Concierge AI company agents (CEO Agent → department agents) with no separate OAuth2 round-trip, using a shared internal secret instead.

**AML (Anti-Money Laundering)**
Regulatory controls designed to detect and prevent proceeds of crime flowing through the financial system. Concierge AI's Fraud Engine includes AML-inspired heuristics (velocity checks, network graph anomaly detection). CBK compliance requires AML controls for mobile money services.

**AT (Africa's Talking)**
The USSD gateway provider Concierge AI uses for USSD session handling (`*XXX#` short codes). Concierge AI verifies Africa's Talking webhook signatures on all USSD callbacks.

---

## B

**B2B2C**
Business-to-Business-to-Consumer. Concierge AI's commercial model: Concierge AI (B1) sells to SME tenants (B2) who serve end-user subscribers (C). The three tiers map to T1, T2, T3 (see below).

---

## C

**CA (Communications Authority of Kenya)**
Regulator for telecommunications and digital services in Kenya. OTT digital financial services operating on telco networks may require CA notification or registration.

**CBK (Central Bank of Kenya)**
Kenya's central bank and primary financial services regulator. Mobile money services connecting to Daraja/M-Pesa require CBK compliance. Concierge AI's Compliance Agent monitors for CBK reporting obligations.

**Correlation ID**
A unique identifier injected at the Ingress Worker on every inbound request. Format: `concierge_{timestamp}_{random}`. Propagated through all downstream calls to enable end-to-end tracing of any message or transaction across all components.

---

## D

**D1**
Cloudflare's managed SQLite-based relational database. Concierge AI uses two types: a single shared **Platform D1** for tenant registry, domain registry, and audit events; plus one **Domain D1** per business domain (Hospitality D1, Real Estate D1, etc.) for domain-specific operational data.

**Daraja**
Safaricom's API gateway for M-Pesa services. Concierge AI connects to Daraja ONLY through the LangoPay Daraja Adapter. No other component has Daraja credentials.

**DEV_MODE**
An environment variable toggle (`DEV_MODE=true`) that disables CF Access authentication in local development. This must NEVER be set in production environments.

**DLQ (Dead Letter Queue)**
A Cloudflare Queue where messages are moved after exhausting retry attempts. Used in Concierge AI for failed payment callbacks and undeliverable channel messages. Ops Agent monitors DLQ depth.

**DO (Durable Object)**
Cloudflare's stateful compute primitive with guaranteed single-thread execution globally and persistent storage. The core compute unit in Concierge AI. Key DO types: `DomainOrchestratorDO`, `WorkflowSubAgentDO`, `CEOAgentDO`, `DepartmentAgentDO`.

**Domain Registry**
The D1 table (`domain_registry`) that defines all business domains the platform supports, their associated D1 bindings, skill packs, and sub-agent definitions. Adding a new domain requires only inserting rows into this registry — no core Worker code changes.

**DPA (Data Protection Act)**
Kenya's Data Protection Act 2019. Governs collection, storage, and processing of personal data including subscriber phone numbers (MSISDN), transaction histories, and KYC documents. Concierge AI's Compliance Agent monitors for DPA obligations.

---

## E

**External A2A**
A2A calls from a MAP domain agent to LangoPay that cross a full trust boundary: includes OAuth2 token request, JWT signing with `iss`, `aud`, `tenant_id`, `scope` claims, and full JWT validation at LangoPay. Latency: includes a token round-trip (cached in KV after first call, 300s TTL).

---

## H

**HITL (Human-in-the-Loop)**
A mandatory human approval gate in the Concierge AI Platform Engineering Agent pipeline and company agent framework. Five HITL gates exist in the self-building platform loop: Design Approval, Code Review, QA Sign-off, Compliance Check, and Production Deploy. Certain company agent actions (tenant suspension, financial commitments >KES 50,000, regulatory filings) also require human approval via CEO Agent escalation.

---

## I

**Idempotency Key**
A deterministic key used to ensure that repeating a payment request does not result in a duplicate payment. Format: `{tenant_id}:{user_id}:{external_ref}:{amount}:{5min_window}`. Stored in LangoPay's `idempotency_records` table.

**Internal A2A**
Intra-platform A2A calls that do not cross the Concierge AI → LangoPay trust boundary. Two distinct uses:
1. **Orchestrator → Sub-Agent dispatch** — `DomainOrchestratorDO` delegating work to a `WorkflowSubAgentDO` via a DO stub method call (`stub.initialize()`). No A2A protocol wire overhead; direct Durable Object binding within the same Worker.
2. **Company-plane agent calls** — CEO Agent → department agents (Finance, Ops, Compliance, etc.) on the Concierge-internal channel plane. Authenticated via a short-lived internal JWT signed with `CONCIERGE_INTERNAL_SECRET`, no separate OAuth2 round-trip required. Latency: <5ms same-edge vs External A2A's full OAuth2 flow.

**ISV (Independent Software Vendor)**
Safaricom's certification tier that grants a single M-Pesa integration credential for serving multiple businesses on a shared platform. Concierge AI holds a single Safaricom ISV certification through LangoPay, enabling it to serve all T2 tenant businesses without each needing a separate Daraja account.

---

## J

**JNB (Johannesburg)**
Cloudflare's Johannesburg region. Used as the geographic fallback deployment region for Concierge AI if the primary NBO (Nairobi) region experiences degradation.

---

## K

**KV**
Cloudflare Workers KV — a globally distributed key-value store. Used in Concierge AI for: subscriber session tokens, domain registry cache, OAuth tokens (Daraja + A2A), per-tenant configuration, and rate limiting state.

**KYC (Know Your Customer)**
Identity verification required for financial services. Concierge AI supports two levels: KYC Lite (phone + national ID number check via Smile Identity) and KYC Full (with liveness check, document verification). Both are implemented as skill packs.

---

## L

**LangoPay**
Concierge AI's payment intelligence agent and the sole M-Pesa execution layer for the Concierge AI platform. Also operates as a standalone publicly-discoverable A2A service. All payment delegation from MAP domain agents goes through LangoPay via A2A or MCP.

---

## M

**MAP (Multi-Agent Platform)**
Concierge AI — the multi-tenant multi-domain AI agent platform. Operates across 10+ business domains, each with a `DomainOrchestratorDO` and N `WorkflowSubAgentDOs`.

**MCP (Model Context Protocol)**
Anthropic's open protocol for AI models to use tools. LangoPay exposes an MCP server at `api.langopay.co/mcp` with tools: `send_mpesa`, `pay_bill`, `buy_airtime`, `check_balance`, `check_transaction`, `bulk_payroll`, `request_payment`.

**MSISDN (Mobile Station International Subscriber Directory Number)**
The full international format of a mobile phone number (e.g., `+254712345678`). Used as the primary user identity surface for WhatsApp (sender MSISDN), M-Pesa (payer MSISDN), USSD (session MSISDN), and subscriber identity in the platform D1.

---

## N

**NBO (Nairobi)**
Cloudflare's Nairobi region. The primary deployment region for all Concierge AI Durable Objects.

---

## O

**Orchestrator DO (`DomainOrchestratorDO`)**
The entry-point Durable Object for a domain suite. One instance per (tenant × domain × user session). Responsible for: resolving subscriber identity, classifying user intent, routing to the correct `WorkflowSubAgentDO`, and delegating payment operations to LangoPay.

---

## P

**Paystack**
A payment gateway (YC W16, acquired by Stripe) with a Nairobi office. Used by Concierge AI for card-based T3 subscription billing and B2C payouts. Kenya pricing: M-Pesa collections 1.5%, local cards 2.9%, international cards 3.8%. Subscription API supports Card + Direct Debit only — M-Pesa recurring stays on Daraja STK Push.

**Pesapal**
Contingency payment gateway for Daraja outages or ISV certification delays. Supports M-Pesa, cards, and mobile money across East Africa. Not in the base-case cost model; activates only on Daraja SLA breach or ISV delay beyond Month 4.

**PIN (Personal Identification Number)**
In this context, the 4-digit M-Pesa PIN that a subscriber uses to authorize M-Pesa transactions. The PIN is entered ONLY on the Safaricom STK (SIM Toolkit) prompt triggered on the subscriber's phone. It NEVER enters the Concierge AI or LangoPay systems. Any attempt to collect or store a PIN via chat is a P0 security event.

**Platform D1**
The single shared Cloudflare D1 database that stores platform-wide data: tenant registry, domain registry, sub-agent registry, channel surfaces, audit events, and billing records. All tables have `tenant_id` for multi-tenant isolation.

---

## R

**R2**
Cloudflare's S3-compatible object storage. Used in Concierge AI for: tenant documents and KYC files (`tenants/{tenantId}/`), skill packs (`skills/{pack-name}/`), marketplace listings, workflow state checkpoints, and backups. R2 paths are always prefixed with `tenants/{tenantId}/` for tenant data.

**RBAC (Role-Based Access Control)**
Access control model used in the Concierge AI admin portal. Roles: `platform_admin`, `tenant_admin`, `tenant_member`. Each has scoped permissions to platform operations and domain management.

---

## S

**Skill Pack**
A runtime extension for a sub-agent, stored in R2 at `skills/{pack-name}/`. Contains: tool definitions (MCP tool specs), prompt fragments (injected into system prompts at runtime), and workflow step templates. Sub-agents declare required skill packs in the Sub-Agent Registry. Updating a skill pack is a pure R2 operation — no Worker redeployment required.

**STK Push (SIM Toolkit Push)**
A Safaricom-initiated USSD message that appears on the subscriber's phone as an M-Pesa payment prompt, displaying the payment amount and merchant name. The subscriber enters their PIN on this prompt to authorize the transaction. This interaction happens entirely on the Safaricom network — Concierge AI and LangoPay receive only the final result callback.

**Sub-Agent Registry**
The D1 table (`sub_agent_registry`) that defines all sub-agents available per domain: their identifier, workflow class name, tool set, skill pack requirements, and custom configuration schema.

---

## T

**T1 / T2 / T3 (Actor Tiers)**
The three actor tiers in the Concierge AI B2B2C model:
- **T1** — Concierge AI (the platform operator)
- **T2** — SME tenants (businesses that purchase Concierge AI domain suites)
- **T3** — End-user subscribers (the SME's customers who interact via WhatsApp, USSD, Web, or Telegram)

**Tenant**
A T2 SME business that has purchased and configured one or more Concierge AI domain suites. Each tenant gets isolated channel surfaces, isolated data storage, isolated secrets, and their own configured sub-agents.

---

## W

**WAI (Workers AI)**
Cloudflare's built-in AI inference service. Used by Concierge AI for near-zero-cost Llama model inference on simple intents (10,000 neurons/day free; $0.011/1K neurons beyond). WAI models serve Tier 1 (55%) and Tier 2 (25%) of the multi-LLM classification tier.

**WorkflowSubAgentDO**
A Durable Object that owns exactly one workflow type within a domain suite. DO key format: `{tenantId}:{subAgentId}:{workflowId}`. Persists state across all channel switches, hibernates when idle, wakes on new messages or DO alarms. Each sub-agent can execute tools (via LangoPay MCP/A2A, document generation, SMS/comms, data access).
