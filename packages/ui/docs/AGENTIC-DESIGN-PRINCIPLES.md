# Concierge AI UI/UX — Agentic Design Principles

> Synthesized from 8 research articles on agent-based UI/UX + Concierge AI BRD requirements.
> This document governs all UI decisions for the Concierge AI admin portal, no-code builder, and onboarding wizard.

---

## 1. Research Sources & Key Frameworks

### 1.1 ADEPTS Framework (UX.raspberry / Medium)
Six pillars for agentic UX design:

| Pillar | Definition | Concierge AI Application |
|--------|-----------|----------------------|
| **Actuation** | Enable systems to translate high-level intent into multi-step execution | T2 admin says "collect rent from all tenants" → agent orchestrates STK Push to each subscriber |
| **Disambiguation** | Design intentional friction for clarification | When agent encounters ambiguous subscriber request, surface the clarification in the admin timeline |
| **Evaluation** | Continuous status narratives ("Searching," "Comparing," "Validating") | Workflow step progress indicators in admin dashboard; real-time agent activity streams |
| **Personalisation** | Behavioural adaptation over time | Domain-specific dashboards (Real Estate shows rent collection rate; Healthcare shows appointment compliance) |
| **Transparency** | Expose reasoning at the right abstraction level | Agent decision audit trail: "Routed to rent-collection sub-agent because intent='pay rent' (confidence: 94.7%)" |
| **Safety** | Bounded by ethical constraints, privacy rules, explicit consent | Payment confirmation gates; sandbox mode; step-up auth for production toggle |

### 1.2 Victor Dibia's 4 Multi-Agent UX Principles (AI.Engineer 2025)
From AutoGen/AutoGen Studio experience:

| Principle | Definition | Concierge AI Application |
|-----------|-----------|----------------------|
| **Capability Discovery** | Help users understand what agents can do | Domain suite cards with capability descriptions; sample task presets; "What can this agent do?" tooltips |
| **Observability & Provenance** | Stream all agent actions; show plans, steps, costs, duration | Real-time agent activity stream in dashboard; workflow step timeline; token/cost tracking per conversation |
| **Interruptibility** | Allow pause, resume, cancel at any point | Admin can halt any active workflow; override agent decisions; force-escalate to human support |
| **Cost-Aware Delegation** | Communicate action costs/risks; allow user control over autonomy levels | Payment amount confirmations; AI token usage meters; risk classification for high-value operations |

### 1.3 UX Magazine — 4 Key Challenges
| Challenge | Design Response |
|-----------|----------------|
| **Trust & Transparency** | Real-time status indicators; rationale summaries; audit logs for all autonomous actions |
| **State & Context Management** | Persistent agent dashboards; "while you were away" recaps; session continuity indicators |
| **Interruptibility & Control** | Override buttons; pause/halt controls; parameter adjustment mid-task |
| **Tone & Relational UX** | Consistent agent personality per domain; collaborative not authoritarian tone; express intent not assumption |

### 1.4 Standard Beagle — Agentic UX Architecture
- **Multi-agent orchestration**: Teams of specialized agents → reflected in domain suite structure
- **Adaptive UIs**: Layout shifts based on domain context and user role
- **Conversational UX**: Primary interaction is dialogue via channels, not navigation
- **Explainability as non-negotiable**: Every agent action must be traceable and explainable
- **Zero UI**: Most powerful interactions happen without visible interface (agent-mediated WhatsApp/Telegram)

### 1.5 Stephanie Kabi — AI Agent Design for E-Commerce
- **Minimalist design** with clear, concise instructions
- **Trust through transparency**: Always inform when agent doesn't understand; offer alternatives
- **Hybrid approach**: AI handles routine queries; complex issues directed to human support
- **User-centric**: Technology serves the human experience, not complicates it

---

## 2. Concierge AI Design Principles (Synthesized)

These 8 principles govern every UI/UX decision:

### P1: Agent-First, Screen-Second
> The primary "interface" is the conversational agent on WhatsApp/Telegram/USSD/Web.
> The admin portal is a **control plane**, not the product itself.
> Design the admin UI to configure, observe, and steer agents — not to replace them.

**Implication**: Dashboard shows agent activity streams, not traditional CRUD forms. The hero metric is "what are my agents doing right now?" not "what data do I need to enter?"

