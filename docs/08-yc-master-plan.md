# KYNES.AI — Full Integrated Business Plan & Investment Prospectus

> **Autonomous AI Agents that Communicate, Coordinate & Transact**
> *Multi-Agent Platform + LangoPay Payment Intelligence Agent — East Africa*

| Field | Value |
|---|---|
| Document | Full Integrated Business Plan & Investment Prospectus |
| Version | v3.0 — Post-Audit, Integrated Edition |
| Date | March 2026 |
| Classification | STRICTLY CONFIDENTIAL — Founding Team & Investors Only |
| Company | Kynes.ai |
| Products | Kynes Multi-Agent Platform (MAP) + LangoPay Payment Agent |
| Infrastructure | Cloudflare-Native (AWS migration path at scale) |

| Key Numbers | |
|---|---|
| Combined Year 3 Revenue Target | $4.57M |
| M-Pesa Users (Kenya) | 37.9M addressable via LangoPay |
| Agent Domains on Kynes MAP | 10+ |
| Inter-Agent Protocol | A2A (Linux Foundation) — Live in Platform |
| Pre-Seed + YC Funding | $750K ($250K + $500K) |

---

## Table of Contents

1. [Platform Vision & Positioning](#section-01--platform-vision--positioning)
2. [LangoPay — Payment Intelligence Agent](#section-02--langopay--payment-intelligence-agent)
3. [A2A Integration — How Agents Talk to Each Other](#section-03--a2a-integration)
4. [Integrated Technology Architecture](#section-04--integrated-technology-architecture)
5. [Integrated Revenue Model](#section-05--integrated-revenue-model)
6. [Market Sizing & Competitive Analysis](#section-06--market-sizing--competitive-analysis)
7. [Go-To-Market Strategy](#section-07--go-to-market-strategy)
8. [Product & Development Roadmap](#section-08--product--development-roadmap)
9. [Funding & Use of Funds](#section-09--funding--use-of-funds)
10. [Risk Management](#section-10--risk-management)
11. [KPI Framework](#section-11--kpi-framework)
12. [Appendix — Technical Reference](#appendix--technical-reference)

---

## Section 01 — Platform Vision & Positioning

### 1.1 One-Liner

**Kynes.ai builds autonomous AI agents that communicate, coordinate, and transact on behalf of East African businesses — starting with Kenya's $314B M-Pesa economy.**

### 1.2 What Kynes.ai Is

Kynes.ai is a **Multi-Agent Platform (MAP)** — a unified system where domain-specific AI agents collaborate via the A2A protocol (Linux Foundation), share context via MCP, and execute real transactions across WhatsApp, Telegram, USSD, and Web.

Unlike point-solution chatbots, Kynes MAP agents are autonomous, interconnected, and transaction-capable. A hotel agent can discover and delegate a payment to LangoPay. A healthcare agent can verify a patient's identity and collect appointment fees — all in a single WhatsApp conversation, without the SME writing a line of code.

### 1.3 Two Products, One Platform

| | **Kynes MAP** | **LangoPay** |
|---|---|---|
| **What** | Multi-Agent Platform — deploys domain-specific AI agents for East African SMEs | Payment Intelligence Agent — natural language M-Pesa execution via Safaricom Daraja |
| **Core Function** | Agent orchestration, no-code deployment, marketplace, cross-agent coordination | Payment execution: STK Push, paybill, buy goods, B2C, airtime — all via conversation |
| **Channels** | WhatsApp, Telegram, USSD, Web | WhatsApp, Telegram, USSD, LangoPay App |
| **Revenue** | SaaS subscriptions ($19–$345+/mo), agent credits, marketplace commission, white-label | Per-transaction fee (KES 3–8/tier), SaaS tiers (Free/Pro/Business), A2A API pricing |
| **Role in Ecosystem** | The platform — hosts all agents, provides orchestration | The payment layer — any agent on MAP calls LangoPay for money movement |

### 1.4 Why Two Products — Not One

It is reasonable to ask: *why not build payments into each agent directly?*

**Three reasons:**

1. **Regulatory isolation.** Payment processing requires ISV certification with Safaricom, KYC/AML compliance, and CBK oversight. Isolating this in a dedicated agent simplifies auditing and limits regulatory blast radius.

2. **Single Daraja certification.** LangoPay holds one ISV certification. All 10+ MAP agents inherit it via A2A delegation. Without this, each agent would need independent M-Pesa certification — 3–6 months each.

3. **A2A interoperability.** LangoPay is not just a MAP-internal module. Its Agent Card at `api.langopay.co/.well-known/agent.json` is discoverable by any A2A-compatible external agent — Salesforce, PayPal, enterprise bots. This creates a global distribution channel for East African payments that a tightly-coupled module could never achieve.

### 1.5 The Flywheel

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

This is a **compounding flywheel** that accelerates over time and becomes exponentially harder for competitors to replicate.

### 1.6 YC Signals

| Signal | Evidence |
|---|---|
| **Technical moat** | Cloudflare-native agent architecture + A2A multi-agent coordination + M-Pesa Daraja integration — each individually complex, together unique globally |
| **Dual-sided monetization** | MAP generates SaaS + credit revenue; LangoPay generates per-transaction fees; every payment action generates revenue on both sides |
| **TAM expansion** | Start with Kenya ($314B M-Pesa + $4.2B AI TAM) → East Africa (Uganda, Tanzania, Rwanda) → Sub-Saharan Africa — classic YC wedge |
| **AI-native architecture** | Not a chatbot wrapper — true multi-agent orchestration with cross-agent communication, shared context, and autonomous transaction execution |
| **Infrastructure leverage** | Cloudflare's global edge network gives sub-20ms agent-to-agent calls at Nairobi PoP. AWS Lambda from us-east-1 would add 180ms+ — disqualifying for real-time M-Pesa flows |

### 1.7 Before & After

```
┌──────────────────── BEFORE KYNES.AI ────────────────────┐
│                                                          │
│  SME Owner (Hotel):                                      │
│  1. Customer messages on WhatsApp                        │
│  2. Owner manually checks availability                   │
│  3. Quotes price, sends M-Pesa paybill number            │
│  4. Customer switches to M-Pesa app                      │
│  5. Types paybill number, amount, account ref             │
│  6. Enters PIN                                           │
│  7. Sends receipt screenshot back on WhatsApp             │
│  8. Owner manually matches receipt to booking             │
│  9. Confirms booking on WhatsApp                         │
│                                                          │
│  Time: 15-45 minutes       Conversion: ~45%              │
│  Payment errors: HIGH      Reconciliation: MANUAL        │
└──────────────────────────────────────────────────────────┘

┌──────────────────── AFTER KYNES.AI ─────────────────────┐
│                                                          │
│  SME Owner (Hotel):                                      │
│  1. Customer messages on WhatsApp                        │
│  2. Kynes Hotel Agent checks availability automatically   │
│  3. Quotes price, asks "Shall I send M-Pesa prompt?"     │
│  4. Customer says "Ndiyo" (Yes)                          │
│  5. Hotel Agent → LangoPay Agent (A2A)                   │
│  6. STK Push sent to customer's phone                    │
│  7. Customer enters PIN                                  │
│  8. Auto-reconciled, booking confirmed                   │
│  9. WhatsApp confirmation with receipt                   │
│                                                          │
│  Time: ~23 seconds         Conversion: ~78%              │
│  Payment errors: ZERO      Reconciliation: AUTOMATIC     │
└──────────────────────────────────────────────────────────┘
```

---

## Section 02 — LangoPay — Payment Intelligence Agent

### 2.1 What LangoPay Does

LangoPay is Kynes.ai's **first-party payment intelligence agent** — a conversational AI that executes M-Pesa transactions via natural language. Users interact in English or Swahili across WhatsApp, Telegram, USSD, and Web. No menus, no codes, no forms.

**One sentence:** *"Lipa stima" (Pay electricity) → LangoPay resolves KPLC paybill 888880, confirms amount, triggers STK Push, customer enters PIN, done in 8.4 seconds.*

### 2.2 The M-Pesa Opportunity

| Metric | Value | Source |
|---|---|---|
| M-Pesa Annual Transaction Value (Kenya) | **$314B** (KES 40.69T) | [Safaricom H1 FY25 Results](https://www.safaricom.co.ke/investor-relations/) |
| M-Pesa Active Users (Kenya 30-day) | **37.9M** | [Safaricom H1 FY25 Results](https://www.safaricom.co.ke/investor-relations/) |
| M-Pesa Active Users (East Africa) | **66.2M** | Vodacom Group |
| Daily Transactions | **164M+** | Safaricom |
| Agent Outlets (Kenya) | **612,000+** | CBK |
| Smartphone Penetration (Kenya) | **>60%** | GSMA |

> **Data freshness note:** Market data sourced from Safaricom H1 FY25 results (October 2024). Safaricom publishes full-year FY25 results in May 2025 — update these figures when released. Direction of travel is growth: H1 FY24 → H1 FY25 showed M-Pesa revenue +17.1% YoY.

M-Pesa is not just a payment method — it IS Kenya's financial system. There is no "switching cost" for users. The question is only: *who provides the best interface to M-Pesa?*

### 2.3 Feature Matrix

| Feature | V1 (Launch) | V2 (Month 6) | V3 (Month 12) |
|---|---|---|---|
| **STK Push (C2B)** — Customer pays business | ✅ | ✅ | ✅ |
| **Paybill Resolution** — NLP maps "KPLC", "DSTV" to paybill numbers | ✅ | ✅ | ✅ |
| **Buy Goods (Till)** — Pay merchant by till number | ✅ | ✅ | ✅ |
| **Contact Memory** — "Pay John" resolves from history | ✅ | ✅ | ✅ |
| **Swahili + English NLP** | ✅ | ✅ | ✅ |
| **Human-in-the-Loop** — Confirms before every payment | ✅ | ✅ | ✅ |
| **A2A Server** — Other agents delegate payments | ✅ | ✅ | ✅ |
| **MCP Server** — Tool-level payment access for LLMs | ✅ | ✅ | ✅ |
| **Scheduled Payments** — "Pay rent on the 1st" | ❌ | ✅ | ✅ |
| **B2C Disbursement** — Bulk payroll, refunds | ❌ | ✅ | ✅ |
| **Bill Manager** — Send M-Pesa invoices | ❌ | ✅ | ✅ |
| **Dynamic QR Codes** — In-person agent payments | ❌ | ❌ | ✅ |
| **Cross-Border** — M-Pesa Global (UG, TZ, RW) | ❌ | ❌ | ✅ |
| **Voice Payments** — Whisper transcription → execute | ❌ | ❌ | ✅ |
| **Predictive Payments** — "Rent due in 3 days — pay now?" | ❌ | ❌ | ✅ |

### 2.4 Merchant Database (15+ Paybills — Pre-Loaded)

LangoPay ships with a curated merchant database so users never need to know paybill numbers:

| Alias (User Says) | Business Name | Paybill | Category |
|---|---|---|---|
| "KPLC" / "Stima" / "Electricity" | Kenya Power | 888880 | Utility |
| "DSTV" | Multichoice Kenya | 444999 | TV |
| "Nairobi Water" | Nairobi Water & Sewerage | 444400 | Utility |
| "Zuku" / "Zuku WiFi" | Zuku Internet | 320320 | Internet |
| "NHIF" / "SHA" | National Health Insurance | 200222 | Insurance |
| "KRA" | Kenya Revenue Authority | 572572 | Tax |
| "Safaricom Postpay" | Safaricom Postpaid | 100200 | Telecom |
| "StarTimes" | StarTimes | 585858 | TV |
| "NSSF" | National Social Security Fund | 333222 | Pension |
| "Kenya Red Cross" | Kenya Red Cross | 987654 | Charity |
| "M-Shwari" | CBA Loop (Savings) | 329329 | Savings |
| "KCB M-Pesa" | KCB Bank | 522522 | Banking |
| "Fuliza" | Safaricom (Overdraft) | 100200 | Credit |
| "Showmax" | MultiChoice (Streaming) | 444987 | Entertainment |
| "Faiba" | JTL (Fiber Internet) | 525600 | Internet |

This DB is extensible. SMEs on Kynes MAP can register their own paybill aliases for their agent's customers.

### 2.5 Security Architecture

| Layer | Implementation | Detail |
|---|---|---|
| **Transport** | TLS 1.3 everywhere | All inter-agent, client, and API traffic encrypted |
| **PIN Isolation** | M-Pesa PIN never touches our systems | Daraja STK Push — PIN entry is on customer's SIM toolkit |
| **Credential Storage** | Wrangler secrets (encrypted at rest) | Daraja consumer key/secret, OAuth tokens — never in code |
| **OAuth Token Cache** | Cloudflare KV — 3599s (~60 min) TTL | Matches Daraja token expiry exactly; prevents regeneration per request |
| **Data at Rest** | AES-256 (Cloudflare default) + per-tenant keys for KYC | Financial records, conversation logs, KYC documents |
| **KYC/AML** | Smile Identity (Africa specialist) | 1,100+ sanctions lists; CBK SAR generation; doc storage in R2 |
| **Fraud Engine** | 10-rule scoring engine | Velocity, device, amount, recipient, time-of-day, geo, and more (see Section 11) |
| **RBAC** | Per-tenant, per-agent permission scoping | Business owners, managers, staff — separate access levels |
| **Audit Trail** | Immutable `audit_log` table (no UPDATE/DELETE) | Full regulatory traceability; all admin actions logged |
| **Rate Limiting** | AI Gateway + Cloudflare WAF + per-tenant transaction limits | Prevents abuse; protects Daraja API quotas |
| **Data Residency** | Cloudflare Nairobi PoP primary; Johannesburg fallback | No data leaves Africa without explicit consent — Kenya DPA 2019 compliant |

### 2.6 Traction (Current — Pre-Launch)

| Metric | Value |
|---|---|
| NLP Intent Accuracy | **94%** in beta testing |
| Average Payment Time | **8.4 seconds** (STK Push to confirmation) |
| User Satisfaction | **4.7 / 5** |
| Waitlist | **340+** (zero paid marketing) |
| SME LOIs | 2 (combined KES 4M/month volume) |
| Daraja Sandbox | End-to-end STK Push confirmed; zero agent logic errors |
| Channels Live | WhatsApp, Telegram (sandbox Daraja), Web |

---

## Section 03 — A2A Integration

### 3.1 How Agents Communicate

Kynes MAP agents communicate using the **Agent2Agent (A2A) protocol** — an open standard (Linux Foundation, Google-contributed) for inter-agent task delegation, streaming, and capability discovery. LangoPay acts as an A2A server; every other agent on the platform (and external enterprise agents) can discover and delegate payment tasks to it.

```
┌─────────── KYNES MAP AGENT (A2A Client) ───────────────────────────┐
│                                                                     │
│  [Hotel Agent] ──── discovers ────▶ LangoPay Agent Card             │
│                                     api.langopay.co/.well-known/    │
│                                     agent.json                      │
│                                                                     │
│  [Hotel Agent] ──── delegates ───▶ POST api.langopay.co/a2a         │
│                     payment task   { "method": "message/send",      │
│                                      "params": {                    │
│                                        "message": {                 │
│                                          "parts": [{                │
│                                            "text": "Collect KES     │
│                                             9,000 from 0712345678   │
│                                             via paybill XXXXX,      │
│                                             ref: BK-2026-0342"      │
│                                          }]                         │
│                                        }                            │
│                                      }                              │
│                                    }                                │
│                                                                     │
│  [Hotel Agent] ◀── streams ────── LangoPay returns SSE updates:     │
│                    status          "STK sent" → "awaiting PIN"       │
│                    updates         → "processing" → "✅ confirmed"   │
│                                                                     │
│  [Hotel Agent] ──── confirms ──▶ Updates booking, sends WhatsApp    │
│                     booking       confirmation to customer           │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 MCP Integration — Tool-Level Payment Access

While A2A handles agent-to-agent delegation, **MCP (Model Context Protocol)** provides direct tool-level access. Any LLM powering a Kynes MAP agent can call LangoPay's M-Pesa tools natively:

| MCP Tool | Description | Use Case on Kynes MAP |
|---|---|---|
| `send_mpesa` | Send P2P payment to Safaricom number | Refunds, payouts, supplier payments |
| `pay_bill` | Pay any paybill (KPLC, DSTV, water, etc.) | Utility payments on behalf of customer |
| `check_balance` | Query M-Pesa wallet balance | Cash flow monitoring for SME agents |
| `check_transaction` | Query status of a previous transaction | Reconciliation, dispute resolution |
| `bulk_payroll` | Batch B2C disbursement | HR agent payroll, bulk refunds |

**MCP endpoint:** `https://api.langopay.co/mcp`

### 3.3 Cross-Agent Business Cases — All 10 Domains

| # | MAP Domain | Agent Action | LangoPay Action | A2A Task | Revenue Per Txn |
|---|---|---|---|---|---|
| 1 | **Hospitality** | Guest books room for weekend | Collect KES 9,000 via STK Push | `pay_bill` + hotel paybill + booking ref | KES 6.60–9.60 |
| 2 | **Real Estate** | Tenant pays monthly rent | Initiate KES 25,000 paybill payment | `pay_bill` + landlord paybill + unit ref | KES 7.40–10.40 |
| 3 | **Healthcare** | Patient books appointment | Collect KES 1,500 appointment deposit | `pay_bill` + clinic paybill | KES 6.60–9.60 |
| 4 | **Finance/SACCO** | Member repays loan installment | Process KES 5,000 repayment | `pay_bill` + SACCO paybill + loan account | KES 7.40–10.40 |
| 5 | **Retail** | Customer orders via WhatsApp | Collect KES 3,500 purchase payment | `pay_bill` or `send_mpesa` to till | KES 6.60–9.60 |
| 6 | **Agriculture** | Farmer buys inputs | Process KES 2,800 to agri-supplier | `pay_bill` + supplier paybill | KES 6.60–9.60 |
| 7 | **Education** | Parent pays school fees | Collect KES 15,000 via paybill | `pay_bill` + school paybill + student ref | KES 7.40–10.40 |
| 8 | **HR & Staffing** | Payroll for 12 staff | Bulk B2C: 12 × KES 25,000 | `bulk_payroll` (Phase 2+) | KES 5.40–7.40/recipient |
| 9 | **Logistics** | Delivery completed — collect COD | Collect KES 1,200 cash-on-delivery | `send_mpesa` to driver | KES 6.60–9.60 |
| 10 | **Legal** | Client retainer collected | Collect KES 50,000 retainer deposit | `pay_bill` + law firm paybill | KES 7.40–10.40 |

### 3.4 External Enterprise A2A — Beyond Kynes MAP

LangoPay's Agent Card is publicly discoverable. Any A2A-compatible external agent can use it:

| External Use Case | External Agent | LangoPay Action | Business Value |
|---|---|---|---|
| **Global e-commerce** | Shopify/Amazon AI agent | Collect M-Pesa payment from Kenyan buyer | Opens East African payments to global commerce |
| **Enterprise ERP** | SAP/Oracle procurement agent | Disburse supplier payments via M-Pesa | Enterprise-grade African payment rail |
| **Gig economy** | Uber/Bolt driver agent | Instant driver payout via B2C | Real-time settlement |
| **NGO disbursement** | UNICEF/Red Cross aid agent | Bulk M-Pesa to beneficiaries | Efficient humanitarian transfers |
| **Cross-border remittance** | Wise/Remitly agent | Last-mile M-Pesa delivery in Kenya | M-Pesa Global interop |

This creates a distribution channel that scales independently of Kynes MAP's SME customer growth.

### 3.5 Agent Card — LangoPay Discovery Endpoint

```jsonc
// GET https://api.langopay.co/.well-known/agent.json
{
  "name": "LangoPay Payment Agent",
  "description": "Executes M-Pesa payments in Kenya via natural language. STK Push, paybill, buy goods, B2C, airtime. Swahili + English.",
  "url": "https://api.langopay.co/a2a",
  "version": "1.0",
  "skills": [
    {
      "id": "send_money",
      "name": "Send M-Pesa Payment",
      "description": "Sends KES to any Kenyan Safaricom M-Pesa number (P2P)"
    },
    {
      "id": "pay_bill",
      "name": "Pay Utility / Business Bill",
      "description": "Pays via M-Pesa paybill (KPLC, DSTV, water, school fees, loans, etc.)"
    },
    {
      "id": "check_balance",
      "name": "Check M-Pesa Balance",
      "description": "Returns current M-Pesa wallet balance via Daraja Account Balance API"
    },
    {
      "id": "check_transaction",
      "name": "Check Transaction Status",
      "description": "Query status and receipt of a previous M-Pesa transaction"
    },
    {
      "id": "bulk_payroll",
      "name": "Bulk B2C Payroll",
      "description": "Batch salary/refund disbursement to multiple M-Pesa recipients"
    }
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

---

## Section 04 — Integrated Technology Architecture

### 4.1 Architecture Overview

```
┌────────────────────────────────────────────────────────────────────────────────┐
│             KYNES.AI — UNIFIED ARCHITECTURE (Cloudflare-Native)                │
│                    AWS Migration Path at Scale (See 4.3)                        │
├────────────────────────────────────────────────────────────────────────────────┤
│                                                                                │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                    CHANNEL LAYER (User Entry Points)                    │   │
│  │                                                                         │   │
│  │  ┌─────────┐  ┌──────────┐  ┌──────┐  ┌─────┐  ┌────────────────────┐ │   │
│  │  │WhatsApp │  │ Telegram │  │ USSD │  │ Web │  │ LangoPay App      │ │   │
│  │  │Cloud API│  │ Bot API  │  │ AT   │  │     │  │ (Direct payments) │ │   │
│  │  └────┬────┘  └────┬─────┘  └──┬───┘  └──┬──┘  └────────┬──────────┘ │   │
│  └───────┼────────────┼───────────┼─────────┼───────────────┼────────────┘   │
│          │            │           │         │               │                 │
│          ▼            ▼           ▼         ▼               ▼                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │               CLOUDFLARE WORKERS — WEBHOOK GATEWAY                     │   │
│  │          (Hono.js router — <50ms global response time)                 │   │
│  │                                                                         │   │
│  │   /whatsapp/webhook  →  Route to appropriate MAP domain agent          │   │
│  │   /telegram/webhook  →  Route to appropriate MAP domain agent          │   │
│  │   /ussd/callback     →  USSD session handler (4 screens max)           │   │
│  │   /langopay/webhook  →  Direct LangoPay payment interactions           │   │
│  │   /daraja/callback   →  M-Pesa STK Push callback handler              │   │
│  └────────────────────────────────┬────────────────────────────────────────┘   │
│                                   │                                            │
│          ┌────────────────────────┼────────────────────────┐                   │
│          ▼                        ▼                        ▼                   │
│  ┌───────────────┐  ┌──────────────────────┐  ┌────────────────────────┐      │
│  │  KYNES MAP    │  │   KYNES MAP          │  │   LANGOPAY            │      │
│  │  MULTI-LLM    │  │   AGENT              │  │   PAYMENT AGENT       │      │
│  │  ROUTING      │  │   ORCHESTRATION      │  │                       │      │
│  │  ENGINE       │  │                      │  │   Cloudflare Workers   │      │
│  │               │  │   10 Domain Agents:  │  │   + Agents SDK         │      │
│  │  Tier 1: Free │  │   🏨 Hospitality     │  │                       │      │
│  │  CF Workers   │  │   🏠 Real Estate     │  │   ┌─────────────────┐ │      │
│  │  AI (Llama    │  │   🏥 Healthcare      │  │   │ NLP Engine      │ │      │
│  │  3.1 8B)      │  │   💰 Finance/SACCO   │  │   │ (OpenRouter via  │ │      │
│  │  55% traffic  │  │   🛒 Retail          │  │   │  CF AI Gateway) │ │      │
│  │               │  │   🌾 Agriculture     │  │   │                 │ │      │
│  │  Tier 2:      │  │   👥 HR & Staffing   │  │   │ 4-tier cascade: │ │      │
│  │  Llama 3.1    │  │   📚 Education       │  │   │ Llama 8B (free) │ │      │
│  │  70B (25%)    │  │   🚚 Logistics       │  │   │ Llama 70B       │ │      │
│  │               │  │   ⚖️ Legal           │  │   │ Claude Haiku    │ │      │
│  │  Tier 3:      │  │                      │  │   │ GPT-4o/Sonnet   │ │      │
│  │  Claude Haiku │  │  Each agent is a     │  │   └─────────────────┘ │      │
│  │  cached (12%) │  │  Durable Object      │  │                       │      │
│  │               │  │  with per-user state  │  │   ┌─────────────────┐ │      │
│  │  Tier 4:      │  │                      │  │   │ Merchant DB     │ │      │
│  │  GPT-4o /     │  │                      │  │   │ (15+ paybills)  │ │      │
│  │  Sonnet (8%)  │  │                      │  │   │ Contact Memory  │ │      │
│  │               │  │                      │  │   │ Fraud Engine    │ │      │
│  └───────────────┘  │                      │  │   │ KYC (Smile ID)  │ │      │
│                     │                      │  │   └─────────────────┘ │      │
│                     │    ┌──────────────┐   │  │                       │      │
│                     │    │  A2A Client  │───┼──┼──▶ A2A Server         │      │
│                     │    └──────────────┘   │  │   api.langopay.co/a2a │      │
│                     │                      │  │                       │      │
│                     │    ┌──────────────┐   │  │                       │      │
│                     │    │  MCP Client  │───┼──┼──▶ MCP Server         │      │
│                     │    │  (LLM tools) │   │  │   api.langopay.co/mcp │      │
│                     │    └──────────────┘   │  │                       │      │
│                     └──────────────────────┘  └────────────────────────┘      │
│                                                         │                     │
│                                                         ▼                     │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                  SAFARICOM DARAJA API                                 │   │
│  │                                                                         │   │
│  │   OAuth 2.0 Token → STK Push → Callback → Receipt                     │   │
│  │   STK Push (PayBill + BuyGoods) · C2B · B2C · Balance · Status ·      │   │
│  │   Reversal · Dynamic QR · Tax Remittance · Bill Manager                │   │
│  │                                                                         │   │
│  │   Production: api.safaricom.co.ke                                      │   │
│  │   Test Phone: 254708374149 (sandbox)                                   │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                    CLOUDFLARE DATA LAYER                               │   │
│  │                                                                         │   │
│  │  ┌──────────┐  ┌──────────┐  ┌─────────┐  ┌──────┐  ┌──────────────┐ │   │
│  │  │  D1      │  │ Durable  │  │  KV     │  │  R2  │  │   Queues     │ │   │
│  │  │ (SQLite) │  │ Objects  │  │ Cache   │  │ Blob │  │   + DLQ      │ │   │
│  │  │          │  │          │  │         │  │      │  │              │ │   │
│  │  │Financial │  │Per-user  │  │OAuth    │  │KYC   │  │Async M-Pesa │ │   │
│  │  │records   │  │convo     │  │tokens   │  │docs  │  │callbacks    │ │   │
│  │  │Txns, KYC│  │state     │  │Session  │  │Files │  │USSD queues  │ │   │
│  │  │Users     │  │Contacts  │  │3599s    │  │Zero  │  │Retry logic  │ │   │
│  │  │Audit log │  │Prefs     │  │TTL      │  │egress│  │             │ │   │
│  │  └──────────┘  └──────────┘  └─────────┘  └──────┘  └──────────────┘ │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                    OBSERVABILITY & SECURITY                             │   │
│  │                                                                         │   │
│  │  CF Analytics Engine · CF Logpush · AI Gateway Analytics ·             │   │
│  │  TLS 1.3 · AES-256 · Per-tenant encryption · RBAC ·                   │   │
│  │  Nairobi PoP data residency · Kenya DPA 2019 compliant                │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Infrastructure Stack — Component Map

| Layer | Service | Purpose | Owner |
|---|---|---|---|
| **Edge Compute** | Cloudflare Workers | All agent logic, webhook handlers, A2A/MCP servers, API gateway (Hono.js) | Both |
| **Stateful Sessions** | Cloudflare Durable Objects | Per-user conversation state, payment sessions, contact memory — survives channel switches | Both |
| **Primary DB** | Cloudflare D1 (SQLite) | Financial records, transactions, users, KYC, agent configs, audit logs — ACID at edge | Both |
| **Cache** | Cloudflare KV | Daraja OAuth token (3599s TTL), session cache, rate limit counters | Both |
| **Object Storage** | Cloudflare R2 | KYC documents (Smile ID), payment receipts, audit exports — zero egress fees | LangoPay |
| **Async Processing** | Cloudflare Queues + DLQ | M-Pesa callback retry, failed payment dead-letter, USSD session queues | Both |
| **AI Gateway** | Cloudflare AI Gateway | LLM routing, caching (50–80% savings), fallback, cost analytics, rate limiting | Both |
| **Near-Zero AI Inference** | Cloudflare Workers AI | Llama 3.1 8B/70B — 10,000 neurons/day free; handles 80% of queries at near-zero LLM cost | MAP |
| **Analytics** | CF Analytics Engine | Real-time agent performance, payment monitoring, fraud scoring | Both |
| **Frontend** | Cloudflare Pages | Admin portal (React + TypeScript + shadcn/ui), no-code agent builder | Both |

### 4.3 Scale Migration Path — Cloudflare to AWS

Kynes.ai launches on Cloudflare because it provides:
- **Sub-20ms latency** at Nairobi PoP (vs 180ms+ from AWS us-east-1)
- **Near-zero AI inference** (Llama 3.1 8B/70B on Workers AI — 10,000 neurons/day free)
- **Zero egress** on R2 (vs $0.09/GB on S3)
- **Generous free tier** ideal for pre-revenue/early-revenue stage

**When we migrate:** As transaction volume exceeds Cloudflare's D1 and Durable Object limits (estimated at ~10K concurrent payment sessions), we move latency-sensitive financial processing to AWS af-south-1 (Cape Town — closest AWS region to Nairobi).

| Phase | Trigger | What Moves to AWS | What Stays on Cloudflare |
|---|---|---|---|
| **Current** | Pre-scale | — | Everything |
| **Phase A** | >5K daily transactions | PostgreSQL 16 on RDS (financial DB), Redis 7 (session cache) | Workers (compute), AI Gateway, KV, R2, Pages |
| **Phase B** | >50K daily transactions | + SQS + Celery (message queue), S3 + KMS (KYC docs) | Workers (edge routing), AI Gateway, CDN |
| **Phase C** | >500K daily transactions | Full AWS af-south-1: ECS/EKS, RDS, ElastiCache, SQS, S3 | Cloudflare as CDN + WAF + DDoS protection only |

**Key:** We do not over-engineer. We ship on Cloudflare now, and migrate individual components as they hit scale ceilings. This keeps infrastructure cost near-zero during the critical pre-revenue phase.

### 4.4 AI Cost Routing — 4-Tier Cascade

| Tier | Model | Input / Output per 1M Tokens | Traffic Share | Use Case |
|---|---|---|---|---|
| **1** | Llama 3.1 8B (CF Workers AI) | $0.045 / $0.384 | 55% | Greetings, menus, FAQ, "Check balance", "Pay KPLC" |
| **2** | Llama 3.1 70B (CF Workers AI) | $0.293 / $2.253 | 25% | Multi-turn booking flows, standard conversations |
| **3** | Claude 3.5 Haiku (cached via AI Gateway) | $0.80 / $4.00 | 12% | Swahili payment instructions, dispute resolution |
| **4** | GPT-4o / Claude Sonnet 4 (via OpenRouter) | $2.50–3.00 / $10–15 | 8% | Complex payment NLP, enterprise documents, invoices |

> Workers AI includes 10,000 neurons/day free ($0.011/1K neurons beyond). At early volumes most Tier 1–2 queries fit within the free allocation.

**Estimated blended cost per interaction: ~$0.0005** — platform-wide, including payment NLP. Semantic caching via AI Gateway reduces repeat queries to near-zero marginal cost.

> **LLM cost validation (verified March 2026):** At 80K interactions/month (Year 1), assuming avg 800 input + 200 output tokens per interaction: Tier 1 (55% traffic, Llama 8B) = $0.000045 × 0.8 + $0.000384 × 0.2 = ~$0.00011/interaction. Tier 2 (25%, Llama 70B) = ~$0.00069. Tier 3 (12%, Claude 3.5 Haiku) = $0.0008 × 0.8 + $0.004 × 0.2 = ~$0.00144. Tier 4 (8%, GPT-4o) = ~$0.004. Weighted blended = (0.55 × $0.00011) + (0.25 × $0.00069) + (0.12 × $0.00144) + (0.08 × $0.004) = **~$0.00073/interaction**. With 30–40% semantic cache hit rate reducing repeat queries, effective cost drops to ~$0.0004–0.0005. Workers AI free allocation (10,000 neurons/day) further subsidizes Tier 1–2 in Year 1.
>
> **Pricing sources:** Workers AI — [Cloudflare pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/). OpenRouter Tier 3–4 — [OpenRouter model directory](https://openrouter.ai/models). Prices fluctuate; revalidate before each investor meeting.

### 4.5 Daraja API — Complete Reference

LangoPay integrates with Safaricom's Daraja API surface:

| API | Method | LangoPay Use | Status |
|---|---|---|---|
| **OAuth Token** | GET | Authenticate all subsequent calls; cached in KV 3599s | ✅ Live |
| **STK Push (Lipa Na M-Pesa)** | POST | Core C2B: customer pays business | ✅ Live |
| **STK Push Query** | POST | Check status when callback delayed | ✅ Live |
| **C2B Register** | POST | Register validation/confirmation URLs | ✅ Live |
| **B2C** | POST | Business pays customer (payroll, refunds) | 🔄 Phase 2 |
| **Account Balance** | POST | Query M-Pesa wallet balance | ✅ Live |
| **Transaction Status** | POST | Verify historical transaction | ✅ Live |
| **Reversal** | POST | Reverse erroneous transaction | 🔄 Phase 2 |
| **Dynamic QR** | POST | Generate scannable QR for in-person | 🔜 Phase 3 |
| **Bill Manager** | POST | Send M-Pesa invoices to customer | 🔄 Phase 2 |
| **Tax Remittance** | POST | KRA tax payment | 🔜 Phase 3 |

### 4.6 Data Flow — Complete Transaction Lifecycle

```
┌─────────┐     ┌──────────┐     ┌──────────┐     ┌─────────┐     ┌────────┐
│ Customer │────▶│ Kynes    │────▶│ LangoPay │────▶│ Daraja  │────▶│ M-Pesa │
│ WhatsApp │     │ MAP      │     │ Payment  │     │ 3.0 API │     │ Core   │
│          │◀────│ Agent    │◀────│ Agent    │◀────│         │◀────│        │
└─────────┘     └──────────┘     └──────────┘     └─────────┘     └────────┘
     │               │                │                │               │
     │  1. Message    │                │                │               │
     │───────────────▶│                │                │               │
     │               │  2. Process     │                │               │
     │               │  domain logic   │                │               │
     │  3. Confirm   │                │                │               │
     │◀──────────────│                │                │               │
     │  4. "Ndiyo"   │                │                │               │
     │───────────────▶│                │                │               │
     │               │  5. A2A task    │                │               │
     │               │────────────────▶│                │               │
     │               │                │  6. STK Push    │               │
     │               │                │────────────────▶│               │
     │               │                │                │  7. Push to   │
     │               │                │                │  customer     │
     │               │                │                │──────────────▶│
     │  8. Customer enters M-Pesa PIN on phone         │               │
     │               │                │                │  9. Process   │
     │               │                │                │◀──────────────│
     │               │                │ 10. Callback   │               │
     │               │                │◀───────────────│               │
     │               │ 11. A2A result │                │               │
     │               │◀───────────────│                │               │
     │ 12. Confirm   │                │                │               │
     │◀──────────────│                │                │               │
```

**Latency budget:**

| Step | Operation | Latency |
|---|---|---|
| 1 → 2 | WhatsApp webhook → Cloudflare Worker | <50ms |
| 2 → 3 | LLM inference (AI Gateway, cached) | 200–800ms |
| 5 | A2A call (same Cloudflare edge) | <20ms |
| 6 | STK Push to Daraja | 100–300ms |
| 7 → 8 | M-Pesa STK prompt to customer phone | 1–8 seconds |
| 9 → 10 | M-Pesa processing + callback | ~8 seconds |
| 11 | A2A response | <20ms |
| 12 | WhatsApp reply | <100ms |
| **Total** | **End-to-end** | **~10–18 seconds** |

### 4.7 Streaming Architecture

```
Customer ←──WhatsApp──→ MAP Domain Agent ←──A2A SSE Stream──→ LangoPay
                              │
                              ├── "Initiating payment..."
                              ├── "M-Pesa prompt sent to your phone"
                              ├── "Waiting for PIN entry..."
                              ├── "Processing..."
                              └── "✅ Payment confirmed! Receipt: MXY123ABC"
```

LangoPay's A2A server supports **Server-Sent Events (SSE)** for real-time payment status. MAP agents forward these to customers via their active channel. This is critical: M-Pesa payments take 8–18 seconds. Silence during this window causes anxiety and duplicate payment attempts. Streaming prevents costly double-pays.

### 4.8 Fault Tolerance

| Failure Scenario | Detection | Auto-Recovery |
|---|---|---|
| **Daraja API down** | Health check every 60s; ResultCode monitoring | Queue payments; retry 3× exponential backoff; notify customer "processing delayed" |
| **STK Push timeout** | No callback after 30s | Auto-query STK Push Query API; poll every 15s for 2 min |
| **LLM provider outage** | AI Gateway latency spike | Auto-fallback to next tier in cascade |
| **A2A call fails** | HTTP 5xx / timeout | Retry once; if still fails, fall back to manual payment instructions to customer |
| **D1 write failure** | ORM error handler | Write to Durable Object SQLite as fallback; reconcile on next successful D1 write |
| **Customer drops mid-payment** | STK sent, no PIN entry | Store pending state; send WhatsApp reminder after 2 min; expire after 10 min |
| **Duplicate payment attempt** | Idempotency key check | Return existing transaction result; never double-charge |

---

## Section 05 — Integrated Revenue Model

### 5.1 Nine Revenue Streams

| # | Stream | Product | Pricing | Year 1 | Year 2 | Year 3 |
|---|---|---|---|---|---|---|
| 1 | **MAP SaaS Subscriptions** | Kynes MAP | $19–$345+/mo | $62,000 | $310,000 | $1,240,000 |
| 2 | **Agent Credits** | Kynes MAP | Pay-as-you-go (KES 0.80/credit) | $12,000 | $72,000 | $360,000 |
| 3 | **Marketplace Commission** | Kynes MAP | 20% of 3rd-party agent revenue | $0 | $36,000 | $216,000 |
| 4 | **White-Label Licensing** | Kynes MAP | Custom pricing per enterprise | $0 | $24,000 | $240,000 |
| 5 | **Data & Analytics API** | Kynes MAP | Usage-based | $0 | $12,000 | $120,000 |
| 6 | **LangoPay Transaction Fees** | LangoPay | KES 3–8/txn (tiered) | $50,000 | $220,000 | $1,600,000 |
| 7 | **LangoPay SaaS Tiers** | LangoPay | Free / Pro ($9) / Business ($29) | $8,000 | $48,000 | $420,000 |
| 8 | **LangoPay A2A API** | LangoPay | Per-call pricing for external agents | $0 | $18,000 | $180,000 |
| 9 | **LangoPay Outcome-Based B2B** | LangoPay | 0.3–0.5% of transaction value | $0 | $12,000 | $192,000 |
| | ***Kynes MAP Subtotal*** | | | *$74,000* | *$454,000* | *$2,176,000* |
| | ***LangoPay Subtotal*** | | | *$58,000* | *$298,000* | *$2,392,000* |
| | **TOTAL REVENUE** | | | **$132,000** | **$752,000** | **$4,568,000** |

### 5.2 LangoPay Pricing Tiers

| Tier | Monthly Fee | Per-Transaction Fee | Target User |
|---|---|---|---|
| **Free** | $0 | KES 8 (~$0.06) | Individual users, testing |
| **Pro** | $9/mo | KES 5 (~$0.04) | Power users, small businesses |
| **Business** | $29/mo | KES 3 (~$0.02) | SMEs on Kynes MAP, high-volume |

### 5.3 Dual Monetization Per Payment

Every payment via LangoPay on a Kynes MAP agent generates revenue on **both** sides:

| Payment Action | MAP Credits | MAP Revenue | LangoPay Fee | Total Revenue |
|---|---|---|---|---|
| Standard STK Push | 2 credits | KES 1.60 | KES 3–8 | KES 4.60–9.60 |
| Complex payment (Swahili NLP) | 3 credits | KES 2.40 | KES 3–8 | KES 5.40–10.40 |
| Paybill auto-resolution + payment | 3 credits | KES 2.40 | KES 3–8 | KES 5.40–10.40 |
| Bulk B2C disbursement (/recipient) | 3 credits | KES 2.40 | KES 3–5 | KES 5.40–7.40 |
| Payment + booking confirmation | 5 credits | KES 4.00 | KES 3–8 | KES 7.00–12.00 |

### 5.4 36-Month P&L Summary

| Metric | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| **Total Revenue** | $132,000 | $752,000 | $4,568,000 |
| **COGS** (LLM, Daraja, Infra) | ($46,000) | ($188,000) | ($913,000) |
| **Gross Profit** | $86,000 | $564,000 | $3,655,000 |
| **Gross Margin** | 65% | 75% | 80% |
| **Operating Expenses** | ($380,000) | ($620,000) | ($1,370,000) |
| **EBITDA** | ($294,000) | ($56,000) | $2,285,000 |
| **EBITDA Margin** | -223% | -7% | 50% |

**Path to profitability:** EBITDA-positive by Month 22. Gross margins improve as AI caching reduces per-query cost and transaction volume triggers lower Daraja API tiers.

### 5.5 Unit Economics

| Metric | Value | Notes |
|---|---|---|
| **Blended LLM cost / interaction** | ~$0.0005 | Workers AI near-zero + semantic cache |
| **Daraja API cost / transaction** | ~$0 (API access free) | M-Pesa standard tariff applies to payer/payee per Safaricom schedule; Daraja API calls are free |
| **Cloudflare infra / user / month** | ~$0.05 | Workers AI 10K neurons/day free; D1 at $0.001/1M reads; $5/mo Workers Paid plan base |
| **LTV (MAP SME customer)** | ~$1,200 | 18-month avg retention × $67/mo blended |
| **CAC (MAP SME customer)** | ~$35 | Founder-led sales + WhatsApp viral loop |
| **LTV:CAC** | **34:1** | Exceptional for SaaS; driven by zero paid acquisition |

**CAC sensitivity:** CAC of ~$35 reflects founder-led sales with zero paid acquisition. As team scales, CAC will increase:

| Scenario | CAC | LTV:CAC | Payback Period |
|---|---:|---:|---:|
| Founder-led (current) | $35 | 34:1 | <1 month |
| Sales-assisted (Year 2) | $75 | 16:1 | ~2 months |
| Paid acquisition (Year 3) | $120 | 10:1 | ~3 months |

Even at $120 CAC, LTV:CAC of 10:1 exceeds the 3:1 SaaS benchmark. Payback period stays under 6 months in all scenarios.

### 5.6 Revenue Assumptions (Audit Trail)

The Year 1-3 model is driven by explicit operational assumptions:

| Driver | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| MAP paying customers (year-end) | 92 | 314 | 5,200 |
| Avg MAP ARPU/month | $56 | $82 | $95 |
| LangoPay paying tier mix | 8% Pro/Business | 14% Pro/Business | 22% Pro/Business |
| Avg LangoPay fee/txn | KES 6.5 | KES 5.2 | KES 4.1 |
| Monthly transactions (all LangoPay) | 80,500 | 450,000 | 4.2M |
| A2A enterprise contracts | 0 | 3 | 12 |

**LangoPay fee model explained:** LangoPay charges a convenience fee on each payment it processes, collected from the business (not the end user). The KES 6.5 Year 1 blended fee reflects small-ticket SME payments (avg ~KES 1,500) where a flat per-transaction fee is more practical than percentage-based pricing. Fee declines to KES 4.1 by Year 3 due to volume-based tier discounts and mix shift toward higher-value transactions. This is separate from Safaricom's M-Pesa tariff (paid by the consumer) and Paystack's card processing fees. Revenue = LangoPay fee × transaction volume.

**Validation plan:** assumptions are reviewed quarterly against actuals. If conversion, ARPU, or transaction volume deviates by more than 20% for two consecutive months, we re-forecast and adjust hiring + spend.

---

## Section 06 — Market Sizing & Competitive Analysis

### 6.1 Total Addressable Market

| Market | Size | Source | Kynes.ai Relevance |
|---|---|---|---|
| **Africa AI Market (2030)** | $4.2B | MarketsandMarkets | Platform TAM — AI agents for business |
| **M-Pesa Kenya Annual Value** | $314B (KES 40.69T) | [Safaricom H1 FY25 Results](https://www.safaricom.co.ke/investor-relations/) | LangoPay TAM — payment processing layer |
| **East Africa SMEs** | 44M+ | IFC/World Bank | MAP customer base — each SME = 1 subscription |
| **Kenya SME Contribution to GDP** | 40%+ | KNBS | Validates demand for business automation |
| **East Africa Mobile Money Users** | 66.2M | Vodacom Group | Cross-border expansion addressable |

**Serviceable Addressable Market (SAM):** Kenya tech-forward SMEs in our 10 verticals with WhatsApp presence → ~500K businesses.

**Serviceable Obtainable Market (SOM):** 5,200 paying MAP customers by Year 3 (1% of SAM) → $4.57M revenue.

### 6.2 Competitive Landscape

| Competitor | What They Do | Payment Integration | A2A / Multi-Agent | East Africa Focus | Kynes.ai Advantage |
|---|---|---|---|---|---|
| **Wati.io** | WhatsApp SaaS (India) | Razorpay (India only) | ❌ | ❌ | M-Pesa native; multi-agent; multi-domain |
| **Respond.io** | Multi-channel inbox | Stripe/Paystack (Western) | ❌ | ❌ | AI-native agents, not just chat routing |
| **Trengo** | Customer engagement | Limited | ❌ | ❌ | Domain-specific agents vs generic inbox |
| **IntaSend** | M-Pesa payment API | API only (no AI) | ❌ | ✅ | Conversational interface; agent ecosystem |
| **Flutterwave** | Pan-Africa payment API | API only (no AI) | ❌ | Partial | AI-native; per-conversation, not per-API-call |
| **Africa's Talking** | Developer API platform | M-Pesa via API | ❌ | ✅ | End-to-end agent platform, not raw API |
| **ChatGPT / Claude** | General AI assistants | ❌ | ❌ | ❌ | Domain-specific; payment-capable; local compliance |
| **Custom dev agencies** | Bespoke chatbots | Manual integration | ❌ | Sometimes | No-code deployment; 100× faster; 10× cheaper |

**No one else combines: multi-agent orchestration + M-Pesa payment execution + A2A protocol + East African domain expertise.**

### 6.3 Five-Layer Moat

| Layer | Moat | Time to Replicate |
|---|---|---|
| **1. Daraja ISV Certification** | Single certification shared across all MAP agents via LangoPay. Competitors must each certify independently | 3–6 months per agent |
| **2. Cross-Domain Payment Data** | Hotel + retail + SACCO + healthcare payment data = most complete picture of East African SME financial behavior | 2+ years + millions of transactions |
| **3. Merchant DB + Swahili NLP** | 15+ pre-loaded paybills, expanding. Swahili payment intent accuracy at 94%. Continuously trained on Kenyan financial language | 12+ months of training data |
| **4. A2A Network Effect** | Every MAP agent and external enterprise agent that connects to LangoPay increases the value for all participants | Grows with platform; exponential |
| **5. Developer Ecosystem Lock-In** | Marketplace developers use LangoPay MCP tools by default. Switching payment providers requires rewriting every agent template | Network effect — grows with marketplace |

---

## Section 07 — Go-To-Market Strategy

### 7.1 Three GTM Motions

#### Motion 1: Viral Loop (LangoPay B2C)

```
User pays via LangoPay on WhatsApp
    ↓
Recipient gets "Paid via LangoPay" in M-Pesa message
    ↓
Recipient asks "What's LangoPay?"
    ↓
Tries it → becomes user → pays someone else → ...
```

Target: **25,000 LangoPay direct users by Month 6** — zero paid marketing. WhatsApp is the distribution channel.

#### Motion 2: Founder-Led B2B (Kynes MAP)

1. Demo the "book hotel room + pay via M-Pesa in one WhatsApp conversation" flow
2. Target: Nairobi hotels, real estate agencies, clinics — verticals where payment friction kills conversion
3. Offer 30-day free trial with Free tier LangoPay payments included
4. Close on $19–$99/mo MAP subscription + per-transaction LangoPay fees

Target: **50 paying MAP customers by Month 6** with 40%+ using LangoPay payments.

#### Motion 3: Enterprise A2A (LangoPay as Payment Rail)

1. Publish Agent Card at `api.langopay.co/.well-known/agent.json`
2. List on A2A protocol directories and developer communities
3. Enterprise agents discover LangoPay for "add M-Pesa to my agent" use case
4. Pricing: per-call A2A API pricing + outcome-based B2B (0.3–0.5% of value)

Target: **First external enterprise A2A integration by Month 12.**

### 7.2 Three-Phase Plan

| Phase | Timing | Focus | Key Metrics |
|---|---|---|---|
| **Nail the Loop** | Months 1–6 | Hotel + Real Estate agents with LangoPay payments live; founder-led sales | 50 MAP customers, 25K LangoPay users, 40% payment adoption |
| **Platform Effect** | Months 7–18 | Open marketplace, developer SDK, LangoPay MCP tools for 3rd-party agents | 500 MAP customers, 120K LangoPay users, 15+ marketplace agents with payments |
| **Ecosystem Lock-In** | Months 19–36 | Cross-border (UG/TZ/RW), enterprise A2A, white-label bundles for banks/SACCOs | 5,200 MAP customers, 950K LangoPay users, external A2A integrations |

### 7.3 Partnership Priorities

| Priority | Partner Type | Examples | Value to Kynes.ai |
|---|---|---|---|
| **1** | Safaricom | Daraja ecosystem, M-Pesa business | ISV program support; featured in developer directory; co-marketing |
| **2** | Hotel/Real Estate Associations | KAHC, KPDA | Bulk customer acquisition; industry credibility |
| **3** | SACCOs & MFIs | Kenya SACCO Alliance | High-value payment volumes; enterprise contracts |
| **4** | Developer Communities | DevKenya, Google DSC | Marketplace developer pipeline; hackathon sponsorship |
| **5** | Cloudflare | Workers Launchpad program | Infrastructure credits; co-marketing; technical support |
| **6** | Y Combinator | YC network | Fundraising; enterprise intros; global credibility |

### 7.4 ICP and Funnel Targets

| Segment | Initial ICP | Pain Point | Offer | Sales Motion |
|---|---|---|---|---|
| **Hospitality SMEs** | 20-200 room properties in Nairobi/Mombasa | Booking-to-payment leakage, no-shows | Hotel agent + LangoPay deposits | Founder-led demos + association partnerships |
| **Real Estate SMEs** | 50-2,000 unit managers/agents | Manual rent collection and reconciliation | Rental collections + reminders + dashboard | Direct outbound + referrals |
| **Clinics** | 2-20 doctor private clinics | Appointment no-shows, manual billing | Appointment deposits + reminders | Vertical pilots + case studies |

| Funnel Metric | Month 6 Target | Month 12 Target |
|---|---|---|
| Qualified pipeline (accounts) | 250 | 900 |
| Demo-to-trial conversion | 55% | 60% |
| Trial-to-paid conversion | 35% | 40% |
| Gross monthly churn | <5% | <4% |
| Net revenue retention | >105% | >110% |

### 7.5 GTM Credibility Cadence (What We Must Prove, By When)

| Window | Proof Point | Measurable Output | Decision Gate |
|---|---|---|---|
| Days 0-30 | 3 vertical pilots live (hotel, real estate, clinic) | 10 pilot accounts activated; first paid transactions | If <5 active pilots, narrow ICP to top-performing vertical |
| Days 31-60 | Repeatable onboarding and first value in <7 days | Median time-to-first-payment <7 days | If >10 days median, simplify onboarding and pricing |
| Days 61-90 | Conversion from pilot to paid | >=35% pilot-to-paid conversion | If <25%, reposition packaging and qualification criteria |
| Days 91-180 | Channel efficiency and retention | CAC <=$50, gross churn <5% monthly | If churn >7%, pause paid acquisition and run retention sprint |

---

## Section 08 — Product & Development Roadmap

### 8.1 24-Month Build Plan

```
                    2026                                    2027
    Q1          Q2          Q3          Q4          Q1          Q2
    ┌───────────┬───────────┬───────────┬───────────┬───────────┬──────
    │           │           │           │           │           │
    ▼           ▼           ▼           ▼           ▼           ▼

M1: A2A + MCP   M3: First   M5: 50     M7: Market- M9: East    M11: Seri-
    live in     real M-Pesa  customers  place 15+   Africa      es A
    sandbox     payment by  w/payments  payment-    expansion   raise
    (Week 4)    AI agent                enabled     3 countries
                (Week 10)   M6: 5       agents     M10: A2A
M2: Hotel                   domains                enterprise
    agent                   payment-   M8: 100     tier live
    end-to-end              ready      customers   (external
    (Week 6)                           w/payments  agents)

    ────────────────────────────────────────────────────────────────▶
```

### 8.2 LangoPay — 8 Development Phases

| Phase | Timing | Features | Dependencies |
|---|---|---|---|
| **1 — Core** | Months 1–2 | STK Push, Paybill, Buy Goods, contact memory, Swahili NLP, A2A server, MCP server | Daraja sandbox |
| **2 — Daraja Go Live** | Month 3 | ISV certification, production credentials, first real M-Pesa transaction by AI agent | Safaricom approval |
| **3 — B2C & Bulk** | Months 4–5 | B2C disbursement, bulk payroll, salary batch processing | B2C API approval |
| **4 — Bill Manager** | Month 6 | M-Pesa invoice sending, scheduled payments, recurring billing | Bill Manager API |
| **5 — Advanced NLP** | Months 7–9 | Voice payments (Whisper), predictive payments, improved Swahili model | Training data |
| **6 — Dynamic QR** | Month 10 | In-person QR payments, retail POS integration | QR API |
| **7 — Cross-Border** | Months 11–14 | M-Pesa Global (Uganda, Tanzania, Rwanda), multi-currency | Regulatory per-country |

> **Cross-border expansion cost estimate (Phase 7):** Per-country budget: regulatory/legal counsel ~$5–8K, mobile money API integration ~$3–5K (MTN MoMo in Uganda, Vodacom M-Pesa in Tanzania), KYC provider setup ~$2–3K, in-country compliance officer (contract) ~$2K/mo for 3 months. **Total per country: ~$15–22K.** Three-country rollout (Uganda, Tanzania, Rwanda) estimated at ~$50–65K, funded from Series A. Not included in $750K pre-seed/YC use of funds — cross-border launch targets Month 11+, by which time Series A should be in progress.
| **8 — Enterprise A2A** | Months 12–18 | External enterprise agents, premium SLA, dedicated support, custom pricing | A2A ecosystem maturity |

### 8.3 Kynes MAP — Domain Expansion Schedule

| Domain | Launch | Agent Capabilities |
|---|---|---|
| **Hospitality** | Month 1 (Pilot) | Room booking, payment collection, guest comms, calendar sync |
| **Real Estate** | Month 2 | Rental payments, viewing scheduling, tenant comms, deposit collection |
| **Healthcare** | Month 3 | Appointment booking, fee collection, patient reminders |
| **Retail** | Month 4 | WhatsApp storefront, order processing, payment, delivery tracking |
| **Finance/SACCO** | Month 5 | Loan applications, repayment collection, balance queries |
| **Agriculture** | Month 6 | Input purchasing, market prices, supplier payments |
| **Education** | Month 8 | Fee collection, parent comms, attendance, result distribution |
| **HR & Staffing** | Month 10 | Payroll processing, leave management, recruitment |
| **Logistics** | Month 12 | Delivery tracking, COD collection, driver payments |
| **Legal** | Month 14 | Retainer collection, document management, consultation booking |

### 8.4 Implementation Milestones

| Milestone | Target | Success Criteria | Signal |
|---|---|---|---|
| **A2A + MCP sandbox live** | Week 4 | Agent Card discoverable; 5 MCP tools callable; OAuth working | Technical integration proven |
| **Hotel agent end-to-end** | Week 6 | Book room + pay M-Pesa in one WhatsApp conversation (sandbox) | Product-market fit signal |
| **First real M-Pesa payment by AI agent** | Week 10 | Production Daraja live; real KES collected | **Technical moat confirmed** |
| **10 pilot customers with payments** | Month 3 | 10 businesses using MAP + LangoPay; >50 txns/day | Repeatable sales |
| **50 customers with payments** | Month 6 | 40%+ of MAP customers using LangoPay; >180 txns/day | Payment adoption proven |
| **5 domains payment-ready** | Month 6 | Hotel, Real Estate, Retail, Healthcare, SACCO all live | Multi-domain platform proven |
| **Marketplace agents with payments** | Month 9 | 15+ third-party agents using LangoPay MCP tools | **Platform thesis proven** |
| **100 customers with payments** | Month 12 | 65%+ of MAP customers using LangoPay; >2,000 txns/day | Series A readiness |
| **East Africa expansion** | Month 18 | Uganda + Tanzania pilots; M-Pesa Global cross-border | Regional TAM opened |
| **External A2A enterprise** | Month 18 | Non-Kynes agents discover and use LangoPay | Global distribution unlocked |

---

## Section 09 — Funding & Use of Funds

### 9.1 Funding Structure

| Round | Amount | Source | Timing |
|---|---|---|---|
| **Pre-Seed** | KES 30M (~$250K) | Angel investors, Nairobi | Closing Q1 2026 |
| **YC** | $500K | Y Combinator (SAFE) | YC S26 batch |
| **Total Available** | **$750K** | | **~20-month runway** |

### 9.2 Use of Funds

| Category | Amount | % | Detail |
|---|---|---|---|
| **Engineering** | $350,000 | 47% | 3 full-time engineers (2 backend, 1 frontend); contractor for mobile |
| **Daraja ISV Certification** | $30,000 | 4% | Legal counsel (~$8K), security audit (~$5K), compliance documentation (~$3K), Safaricom review fees + integration testing (~$4K), contingency buffer (~$10K). Timeline: 3–6 months from application to production credentials. Key dependencies: security assessment, AML/KYC policy approval, sandbox testing sign-off. **Current status:** Application submitted; sandbox testing active. |
| **Infrastructure** | $60,000 | 8% | Cloudflare (Workers, D1, R2, AI Gateway); domain; monitoring |
| **GTM & Sales** | $120,000 | 16% | Founder-led sales, WhatsApp marketing, partnership events, content |
| **KYC/Compliance** | $40,000 | 5% | Smile Identity integration, legal counsel, CBK reporting setup |
| **Operations** | $100,000 | 13% | Office (Nairobi), accounting, legal, insurance, team travel |
| **Reserve** | $50,000 | 7% | Contingency buffer |
| **Total** | **$750,000** | **100%** | |

### 9.3 Milestones to Series A

| Milestone | Target | Validates |
|---|---|---|
| **First real M-Pesa payment by AI agent** | Month 3 | Technical moat — no one else has done this |
| **50 paying MAP customers** | Month 6 | Product-market fit with payment integration |
| **$15K MRR** | Month 9 | Revenue trajectory |
| **100 customers, $35K+ MRR** | Month 12 | Repeatable growth; Series A signal |
| **East Africa expansion** | Month 15 | Regional scalability proven |
| **Series A** | Month 18–24 | $2–3M raise at $10–15M valuation |

### 9.4 Runway Reconciliation

| View | Estimate |
|---|---|
| Initial capital available | $750,000 |
| Base-case net burn (first 12 months) | ~$24,500/month |
| Implied base-case runway | ~30 months |
| Planning runway used by management | **20 months** |

Management uses a conservative 20-month runway for planning to account for hiring acceleration, regulatory/compliance contingencies, and working-capital buffers during Daraja go-live and cross-border launch.

---

## Section 10 — Risk Management

### 10.1 Risk Matrix

| # | Risk | Probability | Impact | Mitigation |
|---|---|---|---|---|
| 1 | **Daraja API instability** | Medium | High | Queue + retry (3× exponential backoff); Pesapal as backup gateway; graceful degradation messaging |
| 2 | **Safaricom ISV Go Live delays** | Medium | High | Start application Month 1; parallel sandbox development; legal counsel experienced with Safaricom. **Contingency:** If certification delayed beyond Month 4, launch on Pesapal as interim payment gateway (1.5–3.5% fee) to preserve revenue timeline while Daraja certification continues. Pesapal integration scoped at 2-week sprint. |
| 3 | **WhatsApp Business API policy change** | Low | High | Multi-channel from Day 1 (Telegram, USSD, Web); no single-channel dependency |
| 4 | **CBK regulatory intervention** | Low | High | Proactive compliance: KYC, AML, SAR reporting; legal counsel; CBK sandbox participation |
| 5 | **LLM cost spike** | Medium | Medium | 4-tier cascade with 55% on free tier; semantic caching; switch providers via AI Gateway in minutes |
| 6 | **Competitor replication** | Medium | Medium | 5-layer moat (Section 6.3); cross-domain data flywheel is 2+ years to replicate |
| 7 | **Fraud / unauthorized payments** | Low | Critical | 10-rule fraud engine (Section 11); human-in-the-loop on every payment; daily reconciliation |
| 8 | **Cloudflare D1 scale limits** | Medium | Medium | AWS migration path (Section 4.3); PostgreSQL on RDS when D1 ceiling reached |
| 9 | **Team key-person risk** | Medium | Medium | Technical documentation; infrastructure-as-code; cross-training |
| 10 | **Currency fluctuation (KES/USD)** | Medium | Low | Transaction fees in KES; costs mostly in USD; natural hedge as both revenue and costs scale together |

### 10.2 Regulatory Compliance Roadmap

| Requirement | Authority | Timeline | Status |
|---|---|---|---|
| Daraja ISV Certification | Safaricom | Month 1–3 | Application in progress |
| AML/KYC Program | Central Bank of Kenya | Month 1–2 | Smile Identity integrated |
| Data Protection Registration | ODPC (Kenya DPA 2019) | Month 1 | Registration filed |
| Business Registration (Kenya) | Registrar of Companies | Complete | Active |
| Tax Compliance (KRA) | Kenya Revenue Authority | Complete | Active |
| WhatsApp Business API | Meta | Month 1 | Application submitted |
| Payment Service Provider License | CBK (if required at scale) | Month 12–18 | Legal counsel advising on threshold |

### 10.3 Risk Triggers and Owners

| Risk Trigger | Threshold | Owner | Immediate Action |
|---|---|---|---|
| Payment success rate drop | <92% for 24 hours | CTO | Activate incident protocol, switch to manual fallback flow, publish status update |
| Daraja callback delay | p95 callback >45s for 2 hours | Head of Payments | Enable STK query fallback by default, queue retries, engage Safaricom support |
| LLM cost inflation | >25% month-over-month | CEO + CTO | Shift traffic down-tier, tighten cache policy, renegotiate provider routing |
| Monthly churn spike | >7% monthly churn | Head of GTM | Trigger customer retention sprint and pricing/packaging review |
| Compliance SLA breach | KYC/AML review backlog >48h | Compliance Lead | Add manual reviewers, pause high-risk flows, escalate to legal |

### 10.4 YC Red-Team Objections and Rebuttals

| Likely YC Objection | Why It Is Valid | Current Evidence | Remaining Weakness | 90-Day De-Risk Plan |
|---|---|---|---|---|
| **"You are too dependent on Safaricom/M-Pesa."** | Safaricom is the dominant rail in Kenya; API or policy shocks are existential | Daraja integration live in sandbox, queue/retry architecture, fallback orchestration defined | Production dependency remains concentrated in one provider | Complete Daraja go-live, activate Pesapal backup for selected flows, publish monthly provider uptime and failover drill results |
| **"This is Kenya-only concentration risk."** | Revenue concentration in one geography can cap valuation and increase macro/regulatory risk | Cross-border roadmap (UG/TZ/RW), A2A enterprise distribution strategy | Cross-border is roadmap, not yet shipped | Launch at least one non-Kenya pilot by Month 12 and one external enterprise A2A integration by Month 12 |
| **"GTM may be too optimistic for a small team."** | Multi-vertical SaaS can dilute focus and slow conversion | ICP defined, funnel targets added, founder-led sales plan in place | Need real cohort data to prove repeatability | Focus first 90 days on 3 ICP verticals only; publish cohort dashboard (time-to-value, conversion, churn) and only expand after thresholds are met |
| **"Regulatory burden could slow velocity."** | KYC/AML and payment controls can create operational drag | Compliance roadmap, risk triggers, KYC tooling in place | Team-level operating rhythm not yet demonstrated in production | Implement weekly compliance ops review, document SAR/KYC SLAs, and include compliance KPIs in board packet |

**Investor posture:** We acknowledge these risks directly and treat them as execution milestones with explicit owners, thresholds, and deadlines.

---

## Section 11 — KPI Framework

### 11.1 North Star Metrics

| Product | North Star Metric | Why |
|---|---|---|
| **Kynes MAP** | Monthly Active Agents (MAA) = # of agents that handle >10 conversations/month | Measures platform adoption beyond sign-up |
| **LangoPay** | Monthly Payment Volume (MPV) = total KES transacted | Directly drives revenue (transaction fees) |
| **Combined** | Agent-Initiated Payments (AIP) = payments triggered by MAP agents via LangoPay | Measures flywheel health — the cross-product metric |

### 11.2 Full KPI Dashboard

| Category | Metric | Month 6 Target | Month 12 Target | Month 24 Target |
|---|---|---|---|---|
| **Users** | MAP paying customers | 92 | 314 | 1,800 |
| **Users** | LangoPay direct users | 25,000 | 120,000 | 400,000 |
| **Users** | % MAP customers using LangoPay | 40% | 65% | 80% |
| **Payments** | Monthly txns (LangoPay total) | 80,500 | 450,000 | 900,000 |
| **Payments** | Monthly txns (via MAP agents) | 5,500 | 61,000 | 420,000 |
| **Payments** | Payment GMV via MAP agents (KES/month) | KES 8.25M | KES 122M | KES 850M |
| **Payments** | Payment success rate | >92% | >95% | >97% |
| **Payments** | Avg payment latency | <12s | <10s | <9s |
| **Revenue** | MAP MRR | $6,200 | $26,000 | $100,000 |
| **Revenue** | LangoPay MRR | $4,800 | $25,000 | $115,000 |
| **Revenue** | Combined MRR | $11,000 | $51,000 | $215,000 |
| **Performance** | NLP intent accuracy | >94% | >96% | >98% |
| **Performance** | A2A call latency (p99) | <500ms | <300ms | <200ms |
| **Performance** | Uptime | >99.5% | >99.9% | >99.95% |
| **Growth** | Organic waitlist growth | +500/mo | +2,000/mo | +5,000/mo |
| **Growth** | MAP NRR | >105% | >110% | >115% |

### 11.3 Agent Performance Benchmarks (With vs Without LangoPay)

| Metric | Without LangoPay | With LangoPay | Improvement |
|---|---|---|---|
| Booking-to-payment conversion (Hotel) | 45% (manual M-Pesa) | 78% (in-agent payment) | **+73%** |
| Lead-to-payment conversion (Real Estate) | 22% (send to bank) | 51% (instant deposit) | **+132%** |
| Appointment no-show rate (Healthcare) | 35% (no deposit) | 12% (deposit at booking) | **-66%** |
| Loan application completion (SACCO) | 22% (manual process) | 68% (in-agent) | **+209%** |
| Time to collect payment | 2–48 hours | 8–18 seconds | **99.9% reduction** |
| Payment reconciliation effort | 4–8 hrs/week | 0 hours (auto-reconciled) | **100% eliminated** |
| Agent deployment time (with payments) | 2–4 weeks (custom M-Pesa) | <5 minutes (A2A discovery) | **99.5% reduction** |

### 11.4 Fraud Detection Rules (10-Rule Engine)

| Rule | Name | Trigger | Action |
|---|---|---|---|
| FR-01 | **Velocity — Hourly** | >5 transactions in 1 hour from same user | Block + require re-authentication |
| FR-02 | **Velocity — Daily** | >15 transactions in 24 hours from same user | Block + flag for manual review |
| FR-03 | **Amount — Single** | Transaction >KES 70,000 (C2B max) | Block (exceeds M-Pesa limit) |
| FR-04 | **Amount — Daily Cumulative** | >KES 300,000 total in 24 hours | Block + require enhanced verification |
| FR-05 | **New Recipient — High Value** | First-time recipient + amount >KES 10,000 | Require explicit confirmation + OTP |
| FR-06 | **Time-of-Day** | Transaction between 1:00 AM – 5:00 AM | Add friction (extra confirmation step) |
| FR-07 | **Device Fingerprint** | New device + high-value transaction | Require re-authentication |
| FR-08 | **Geo-Anomaly** | IP location inconsistent with phone number region | Flag for review; allow low-value |
| FR-09 | **Repeated Failure** | 3+ failed STK Push attempts in 10 minutes | Temporary block (30 min cooldown) |
| FR-10 | **Pattern — Round Numbers** | 3+ consecutive round-number transactions to different recipients | Flag for review (common in fraud) |

### 11.5 Comparable Benchmarks

| Company | Market | Stage | Relevance | Key Metric |
|---|---|---|---|---|
| **Wati.io** | WhatsApp SaaS (India) | Series A | Direct comparable: WhatsApp-first SME SaaS in emerging market | $5M+ ARR; 108% NRR |
| **Africa's Talking** | API platform (Kenya) | Series A ($8.5M) | East Africa developer API infrastructure | $4M ARR; 110% NRR |
| **Paystack** (YC W16, acquired by Stripe) | Africa payments | Series A | Africa-native payment infrastructure; Kynes/LangoPay adds AI agent layer on top of same rails | Category-defining in Africa |
| **Plaid** | Financial data API | Series A | Middleware layer connecting apps to banks → LangoPay connects agents to M-Pesa | Infrastructure play |
| **Twilio** (early) | Communication API | Seed/A | Per-message pricing; developer platform; API-first | Usage-based SaaS |

---

## Section 12 — Financial Assumptions and Sensitivity

*Consolidated from former standalone document (10-financial-assumptions.md).*

### 12.1 Baseline Financial Targets

| Metric | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Total Revenue | 132,000 | 752,000 | 4,568,000 |
| Gross Margin | 65% | 75% | 80% |
| EBITDA | (294,000) | (56,000) | 2,285,000 |

### 12.2 Revenue Assumptions (Base Case)

| Driver | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| MAP paying customers (year-end) | 92 | 314 | 5,200 |
| Avg MAP ARPU per month (USD) | 56 | 82 | 95 |
| LangoPay paid-tier mix | 8% | 14% | 22% |
| Avg LangoPay fee per txn (KES) | 6.5 | 5.2 | 4.1 |
| Monthly txns (all LangoPay) | 80,500 | 450,000 | 4,200,000 |
| A2A enterprise contracts | 0 | 3 | 12 |

### 12.3 Cost Assumptions

| Cost Driver | Assumption | Verified Basis |
|---|---|---|
| LLM costs | 4-tier routing with semantic cache; blended cost ~$0.0005 per interaction | Workers AI Tier 1 (Llama 8B): $0.045/$0.384 per 1M tokens. Tier 2 (Llama 70B): $0.293/$2.253. First 10,000 neurons/day free. ~80% of queries resolved at Tier 1–2 on-device; ~20% escalate to OpenRouter (Tier 3–4). Semantic cache further reduces redundant calls. |
| Workers AI free allocation | 10,000 neurons/day (~300K neurons/mo) covers early-stage Tier 1–2 inference at no cost | Beyond free tier: $0.011/1,000 neurons. At 80K interactions/mo (Year 1), most inference stays within or near free allocation. |
| Cloudflare infrastructure | Workers Paid plan $5/mo base. Usage-based pricing scales with transactions. Year 1: ~$7/mo Cloudflare total (most within free tiers). Year 3: ~$145/mo. | Workers: 10M req/mo included + $0.30/M. D1: 25B reads/mo included. DOs: 1M req/mo included. R2: zero egress. KV: 10M reads/mo included. See §14A in Full System Architecture for full pricing table. |
| WhatsApp Business Platform | Per-message pricing (since July 2025). Service conversation replies: FREE within 24h window. Template messages (outbound): charged by category + Kenya region. **By category (Kenya):** Utility templates ~$0.004/msg; Authentication ~$0.003/msg; Marketing ~$0.009/msg. LangoPay templates are predominantly utility (payment confirmations, receipts) and authentication (OTP). | Estimated $10/mo (Year 1, ~2,500 templates) → $80/mo (Year 2, ~18K templates) → $500/mo (Year 3, ~100K templates). Most agent replies are free (non-template within customer service window). |
| Africa's Talking (USSD + SMS) | **USSD:** Shared USSD code (Safaricom): ~KES 10K/mo. Pre-paid session: KES 1.00/session + KES 0.25 infra fee. Post-paid: KES 1.25–1.50/session (volume tiered). **SMS:** Dedicated short code: KES 10K setup + KES 15K/mo. Outbound: KES 0.40–0.80/msg (volume tiered). Year 1 uses shared USSD code only; dedicated SMS short code added Year 2+. | **Breakdown (KES 130/USD):** Year 1: shared USSD base ~$77/mo + minimal sessions = ~$80/mo. Year 2: adds SMS short code (~$115/mo) + session/msg volume (~$60/mo) = ~$155/mo total. Year 3: multi-operator USSD upgrade (~$100/mo) + SMS (~$115/mo) + volume (~$95/mo) = ~$310/mo total. |
| Safaricom Daraja API | Free API access. M-Pesa transaction fees paid by end user per Safaricom tariff. | No per-call charge to integrator — OAuth and STK Push API calls are free. |
| Smile Identity KYC | Enterprise pricing (no public rate card). Estimated $0.50–2.00/check. Includes sanctions screening (1,100+ lists). | KYC checks triggered only on subscriber onboarding and high-value transactions, not per interaction. ~$50/mo (Year 1) → ~$1,000/mo (Year 3). **Action items:** Confirm sanctions list coverage and refresh frequency in contract. Obtain SLA: target <5s API response, 99.9% uptime. Attach signed service agreement to investor data room. |
| Telegram Bot API | **Free** — no per-message charges. | Used as primary channel alongside WhatsApp/USSD. Zero cost at any scale. |
| **WhatsApp AI Provider policy** | Meta introduced an AI Provider pricing policy (effective Feb 16, 2026) that may apply per-message surcharges to AI-powered BSPs using WhatsApp Cloud API. Details not yet public at scale. | **Risk:** If classified as AI Provider, additional per-message fees could increase WhatsApp costs. **Mitigation:** Monitor Meta policy updates; budget 10–20% WhatsApp cost buffer from Year 2. Review classification criteria during BSP onboarding. |
| Cloudflare Access (Zero Trust) | Free for ≤50 users; $3/user/month beyond. | Used for admin route authentication. $0 cost at current team size (≤10). |
| Paystack (T3 billing + payouts) | **Kenya:** M-Pesa collections 1.5%; local cards 2.9%; intl cards 3.8%. Transfers: KES 20–60 (M-Pesa), KES 80–350 (bank). No monthly/upfront fees. T+2 settlement. | Phase 2: card-based subscription billing for T3 subscribers + B2C payouts. Subscription API: Card + Direct Debit only (M-Pesa recurring stays on Daraja). Volume discounts available. Nairobi office. |
| Pesapal (contingency) | ~1.5–3.5% per transaction + integration fee. | Backup payment gateway for Daraja outages or ISV certification delays. Integration scoped at 2-week sprint using Pesapal IPN v3 + REST API. Not in base-case cost; activates if Daraja ISV delayed beyond Month 4 or SLA breach >4h. Code path: `PaymentOrchestrator` routes to Pesapal adapter when Daraja health-check fails. |
| Domain registration | ~$25–50/year (kynes.ai + langopay.co at Cloudflare Registrar). SSL/TLS: free via Cloudflare. | Negligible: ~$3/mo. |
| Compliance spend | Front-loaded around Daraja ISV certification and KYC/AML setup | — |
| Team cost | 3 core engineers + contractor in first phase | — |
| GTM spend | Founder-led with low paid-acquisition dependency | — |

### 12.4 Estimated Monthly Infrastructure Cost by Year

| Category | Year 1 (~80K txns/mo) | Year 2 (~350K txns/mo) | Year 3 (~2M txns/mo) |
|---|---:|---:|---:|
| Cloudflare (Workers, D1, DO, KV, R2, Queues) | $5 | $20 | $95 |
| Workers AI (beyond free tier) | $0–2 | $10 | $50 |
| OpenRouter (Tier 3–4 LLMs) | $12 | $50 | $250 |
| Africa's Talking (USSD + SMS) | $80 | $155 | $310 |
| WhatsApp template messages | $10 | $80 | $500 |
| Smile Identity KYC | $50 | $200 | $1,000 |
| Paystack (card billing + payouts) | $0 | $15 | $150 |
| Domain + misc | $10 | $10 | $20 |
| **Total infrastructure** | **~$170/mo** | **~$540/mo** | **~$2,375/mo** |
| **Per-transaction cost** | **~$0.0021** | **~$0.0015** | **~$0.0012** |

> Infrastructure costs represent <4% of projected revenue at all stages, validating the Cloudflare-first architecture's cost efficiency. Year 1 uses shared USSD code to minimise fixed costs; SMS short code added in Year 2 when volume justifies the KES 15K/mo base.

### 12.5 Runway Logic

| View | Estimate |
|---|---:|
| Initial capital available (USD) | 750,000 |
| Base-case net burn (first 12 months) | 24,500 per month |
| Implied base-case runway | ~30 months |
| Management planning runway | 20 months |

Conservative runway planning assumes higher hiring, regulatory contingency, and working-capital requirements around production payment scaling.

#### 12.5.1 Monthly Burn Composition (Year 1 Average)

| Category | Monthly (USD) | Type | Notes |
|---|---|---|---|
| Engineering salaries (3 FTE) | $12,500 | Fixed | 2 backend + 1 frontend; Nairobi market rates (see §14.3) |
| Contractor (mobile) | $2,000 | Variable | Part-time; ramps down after Month 6 |
| Infrastructure (§12.4) | $170 | Variable | Scales with transactions; see §12.4 |
| GTM & sales | $3,500 | Semi-fixed | Founder-led; WhatsApp campaigns, events |
| KYC/Compliance | $1,500 | Semi-fixed | Smile Identity, legal counsel retainer |
| Office + operations | $3,000 | Fixed | Nairobi co-working, accounting, insurance |
| Daraja ISV (amortised) | $1,000 | One-time | $30K spread over ~12 months for planning |
| Reserve/contingency | $800 | Fixed | Monthly draw against $50K reserve |
| **Total** | **~$24,500** | | |

> **Fixed vs variable split:** ~$16,300/mo (67%) is fixed (salaries, office, reserve); ~$8,170/mo (33%) is variable/semi-fixed (infra, GTM, contractors, compliance). Above Month 6, contractor cost drops and infrastructure scales — net burn stays ~$24–26K/mo through Month 12.

### 12.6 Sensitivity Scenarios

**Downside Case**

- 25% slower customer conversion → MAP Y3 customers: ~3,900 (vs 5,200)
- 15% lower MAP ARPU → $81/mo (vs $95/mo)
- 20% higher churn during first 9 months
- Result: Year 3 revenue ~$2.7–3.2M (vs $4.57M base); EBITDA breakeven delayed to Month 28–30

**Base Case**

- Current assumptions in operating model
- Year 3 revenue: $4,568,000; EBITDA: $2,285,000
- Result: EBITDA-positive around Month 22

**Upside Case**

- Faster vertical expansion and stronger external A2A adoption
- 20% better conversion → MAP Y3 customers: ~6,200; 15% stronger NRR → reduced churn
- Result: Year 3 revenue ~$5.7–6.2M (+25–35% vs base); EBITDA breakeven by Month 18

### 12.7 Reforecast Rules

Trigger monthly reforecast when any of the following holds for two consecutive months:

- Conversion rate variance greater than 20% vs plan
- ARPU variance greater than 15% vs plan
- Churn greater than 7% monthly
- Payment success rate below 92% for 24 hours or more

### 12.8 Decision Guardrails

| Condition | Action |
|---|---|
| Churn spike above threshold | Freeze expansion hiring and run retention sprint |
| Customer conversion miss >20% | Narrow ICP and adjust packaging |
| LLM cost inflation >25% MoM | Shift to lower-cost routing tiers and tighten cache policy |
| Payment reliability degradation | Prioritize reliability roadmap over new feature roadmap |

---

## Section 13 — 12-Month Operating Plan

*Consolidated from former standalone document (11-operating-plan-12mo.md).*

### 13.1 Operating Objective

Build repeatable PMF in core Kenya verticals, prove production payment reliability, and establish the first external A2A distribution signal within 12 months.

### 13.2 Quarterly Plan

| Quarter | Primary Goal | Key Deliverables |
|---|---|---|
| Q1 | Production readiness | Daraja go-live, pilot onboarding, reliability runbook live |
| Q2 | PMF proof | 50 paying MAP customers, 40% payment adoption |
| Q3 | Repeatable growth | Stable funnel conversion, churn control, process hardening |
| Q4 | Early scale and channel expansion | 100+ customers, first enterprise external A2A integration |

### 13.3 Monthly Milestones

| Month | Focus | KPI Gate | Owner |
|---|---|---|---|
| M1 | Launch pilots in 3 ICP verticals | 10 active pilot accounts | GTM Lead |
| M2 | Reduce onboarding friction | Time-to-first-payment under 7 days | Product Lead |
| M3 | First production AI-agent payment | Live transaction success in production | Payments Lead |
| M4 | Pilot optimization | Pilot NPS >40 | Product + GTM |
| M5 | Conversion focus | Pilot-to-paid >=30% | GTM Lead |
| M6 | PMF checkpoint | 50 paying customers, >=40% payment adoption | CEO |
| M7 | Funnel scaling | Qualified pipeline >=450 accounts | GTM Lead |
| M8 | Retention control | Monthly churn <5% | Customer Success |
| M9 | Repeatable engine | Pilot-to-paid >=35% | GTM Lead |
| M10 | Operational efficiency | Payment success >95% | CTO |
| M11 | External channel expansion | 1 enterprise A2A pilot initiated | Partnerships |
| M12 | Year-end proof | 100+ customers + first enterprise A2A go-live | CEO |

### 13.4 KPI Scorecard (Operating)

| KPI | Month 6 Target | Month 12 Target |
|---|---:|---:|
| Paying MAP customers | 50 | 100+ |
| MAP customers using LangoPay | 40% | 65% |
| Payment success rate | >92% | >95% |
| Pilot-to-paid conversion | >=30% | >=35% |
| Gross monthly churn | <5% | <4% |
| NRR | >105% | >110% |

### 13.5 Governance Rhythm

- Weekly: product reliability + compliance ops review
- Biweekly: GTM funnel review and ICP fit analysis
- Monthly: board KPI pack and reforecast review
- Quarterly: strategy checkpoint and budget reallocation

### 13.6 Escalation Rules

| Trigger | Immediate Response |
|---|---|
| Payment success rate below 92% for 24h | Incident protocol + reliability sprint |
| Churn above 7% monthly | Stop expansion spend; run retention intervention |
| Conversion misses plan by >20% | Narrow ICP and revise value proposition |
| Compliance backlog >48h | Add manual reviewers and prioritize controls |

---

## Section 14 — Hiring Plan and Org Design

*Consolidated from former standalone document (12-hiring-plan.md).*

### 14.1 Hiring Strategy

Principle: hire against proof-gates, not vanity headcount. Team growth is tied to product reliability, PMF milestones, and GTM conversion thresholds.

### 14.2 Current Team Shape (Planned)

| Function | Planned Core Team (0-6 months) | Purpose |
|---|---|---|
| Engineering | 3 FTE + 1 contractor | Build and stabilize MAP + LangoPay core workflows |
| Product/GTM | Founder-led | Fast customer feedback loop and ICP fit |
| Compliance/Ops | Shared ownership with specialist support | Daraja go-live and control framework |

### 14.3 12-Month Hiring Roadmap

| Timing | Role | Priority | Hiring Trigger | Estimated Annual Cost (USD) |
|---|---|---|---|---:|
| Month 1-2 | Backend Engineer (Payments) | High | Production payment roadmap on track | 45,000 |
| Month 1-3 | Frontend/Product Engineer | High | Agent builder and ops dashboard demand | 40,000 |
| Month 3-4 | Platform Engineer | High | Reliability and performance thresholds tightening | 50,000 |
| Month 4-6 | Customer Success Lead | Medium | >=30 active paying accounts | 28,000 |
| Month 6-8 | GTM Account Executive | Medium | Repeatable pilot-to-paid funnel visible | 35,000 |
| Month 8-10 | Compliance Operations Analyst | Medium | KYC/AML workload and reporting volume growth | 24,000 |
| Month 10-12 | Partnerships/BD Lead | Medium | Enterprise A2A pipeline activation | 38,000 |

### 14.4 Org Model by End of Year 1

| Team | Responsibilities |
|---|---|
| Platform Engineering | Agent orchestration, infra reliability, API performance |
| Payments Engineering | Daraja integrations, payment workflows, fraud controls |
| Product and Design | Onboarding, UX, activation, retention loops |
| GTM and Customer Success | Pipeline, conversion, onboarding, expansion |
| Compliance and Ops | KYC/AML, controls, reporting, incident governance |

### 14.5 Hiring Guardrails

| Guardrail | Rule |
|---|---|
| PMF-first hiring | Do not scale GTM team until conversion thresholds stable: **3 consecutive months at ≥30% pilot-to-paid, variance <15% month-over-month** (see §12.7 for reforecast triggers) |
| Reliability-first engineering | Prioritize hires that improve payment success rate (≥96%) and uptime (≥99.5%) before feature expansion |
| Budget discipline | Keep hiring tied to monthly burn and runway plan; **hiring freeze if churn >7% monthly or conversion variance >20% for 2 consecutive months** (per §12.7) |
| Role clarity | Every role has explicit KPI ownership before offer approval |

### 14.6 KPI Ownership Map

| KPI | Primary Owner |
|---|---|
| Payment success rate | Payments Lead |
| A2A latency and uptime | Platform Lead |
| Pilot-to-paid conversion | GTM Lead |
| Churn and NRR | Customer Success Lead |
| Compliance SLA adherence | Compliance Lead |

### 14.7 Compensation Notes

- Mix of cash and equity aligned with stage constraints.
- Use milestone-based variable compensation for GTM hires.
- Revisit compensation bands post-Seed based on market benchmarks and retention risk.

---

## Section 15 — Customer Evidence Pack

*Consolidated from former standalone document (13-customer-evidence.md).*

### 15.1 Current Evidence Snapshot

| Evidence Type | Current Status |
|---|---|
| Waitlist | 340+ |
| SME LOIs | 2 LOIs with combined expected KES 4M/month volume |
| Product satisfaction (beta) | 4.7/5 |
| Payment intent accuracy (beta) | 94% |
| Avg payment flow time (sandbox) | 8.4 seconds |

### 15.2 Pilot Portfolio (Template)

| Account | Vertical | Stage | Start Date | KPI Baseline | KPI Current | Notes |
|---|---|---|---|---|---|---|
| Pilot A | Hospitality | Active | TBD | Conversion baseline TBD | TBD | Add signed pilot statement |
| Pilot B | Real Estate | Active | TBD | Collections baseline TBD | TBD | Add workflow screenshot |
| Pilot C | Clinic | Active | TBD | No-show baseline TBD | TBD | Add appointment payment outcomes |

### 15.3 Case Study Template

**Case Study: [Customer Name]**

- Vertical:
- Core pain before Kynes.ai:
- Product setup used:
- Time to first value:
- Quantified impact:
  - Conversion:
  - Collection speed:
  - Reconciliation effort:
- Customer quote:
- Willingness to expand:

### 15.4 Cohort and Retention Tracking

| Cohort Month | Accounts Started | Converted to Paid | 30-Day Retention | 60-Day Retention | Notes |
|---|---:|---:|---:|---:|---|
| TBD | - | - | - | - | Fill monthly |

### 15.5 Win/Loss Log

| Opportunity | Outcome | Primary Reason | Action Taken |
|---|---|---|---|
| TBD | - | - | - |

### 15.6 Diligence Artifacts to Attach

- Signed LOIs or pilot agreements
- Before/after workflow screenshots
- Product demo recording
- KPI snapshots from pilot dashboards
- Customer testimonial transcript or video clips

### 15.7 Next 90-Day Evidence Goals

- Publish 3 quantified case studies
- Reach >=35% pilot-to-paid conversion
- Document one enterprise A2A external integration pilot
- Include monthly cohort retention table in investor updates

---

## Section 16 — Investor Data Room Index

*Consolidated from former standalone document (15-investor-data-room.md).*

### 16.1 Core Company Docs

- Company strategy and full plan: This document (08-yc-master-plan.md)
- Partner summary memo: 09-yc-partner-memo.md

### 16.2 Product and Technology

- Product architecture and A2A/MCP design: Sections 3 and 4 of this document
- Infrastructure stance: Cloudflare-native with AWS migration path at scale
- Security and reliability operating playbook: 07-security-reliability-runbook.md

### 16.3 Financials

- Revenue model and P&L summary: Section 5 of this document
- Assumption bridge and sensitivity cases: Section 12 of this document
- 12-month operating execution and KPI gates: Section 13 of this document

### 16.4 Commercial Evidence

- Go-to-market strategy and funnel targets: Section 7 of this document
- Pilot and customer proof artifacts: Section 15 of this document

### 16.5 Compliance and Risk

- Risk matrix and trigger framework: Section 10 of this document
- Compliance package and regulatory status: 07-security-reliability-runbook.md (Sections 5–7)

### 16.6 Team

- Team build plan and hiring budget: Section 14 of this document

### 16.7 Diligence Request Checklist

| Item | Status | Owner | Notes |
|---|---|---|---|
| Cap table and SAFE details | Pending | CEO | Add latest SAFE docs and post-money cap table |
| Bank statements and cash position | Pending | Finance | Last 6 months |
| Incorporation and legal docs | Pending | Legal | Kenya entity + IP assignment docs |
| Daraja ISV application evidence | In progress | Payments Lead | Add application receipts and comms |
| Data protection registration evidence | In progress | Compliance Lead | ODPC filing confirmation |
| Pilot contracts / LOIs | In progress | GTM Lead | Add signed LOIs and pilot terms |
| Product demo assets | In progress | Product | Link video and scripted live demo flow |

### 16.8 Notes for Partner Meeting

- Walk through Sections 1–5 as the primary narrative arc
- Demo flow: live agent booking + M-Pesa STK Push (sandbox or production)
- Reference Section 15 (Customer Evidence) for demand proof
- Reference Section 12 (Financial Assumptions) for cost model depth
- Reference Section 14 (Hiring Plan) for team build philosophy

---

## Appendix — Technical Reference

### A.1 References — Kynes.ai Platform

| Resource | URL |
|---|---|
| Kynes.ai Website | https://kynes.ai |

### A.2 References — LangoPay

| Resource | URL |
|---|---|
| LangoPay Website | https://langopay.co |

### A.3 References — Safaricom Daraja

| Resource | URL |
|---|---|
| Daraja Developer Portal | https://developer.safaricom.co.ke |
| All Daraja APIs | https://developer.safaricom.co.ke/apis |
| Documentation Hub | https://developer.safaricom.co.ke/Documentation |
| Sandbox Test Credentials | https://developer.safaricom.co.ke/test_credentials |
| Go Live Application | https://developer.safaricom.co.ke/go-live |
| Daraja Launch Announcement | https://www.safaricom.co.ke/media-center-landing/press-releases/safaricom-launches-daraja-3-0-to-enhance-security-speed-and-developer-innovation |
| Dynamic QR Code API | https://developer.safaricom.co.ke/apis/DynamicQRCode |
| Tax Remittance API | https://developer.safaricom.co.ke/apis/TaxRemittance |
| Bill Manager API | https://developer.safaricom.co.ke/apis/BillManager |

### A.4 References — A2A Protocol

| Resource | URL |
|---|---|
| A2A Official Website + Spec | https://a2a-protocol.org |
| Specification (latest) | https://a2a-protocol.org/latest/specification |
| GitHub Repository | https://github.com/a2aproject/A2A |
| JavaScript SDK | https://www.npmjs.com/package/@a2a-js/sdk |
| Google Announcement | https://developers.googleblog.com/en/a2a-a-new-era-of-agent-interoperability |
| Google Codelab: Payment Agent | https://codelabs.developers.google.com/intro-a2a-purchasing-concierge |

### A.5 References — MCP

| Resource | URL |
|---|---|
| MCP Official Docs | https://modelcontextprotocol.io |
| TypeScript SDK | https://www.npmjs.com/package/@modelcontextprotocol/sdk |
| MCP Servers Registry | https://github.com/modelcontextprotocol/servers |

### A.6 References — Cloudflare Infrastructure

| Resource | URL |
|---|---|
| Cloudflare Agents SDK | https://developers.cloudflare.com/agents/ |
| Agents SDK — Chat Agents | https://developers.cloudflare.com/agents/api-reference/chat-agents/ |
| Agents SDK — MCP Agent | https://developers.cloudflare.com/agents/api-reference/mcp-agent-api/ |
| Human-in-the-Loop | https://developers.cloudflare.com/agents/concepts/human-in-the-loop/ |
| Workers | https://developers.cloudflare.com/workers/ |
| Durable Objects | https://developers.cloudflare.com/durable-objects/ |
| D1 (SQLite) | https://developers.cloudflare.com/d1/ |
| R2 (Object Storage) | https://developers.cloudflare.com/r2/ |
| AI Gateway | https://developers.cloudflare.com/ai-gateway/ |
| AI Gateway — Caching | https://developers.cloudflare.com/ai-gateway/features/caching/ |
| AI Gateway — Dynamic Routing | https://developers.cloudflare.com/ai-gateway/features/dynamic-routing/ |
| Analytics Engine | https://developers.cloudflare.com/analytics/analytics-engine/ |
| Pages | https://developers.cloudflare.com/pages/ |

### A.7 References — AI / LLM Services

| Resource | URL |
|---|---|
| OpenRouter | https://openrouter.ai |
| OpenRouter API Docs | https://openrouter.ai/docs |
| Vercel AI SDK | https://sdk.vercel.ai/docs |
| OpenAI Whisper | https://platform.openai.com/docs/guides/speech-to-text |

### A.8 References — WhatsApp & Channels

| Resource | URL |
|---|---|
| WhatsApp Cloud API | https://developers.facebook.com/docs/whatsapp/cloud-api |
| WhatsApp Quickstart | https://developers.facebook.com/docs/whatsapp/cloud-api/get-started |
| Meta Business Manager | https://business.facebook.com |
| Africa's Talking (USSD) | https://developers.africastalking.com/docs/ussd |

### A.9 References — KYC & Compliance

| Resource | URL |
|---|---|
| Smile Identity | https://usesmileid.com |
| Smile Identity Docs | https://docs.usesmileid.com |
| Central Bank of Kenya | https://www.centralbank.go.ke |
| Kenya Data Protection Act 2019 | https://www.odpc.go.ke/dpa |
| ODPC (Data Commissioner) | https://www.odpc.go.ke |

### A.10 References — Development Tools

| Resource | URL |
|---|---|
| Drizzle ORM | https://orm.drizzle.team |
| Zod (Validation) | https://zod.dev |
| Hono.js (API Framework) | https://hono.dev |
| shadcn/ui | https://ui.shadcn.com |
| Wrangler CLI | https://developers.cloudflare.com/workers/wrangler/ |

---

## CONFIDENTIALITY NOTICE

This document contains proprietary and confidential information belonging to Kynes.ai. It is intended solely for the individual or entity to whom it is addressed — including Y Combinator partners and authorized investors. Any review, retransmission, copying, dissemination, or other use by unauthorized persons is prohibited.

**© 2026 Kynes.ai — All Rights Reserved**

---

*hello@kynes.ai · hello@langopay.co · Nairobi, Kenya*
