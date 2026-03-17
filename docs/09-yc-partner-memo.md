# KYNES.AI — YC Partner Memo

> Concise investment memo for partner review
> Date: March 2026
> Company: Kynes.ai
> Products: Kynes MAP + LangoPay

## 1) One-Line Thesis

Kynes.ai builds autonomous AI agents for East African SMEs, and LangoPay is the payment intelligence agent that lets those agents execute M-Pesa transactions in-conversation.

## 2) Why This Matters Now

- Kenya has a $314B annual M-Pesa transaction economy and 37.9M active M-Pesa users.
- SME workflows are still fragmented: chat in one app, payments in another, reconciliation manually done.
- AI assistants are proliferating, but most cannot complete real financial actions safely in local rails.

## 3) Product

### Kynes MAP (Platform)

- Multi-agent orchestration across WhatsApp, Telegram, USSD, and Web
- Domain-specific agents (hospitality, real estate, healthcare, retail, SACCO, etc.)
- No-code deployment and marketplace distribution

### LangoPay (First-Party Payment Agent)

- Natural-language M-Pesa execution via Safaricom Daraja
- Swahili + English support
- A2A server for agent-to-agent delegation
- MCP server for tool-level model access

### Why This Architecture Works

- One payment agent can serve all domain agents via A2A instead of each domain rebuilding payments
- One compliance surface for payment operations instead of multiple fragmented implementations
- Better model + fraud performance as payment data compounds across domains

## 4) What Is Already Proven

- 94% payment intent accuracy in beta
- 8.4s average payment flow time (sandbox)
- 340+ waitlist (zero paid marketing)
- 2 SME LOIs with combined KES 4M/month expected volume

## 5) Business Model

Dual monetization in one company:

- Kynes MAP: SaaS subscriptions, credits, marketplace commissions, white-label
- LangoPay: per-transaction fee, SaaS tiers, A2A API revenue, outcome-based B2B

### Revenue Outlook

| Metric | Year 1 | Year 2 | Year 3 |
|---|---:|---:|---:|
| Total Revenue | $132,000 | $752,000 | $4,568,000 |
| Gross Margin | 65% | 75% | 80% |
| EBITDA | ($294,000) | ($56,000) | $2,285,000 |

## 6) Why Defensible

- Daraja integration + payment-grade workflows in agent-native UX
- Cross-domain transaction data flywheel (payments improve fraud + intent quality)
- Swahili financial intent understanding tuned for local usage
- A2A interoperability: internal platform leverage + external enterprise distribution path

## 7) GTM Strategy (12-Month Focus)

### Motion A: Founder-Led B2B

- Initial ICP: hospitality, real estate, clinics
- Sell outcome: higher conversion + lower reconciliation overhead

### Motion B: Viral B2C Loop (LangoPay)

- Payment recipients discover LangoPay through transaction interactions

### Motion C: Enterprise A2A

- External agents discover LangoPay via Agent Card and integrate for Kenya payments

### Proof Gates

| By When | Metric Gate |
|---|---|
| Month 3 | First production AI-agent initiated M-Pesa transaction |
| Month 6 | 50 paying MAP customers and >=40% payment adoption |
| Month 9 | >=35% pilot-to-paid conversion and <5% monthly churn |
| Month 12 | 100+ paying customers and first external enterprise A2A integration |

## 8) Risks and Mitigations

### Safaricom / M-Pesa dependency

- Mitigation: resilience architecture (queue/retry/status polling), backup orchestration path, cross-border expansion plan

### GTM optimism

- Mitigation: ICP narrowing, strict funnel thresholds, cohort-based expansion only after conversion targets

### Regulatory drag

- Mitigation: explicit compliance roadmap, owners, and SLA triggers in operating rhythm

## 9) Infrastructure Position

- Current: Cloudflare-native for speed, cost efficiency, and fast iteration
- Scaling plan: phased migration to AWS components only when volume thresholds justify complexity
- Principle: keep architecture simple at current stage; scale infrastructure deliberately, not preemptively

## 10) Funding Ask and Use

- Funding available: $750K ($250K pre-seed + $500K YC)
- Primary use: engineering execution, Daraja go-live/compliance, focused GTM
- Operating posture: milestone-gated spending with conservative runway planning

## 11) Why This Is Investable

Kynes.ai is not just another chatbot company. It is building a transaction-capable agent platform in a market where conversational commerce and mobile money are already default user behavior. If execution milestones are met over the next 12 months, this can become the default payment layer for AI agents operating in East Africa.