### P2: Progressive Observability
> Surface agent reasoning at the right level of abstraction.
> Novice users see outcomes ("Rent collected: KES 45,000 ✅").
> Power users can drill into decision chains ("Intent: pay_rent → confidence: 94.7% → sub-agent: rent-collection → STK Push → Daraja confirmation").

**Implication**: Every dashboard component has a **summary mode** and a **detail mode**. Agent activity streams show collapsible event cards.

### P3: Trust Through Transparency
> Every autonomous action must be:
> 1. **Visible** — shown in the activity stream within 1 second
> 2. **Explainable** — "why" is always one click away
> 3. **Auditable** — full trace preserved in audit log
> 4. **Reversible** — undo/retry available where possible

**Implication**: No silent agent actions. Payment failures show full timeline (initiated → STK sent → timeout → retry). Agent errors show the reasoning chain that led to the error.

### P4: Interruptible Autonomy
> T2 admin is always in control. Agents operate within boundaries set by the admin.
> Admin can:
> - Pause any active workflow
> - Override agent decisions
> - Force-escalate to human support
> - Set autonomy levels (e.g., "auto-approve payments < KES 5,000; require approval > KES 5,000")

**Implication**: Every active workflow card has pause/stop/override controls. Settings page includes autonomy level configuration per sub-agent.

### P5: Capability Discovery & Guided Delegation
> T2 admins (often low-medium tech comfort) must understand what agents can and cannot do.
> - Domain suite cards show specific capabilities with examples
> - Onboarding wizard guides domain selection with concrete use cases
> - Sandbox test mode lets admin experience agent behaviour before go-live
> - Sample task presets nudge toward high-reliability workflows

**Implication**: No-code builder shows "capabilities" not "configuration." Each sub-agent card shows: "This agent can: collect rent, send reminders, generate statements." Not: "Configure trigger_intents array."

### P6: Cost-Aware Operations
> Every agent action has a cost (AI tokens, M-Pesa fees, API calls).
> Surface these costs clearly:
> - Monthly AI token usage vs. plan limit
> - Per-transaction M-Pesa fees
> - Subscription tier usage meters
> - Cost warnings before high-value operations

**Implication**: Dashboard shows credit usage prominently. Payment detail modals show fee breakdown. Agent builder shows estimated monthly cost per sub-agent.

### P7: Domain-Contextual Intelligence
> The UI adapts based on business domain:
> - **Real Estate**: Rent collection rates, arrears tracking, maintenance queues
> - **Hospitality**: Occupancy rates, booking pipeline, guest satisfaction
> - **Healthcare**: Appointment compliance, patient flow, billing cycle
> - **Finance/SACCO**: Loan performance, member growth, disbursement velocity

**Implication**: Analytics dashboards are domain-specific, not generic. Onboarding customizes the agent configuration based on domain selection.

### P8: East African Context-First
> Design for the actual user context:
> - Mobile-first (>60% smartphone access; small screens common)
> - Intermittent connectivity (offline-tolerant where possible)
> - M-Pesa native (not credit cards)
> - English primary, Swahili-ready (i18n from day 1)
> - Low-bandwidth friendly (minimal images; efficient data loading)
> - Kenya-centric phone numbers (+254)

**Implication**: Responsive-first layout (works at 320px). Payment flows assume M-Pesa. Skeleton loading states instead of blank screens. Progressive data loading.

---

## 3. Component Design Patterns

### 3.1 Agent Activity Stream (Core Pattern)
The central UI primitive — a real-time feed of agent actions:

```
┌──────────────────────────────────────────────────────┐
│ Agent Activity                          [Live 🟢]    │
├──────────────────────────────────────────────────────┤
│                                                      │
│ ▼ 14:32 — Payment Collected                          │
│   ✅ KES 45,000 from John Doe (Rent - Feb)           │
│   via STK Push → Daraja confirmed                    │
│   [View details] [View receipt]                      │
│                                                      │
│ ▼ 14:28 — New Subscriber Onboarded                   │
│   📋 Mary Okech (+254722456789) started onboarding   │
│   Domain: Real Estate | Channel: WhatsApp            │
│   [View profile] [View conversation]                 │
│                                                      │
│ ▼ 14:15 — Workflow Completed                         │
│   ✅ Maintenance request resolved for Unit 305       │
│   Agent: maintenance-triage | Duration: 3m 12s       │
│   [View workflow] [View conversation]                │
│                                                      │
│ ▼ 14:02 — Agent Decision                             │
│   🤖 Intent: "pay rent" → rent-collection (94.7%)    │
│   Subscriber: Samuel K. | Channel: WhatsApp          │
│   [View reasoning] [Override]                        │
│                                                      │
│ ▼ 13:58 — Payment Failed                             │
│   ❌ KES 12,000 from Peter N. — STK Push timeout     │
│   Retry scheduled: 14:28                             │
│   [View details] [Cancel retry] [Manual action]      │
│                                                      │
└──────────────────────────────────────────────────────┘
```

### 3.2 Agent Status Card
Compact agent health indicator:

```
┌────────────────────────────────────┐
│ 🟢 Rent Collection Agent           │
│ Uptime: 99.8% | Msgs: 1,234/mo    │
│ Avg response: 2.1s | Accuracy: 95%│
│ [Configure] [Pause] [View logs]    │
└────────────────────────────────────┘
```

### 3.3 Workflow Timeline (Observability Pattern)
Expandable step-by-step view of any workflow:

```
┌──────────────────────────────────────────┐
│ Workflow: Rent Collection — Samuel K.     │
│ Status: ⏳ In Progress (Step 3/5)        │
├──────────────────────────────────────────┤
│ ✅ Step 1: Greeting sent (0.3s)          │
│ ✅ Step 2: Amount confirmed: KES 45,000  │
│ ⏳ Step 3: STK Push initiated...         │
│    └─ Waiting for PIN entry (18s)        │
│ ○ Step 4: Confirm payment               │
│ ○ Step 5: Send receipt                   │
├──────────────────────────────────────────┤
│ [Pause] [Cancel] [Skip to step 4]       │
│ Duration: 1m 23s | Cost: 0.002 credits  │
└──────────────────────────────────────────┘
```

### 3.4 Cost Awareness Bar
Persistent header element showing resource usage:

```
┌──────────────────────────────────────────────────────┐
│ Plan: Growth | Credits: 2,430 / 5,000 (49%)          │
│ ████████████░░░░░░░░░                                │
│ Subscribers: 247 / 250 (99%) ⚠️ Near limit           │
│ [Upgrade plan] [View usage details]                  │
└──────────────────────────────────────────────────────┘
```

---

## 4. Information Architecture

### 4.1 Admin Portal Navigation (11 Implemented Pages)

```
🏠 Dashboard          — KPI cards + secondary metrics + refresh + setup checklist
💬 Conversations      — Split-pane: filterable list + message thread + reply composer
👥 Customers          — Searchable customer list + desktop table + mobile cards
💰 Payments           — Transaction list + status/date filters + CSV export
📚 Knowledge Base     — Document upload (R2 storage) + FAQ CRUD
📡 Channels           — WhatsApp/Telegram/SMS/Web config + activate/suspend
📊 Analytics          — Period-selectable KPIs + area charts
💳 Billing            — Plan comparison + upgrade + Enterprise → mailto:sales@concierge-ai.co
⚙️  Settings           — Business info, assistant config, branding, notifications (with save)
🔑 Login              — Email-only login + tenant match
📝 Onboarding         — 5-step tenant creation wizard
```

**Planned (Phase 2):** Agent Builder, Team management, Marketplace

### 4.2 Onboarding Wizard (5 Steps)
```
Step 1: Business Basics    → Name, phone, type, country
Step 2: Domain Selection   → Choose one domain suite
Step 3: Payment Setup      → M-Pesa paybill + sandbox toggle
Step 4: Channel Config     → WhatsApp/Telegram/USSD/Web
Step 5: Branding & Review  → Logo, colours, pre-flight checks → Deploy
```

---

## 5. Technical Architecture

### 5.1 Frontend Stack
| Layer | Technology | Reason |
|-------|-----------|--------|
| Framework | React 18+ | BRD §7.1 — component reusability |
| Language | TypeScript (strict) | Type safety for payment workflows |
| UI Library | shadcn/ui | Unstyled, accessible, Radix-based |
| Styling | Tailwind CSS 4 | Via shadcn; responsive-first |
| Routing | React Router v7 | SPA with code-splitting |
| State | Zustand | Lightweight; avoids Redux boilerplate |
| API Client | Custom fetch hooks | Type-safe; minimal deps |
| Charts | Recharts | Lightweight; React-native; SSR-friendly |
| Forms | React Hook Form + Zod | Validation with type inference |
| Deployment | Cloudflare Pages | Same edge as Workers; <50ms NBO |

### 5.2 Project Structure
```
concierge-ai/
  ui/                          ← New: Cloudflare Pages SPA
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    public/
    src/
      main.tsx                 ← React entry point
      App.tsx                  ← Root layout + router
      api/                     ← API client layer
        client.ts              ← Typed fetch wrapper with Bearer auth
      components/
        ui/                    ← 16 shadcn/ui-style primitives + toast + skeleton
        layout/                ← Shell, Sidebar, Header
        chat/                  ← AdminChatWidget (test assistant preview)
      hooks/
        use-api.ts             ← Generic data-fetching hook (useApi, useApiWithStore)
        use-tenant-data.ts     ← 8 pre-built hooks (useDashboardData, useCustomers, etc.)
      pages/
        Dashboard.tsx
        Conversations.tsx
        Customers.tsx
        Payments.tsx
        KnowledgeBase.tsx
        Channels.tsx
        Analytics.tsx
        Billing.tsx
        Settings.tsx
        Onboarding.tsx         ← 5-step wizard
        Login.tsx
      stores/                  ← Zustand stores
        auth.ts                ← Auth with localStorage persistence
        tenant.ts
      lib/
        types.ts               ← Shared TypeScript types
        utils.ts               ← cn(), formatKES(), timeAgo(), etc.
        types.ts               ← UI-specific types
      hooks/
        useAgent.ts
        useTenant.ts
```

---

## 6. Design Tokens (East African Context)

### 6.1 Colour Palette
```css
/* Primary — Concierge AI brand */
--concierge-primary:     #2563EB;  /* Blue-600 — trust, technology */
--concierge-primary-dark: #1D4ED8; /* Blue-700 */

/* Semantic */
--success:  #16A34A;  /* Green-600 — payment confirmed, agent healthy */
--warning:  #F59E0B;  /* Amber-500 — near limit, attention needed */
--error:    #DC2626;  /* Red-600 — payment failed, agent down */
--info:     #0EA5E9;  /* Sky-500 — informational */

/* M-Pesa accent (Kenya) */
--mpesa-green: #4CAF50; /* Used for payment success indicators */

/* Neutral */
--bg-primary:    #FFFFFF;
--bg-secondary:  #F8FAFC;  /* Slate-50 */
--bg-sidebar:    #0F172A;  /* Slate-900 */
--text-primary:  #0F172A;  /* Slate-900 */
--text-secondary: #64748B; /* Slate-500 */
--border:        #E2E8F0;  /* Slate-200 */
```

### 6.2 Typography
```css
/* System font stack — fast loading, familiar */
--font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
--font-mono: 'JetBrains Mono', 'Fira Code', monospace;

/* Scale */
--text-xs:   0.75rem;   /* 12px — labels, badges */
--text-sm:   0.875rem;  /* 14px — body, table cells */
--text-base: 1rem;      /* 16px — default */
--text-lg:   1.125rem;  /* 18px — section headers */
--text-xl:   1.25rem;   /* 20px — page titles */
--text-2xl:  1.5rem;    /* 24px — hero stats */
```

### 6.3 Spacing & Layout
```css
/* Sidebar: 256px desktop, collapsed 64px, hidden mobile */
/* Content max-width: 1280px */
/* Card padding: 1.5rem (24px) */
/* Grid gap: 1.5rem (24px) */
/* Minimum touch target: 44px (mobile accessibility) */
```

---

## 7. Accessibility & Performance Requirements

### 7.1 Accessibility
- WCAG 2.1 AA compliance minimum
- All interactive elements keyboard-navigable
- Colour contrast ratio ≥ 4.5:1 for text
- Screen reader announcements for agent activity stream updates
- Focus management for modal flows (onboarding wizard, payment details)
- Minimum touch target: 44×44px on mobile

### 7.2 Performance Targets
- First Contentful Paint: < 1.5s (Cloudflare Pages edge)
- Time to Interactive: < 3s
- Bundle size (gzipped): < 150KB initial, < 50KB per route chunk
- API response rendering: < 200ms from cache
- Agent activity stream: WebSocket/SSE for real-time, polling fallback at 5s interval
