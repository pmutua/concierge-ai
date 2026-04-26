# CopilotKit Integration Analysis — Kynes MAP Admin Portal

| Field            | Value                                             |
| ---------------- | ------------------------------------------------- |
| Document         | CopilotKit Deep-Scan Analysis & Integration Plan  |
| Version          | 1.0                                               |
| Date             | 2026                                              |
| Status           | Proposal — Engineering Review Required             |
| Classification   | INTERNAL — Engineering Only                        |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [CopilotKit Technology Overview](#2-copilotkit-technology-overview)
3. [Architecture Mapping — Kynes MAP × CopilotKit](#3-architecture-mapping)
4. [Feature-by-Feature Fit Analysis](#4-feature-by-feature-fit-analysis)
5. [Integration Architecture](#5-integration-architecture)
6. [Page-Level Integration Blueprint](#6-page-level-integration-blueprint)
7. [Implementation Plan](#7-implementation-plan)
8. [Risks and Mitigations](#8-risks-and-mitigations)
9. [Decision — Build vs. Integrate](#9-decision--build-vs-integrate)

---

## 1. Executive Summary

CopilotKit is the leading open-source React front-end SDK for building agent-powered UIs. After a deep scan of all CopilotKit v2 documentation (overview, quickstart, all prebuilt components, headless UI, generative UI including tool rendering / state rendering / A2UI, frontend tools, shared state, programmatic control, Copilot Runtime, AG-UI protocol, LangGraph CoAgents architecture, human-in-the-loop interrupts, deep agents, authentication, MCP apps, A2A integration, and the complete v2 API reference), this document maps every CopilotKit capability to the Kynes MAP admin portal's specific needs.

**Verdict:** CopilotKit is a **strong strategic fit** for Kynes MAP. It can provide the agent-to-frontend communication layer that currently does not exist between the Cloudflare Worker Durable Objects (Orchestrator, SubAgents) and the React admin portal. The integration would give SME tenants an AI copilot inside their dashboard — transforming a traditional CRUD admin panel into an agentic, conversational SaaS experience.

---

## 2. CopilotKit Technology Overview

### 2.1 Core Packages

| Package | Purpose |
|---|---|
| `@copilotkit/react-core` | React provider, hooks (`useAgent`, `useFrontendTool`, `useInterrupt`, `useCopilotKit`, `useRenderTool`) |
| `@copilotkit/react-ui` | Prebuilt chat components (`CopilotSidebar`, `CopilotPopup`, `CopilotChat`) |
| `@copilotkit/runtime` | Backend server endpoint — agent routing, auth, AG-UI middleware |
| `@ag-ui/client` | AG-UI protocol client (`HttpAgent`, `AbstractAgent`) |
| `@ag-ui/mcp-apps-middleware` | MCP server → UI rendering middleware |

### 2.2 Key Concepts Scanned

| Concept | What It Does | Relevance to Kynes MAP |
|---|---|---|
| **Prebuilt Components** | Drop-in `CopilotSidebar` / `CopilotPopup` / `CopilotChat` — streaming chat with tool calls, markdown, customizable slots | **HIGH** — Instant tenant copilot on every page |
| **Headless UI** | Full rendering control via hooks — `useAgent()`, `useCopilotKit()` | **HIGH** — We keep our existing shadcn/ui components intact |
| **Generative UI — Tool Rendering** | Custom React components shown when agent calls tools | **HIGH** — Render M-Pesa payment confirmations, agent workflow steps |
| **Generative UI — State Rendering** | Real-time UI reflecting agent state changes | **HIGH** — Live workflow progress, sub-agent status |
| **A2UI (Agent-to-UI)** | Declarative JSON schemas for agent → UI rendering | **MEDIUM** — Useful for dynamic agent outputs without custom code |
| **Frontend Tools** | `useFrontendTool()` — agent calls client-side functions | **HIGH** — Agent navigates dashboard, filters data, opens modals |
| **Shared State** | Two-way sync: agent reads app state, app reads agent state | **HIGH** — Agent sees current page, selected tenant, filters |
| **Programmatic Control** | `copilotkit.runAgent()`, `copilotkit.runTool()` from buttons/forms | **HIGH** — "Test Agent" button in AgentBuilder, "Retry Payment" actions |
| **Human-in-the-Loop (Interrupts)** | `useInterrupt()` — agent pauses for user input/approval | **CRITICAL** — Payment approvals, bulk operations, high-value actions |
| **AG-UI Protocol** | Event-based SSE standard — run lifecycle, tool calls, state deltas | **HIGH** — Foundation protocol for agent↔frontend communication |
| **Copilot Runtime** | Backend endpoint — auth, middleware, agent routing | **MEDIUM** — Needs adaptation for Cloudflare Workers edge runtime |
| **A2A Integration** | Google Agent-to-Agent protocol support | **HIGH** — Kynes MAP already uses A2A with LangoPay |
| **MCP Apps** | MCP servers expose tools with associated UI components | **MEDIUM** — Future marketplace integrations |
| **Authentication** | Token-based auth via `properties` prop + backend validation | **HIGH** — Maps to existing Cloudflare Access JWT auth |
| **Observability (Premium)** | Built-in tracing, debugging | **LOW** — We have our own observability via Cloudflare analytics |

### 2.3 Supported Agent Frameworks

CopilotKit supports 13+ agent frameworks. Relevant to Kynes MAP:

- **LangGraph** — Primary integration path (most mature, deepest features)
- **A2A Protocol** — Already used in Kynes MAP for LangoPay communication
- **Built-in Agent** — Zero-backend agent using `ExperimentalEmptyAdapter`
- **Microsoft Agent Framework**, **AWS Strands**, **Mastra** — Future options

---

## 3. Architecture Mapping

### 3.1 Current Architecture (Without CopilotKit)

```
┌─────────────────────┐     ┌─────────────────────────────────┐
│   React Admin UI    │     │   Cloudflare Worker (Hono)      │
│   (@kynes/ui)       │────▶│   ┌───────────────────────┐    │
│                     │REST │   │ Orchestrator DO        │    │
│  • 12 pages         │     │   │  ├─ SubAgent DOs       │    │
│  • Zustand stores   │     │   │  └─ Workers AI         │    │
│  • shadcn/ui        │     │   └───────────────────────┘    │
│  • Agent status     │     │   ┌───────────────────────┐    │
│    (polling-based)  │     │   │ A2A Client → LangoPay │    │
│                     │     │   └───────────────────────┘    │
└─────────────────────┘     └─────────────────────────────────┘
```

**Gap:** The admin portal displays agent status via polling. There is no streaming, no conversational interface, and no mechanism for agents to push UI updates or request human input.

### 3.2 Proposed Architecture (With CopilotKit)

```
┌──────────────────────────────────────────┐
│   React Admin UI + CopilotKit v2         │
│   (@kynes/ui)                            │
│                                          │
│  ┌─────────────────┐  ┌──────────────┐  │
│  │ Existing Pages  │  │ CopilotKit   │  │
│  │ (shadcn/ui)     │  │ Layer        │  │
│  │                 │  │              │  │
│  │ Dashboard       │  │ CopilotSide- │  │
│  │ AgentBuilder    │◄─│ bar/Popup    │  │
│  │ Payments        │  │              │  │
│  │ Subscribers     │  │ useAgent()   │  │
│  │ Analytics       │  │ useFrontend- │  │
│  │   ...           │  │ Tool()       │  │
│  │                 │  │ useInterrupt │  │
│  └────────┬────────┘  └──────┬───────┘  │
│           │                  │           │
│           │  AG-UI (SSE)     │           │
│           └──────────┬───────┘           │
└──────────────────────┼───────────────────┘
                       │
              ┌────────▼────────────┐
              │  Copilot Runtime    │
              │  (Edge Worker or    │
              │   separate service) │
              │                     │
              │  agents: {          │
              │    "default": →     │
              │      Orchestrator   │
              │    "langopay": →    │
              │      A2A Agent      │
              │  }                  │
              └────────┬────────────┘
                       │
          ┌────────────▼────────────────┐
          │  Cloudflare Worker + DOs    │
          │  (Orchestrator, SubAgents)  │
          │  + Workers AI               │
          │  + A2A → LangoPay          │
          └─────────────────────────────┘
```

---

## 4. Feature-by-Feature Fit Analysis

### 4.1 CopilotSidebar / CopilotPopup → **Tenant AI Copilot**

| Aspect | Detail |
|---|---|
| **What** | Drop-in persistent sidebar or popup chat that connects to the Orchestrator agent |
| **Kynes MAP use** | Every authenticated tenant gets an AI assistant: "What were my sales this week?", "Send payment reminders to overdue subscribers", "Show me the agent's last 10 actions" |
| **Implementation** | Wrap `<App>` with `<CopilotKit>` provider, add `<CopilotSidebar>` inside `<Shell>` layout. Register `"default"` agent pointing at Orchestrator |
| **Customization** | Use headless mode to match existing Tailwind/shadcn design system. Keep Kynes branding, colors, avatar |
| **Effort** | Low — ~50 lines of integration code |

### 4.2 Shared State → **Agent Context Awareness**

| Aspect | Detail |
|---|---|
| **What** | Two-way sync — agent reads app state (current page, selected tenant, date range), app renders agent state |
| **Kynes MAP use** | Agent knows user is on `/payments` with date filter "last 7 days" → tailors responses. Agent state (processing, waiting, error) reflected in `AgentStatusCard` component |
| **Implementation** | `useAgent({ agentId: "orchestrator" })` → `agent.state` provides real-time DO state. Frontend readables expose current route, selected tenant |
| **Effort** | Medium — replace polling in `use-tenant-data.ts` with reactive `agent.state` |

### 4.3 Frontend Tools → **Agent Controls the Dashboard**

| Aspect | Detail |
|---|---|
| **What** | Define client-side tools the agent can call: navigate, filter, open modals, highlight data |
| **Kynes MAP use** | User says "Show me John's payment history" → agent calls `navigateToSubscriber({ id: "sub_123" })` → React Router navigates to `/subscribers/sub_123`. User says "Export this month's data" → agent calls `downloadCsv({ range: "month" })` |
| **Implementation** | `useFrontendTool({ name: "navigateTo", handler: ({ path }) => navigate(path) })` in Shell. Per-page tools registered in each page component |
| **Effort** | Medium — define 8–12 tools across pages |

### 4.4 Tool Rendering → **Rich Agent Action Visualization**

| Aspect | Detail |
|---|---|
| **What** | Custom React components for how tool calls appear in the chat sidebar |
| **Kynes MAP use** | Agent initiates M-Pesa payment → chat shows `PaymentToolCard` with amount, recipient, status badge. Agent queries subscribers → chat shows mini data table |
| **Implementation** | `useRenderTool("initiate_payment", ({ args, result }) => <PaymentToolCard {...args} status={result?.status} />)` |
| **Effort** | Medium — design 5–8 tool render components |

### 4.5 State Rendering → **Live Workflow Progress**

| Aspect | Detail |
|---|---|
| **What** | Real-time UI reflecting agent's internal processing state |
| **Kynes MAP use** | Replace static `WorkflowTimeline` component with live-streaming state: "Analyzing payment patterns... 3/10 subscribers processed... Generating report..." |
| **Implementation** | `useAgent()` → `agent.state.workflow_step`, `agent.state.progress` rendered in existing `WorkflowTimeline` and `ActivityStream` components |
| **Effort** | Low — swap data source from REST polling to `agent.state` |

### 4.6 Human-in-the-Loop (Interrupts) → **Payment Approvals**

| Aspect | Detail |
|---|---|
| **What** | Agent pauses execution to get human approval/input via `useInterrupt()` |
| **Kynes MAP use** | **CRITICAL for payments.** Agent says "I want to send KES 50,000 to 15 subscribers. Approve?" → UI renders approval component → user approves → agent resumes. Also: "Subscriber X requested plan change. Confirm?" |
| **Implementation** | `useInterrupt({ render: ({ event, resolve }) => <ApprovalCard event={event} onApprove={() => resolve(true)} onReject={() => resolve(false)} /> })` |
| **Effort** | Medium — design approval UX, integrate with payment safeguards |

### 4.7 Programmatic Control → **Button-Triggered Agent Actions**

| Aspect | Detail |
|---|---|
| **What** | Trigger agent runs from UI buttons, forms, or events without going through chat |
| **Kynes MAP use** | AgentBuilder page "Test Agent" button → `copilotkit.runAgent("Test the current agent configuration")`. Payments page "Retry Failed" button → `copilotkit.runTool({ name: "retry_payment" })`. Dashboard "Morning Brief" → `copilotkit.runAgent("Generate my morning briefing")` |
| **Implementation** | `const { copilotkit } = useCopilotKit()` in relevant page components, wire to existing buttons |
| **Effort** | Low — ~5 lines per trigger point |

### 4.8 A2A Integration → **LangoPay Bridge**

| Aspect | Detail |
|---|---|
| **What** | CopilotKit supports A2A protocol natively — same protocol Kynes MAP uses for LangoPay |
| **Kynes MAP use** | The LangoPay payment agent already communicates via A2A. CopilotKit can render LangoPay agent actions directly in the admin UI with A2UI declarative components |
| **Implementation** | Register the LangoPay A2A endpoint as an agent in Copilot Runtime → chat can directly show payment processing status from LangoPay |
| **Effort** | Medium — A2A endpoint registration + A2UI schema definition |

### 4.9 MCP Apps → **Marketplace Integrations**

| Aspect | Detail |
|---|---|
| **What** | MCP servers expose tools with embedded UI — rendered in chat automatically |
| **Kynes MAP use** | Future: Partner integrations in the Marketplace page. An accounting MCP server could render invoice previews directly in chat. A risk-scoring MCP server could show fraud assessment UI |
| **Implementation** | Add `MCPAppsMiddleware` to runtime with partner MCP server URLs |
| **Effort** | Low per integration — middleware handles rendering automatically |

### 4.10 AG-UI Event Subscriptions → **Real-Time Monitoring**

| Aspect | Detail |
|---|---|
| **What** | Subscribe to granular agent events: run start/finish, tool calls, state snapshots, errors |
| **Kynes MAP use** | Dashboard `ActivityStream` component subscribes to AG-UI events for real-time feed. Analytics page can track agent tool usage patterns. Error events trigger toast notifications |
| **Implementation** | `agent.subscribe({ onToolCallEndEvent: ({ toolCallName }) => addToStream(toolCallName), onRunErrorEvent: ({ event }) => showToast(event) })` |
| **Effort** | Low — event subscription in existing components |

---

## 5. Integration Architecture

### 5.1 Option A: Copilot Runtime as Separate Edge Worker (Recommended)

```
@kynes/ui  ──AG-UI SSE──▶  copilot-runtime (CF Worker)  ──▶  @kynes/worker (Orchestrator DO)
                           ├── auth middleware
                           ├── A2UI middleware
                           └── agent routing
```

- **Pros:** Clean separation, CopilotKit runtime handles auth + middleware, independent scaling
- **Cons:** Additional Worker deployment, ~5ms added latency (edge-to-edge)
- **Implementation:** New `packages/copilot-runtime/` Worker using `@copilotkit/runtime` with `HttpAgent` pointing at the existing worker's AI endpoints

### 5.2 Option B: Copilot Runtime Embedded in Existing Worker

```
@kynes/ui  ──AG-UI SSE──▶  @kynes/worker (Hono)
                           ├── /api/copilotkit  (Copilot Runtime route)
                           ├── /webhooks        (existing)
                           ├── /admin           (existing)
                           └── DOs
```

- **Pros:** No new deployment, single Worker, zero added latency
- **Cons:** Couples CopilotKit runtime lifecycle to worker, `@copilotkit/runtime` may have Node.js dependencies incompatible with Workers runtime
- **Implementation:** Add Hono route mounting CopilotKit runtime, verify Workers runtime compatibility

### 5.3 Option C: Direct AG-UI Agent Connection (Dev-Only)

```
@kynes/ui  ──AG-UI SSE──▶  @kynes/worker (Orchestrator DO directly)
           agents__unsafe_dev_only
```

- **Pros:** Fastest to prototype, zero runtime setup
- **Cons:** Not production-safe, no auth/middleware, CopilotKit explicitly marks this as unsupported
- **Use:** Local development and prototyping only

**Recommendation:** Start with **Option C** for prototyping, graduate to **Option A** for production.

### 5.4 Authentication Flow

```
1. User authenticates via Cloudflare Access → JWT token
2. React app passes token via CopilotKit properties prop:
   <CopilotKit runtimeUrl="/api/copilotkit" properties={{ authorization: cfAccessToken }}>
3. Copilot Runtime validates JWT using existing auth/jwt.ts validation logic
4. Agent receives verified tenant context via configurable
```

This maps directly to the existing `auth/middleware.ts` and `auth/jwt.ts` modules in the worker.

---

## 6. Page-Level Integration Blueprint

### 6.1 Shell Layout (Global Copilot)

```tsx
// packages/ui/src/components/layout/Shell.tsx
import { CopilotKit } from "@copilotkit/react-core";
import { CopilotSidebar } from "@copilotkit/react-ui";
import "@copilotkit/react-core/v2/styles.css";

export function Shell() {
  return (
    <CopilotKit runtimeUrl="/api/copilotkit" properties={{ authorization: token }}>
      <div className="flex h-screen">
        <Sidebar />
        <main className="flex-1">
          <Header />
          <CopilotSidebar
            defaultOpen={false}
            labels={{ title: "Kynes AI", placeholder: "Ask your agent anything..." }}
          >
            <Outlet />
          </CopilotSidebar>
        </main>
      </div>
    </CopilotKit>
  );
}
```

### 6.2 Dashboard Page

| CopilotKit Feature | Integration |
|---|---|
| Shared State | Agent reads current dashboard date range, KPIs |
| State Rendering | `ActivityStream` powered by `agent.state.recent_actions` |
| Programmatic Control | "Morning Brief" button → `copilotkit.runAgent()` |
| AG-UI Subscriptions | Real-time event feed in `ActivityStream` |

### 6.3 AgentBuilder Page

| CopilotKit Feature | Integration |
|---|---|
| Programmatic Control | "Test Agent" → `copilotkit.runAgent("Test this agent config")` |
| Tool Rendering | Show test results as rich cards in chat |
| State Rendering | Agent training progress bar |

### 6.4 Payments Page

| CopilotKit Feature | Integration |
|---|---|
| Human-in-the-Loop | Payment approval interrupts with amount, recipient, risk score |
| Tool Rendering | M-Pesa STK push status card |
| Frontend Tools | Agent can filter payments, export CSV |
| A2A Integration | LangoPay payment agent status rendered via A2UI |

### 6.5 Subscribers Page

| CopilotKit Feature | Integration |
|---|---|
| Frontend Tools | Agent navigates to specific subscriber, applies filters |
| Tool Rendering | Subscriber lookup results as cards |
| Shared State | Agent aware of current subscriber selection |

### 6.6 Analytics Page

| CopilotKit Feature | Integration |
|---|---|
| Shared State | Agent reads current chart, date range, metric selection |
| Programmatic Control | "Explain this chart" → agent analyzes visible data |
| Tool Rendering | Agent-generated insights rendered as annotation cards |

---

## 7. Implementation Plan

### Phase 1: Foundation (Week 1–2)

1. **Install packages:**
   ```
   npm install @copilotkit/react-core @copilotkit/react-ui @ag-ui/client
   ```
2. **Wrap `<Shell>` with `<CopilotKit>` provider**
3. **Add `<CopilotSidebar>` to layout** (dev mode with `agents__unsafe_dev_only`)
4. **Create basic AG-UI SSE endpoint** on the worker for the Orchestrator DO
5. **Validate streaming chat works** with Orchestrator

### Phase 2: Agent Context (Week 3)

1. **Wire `useAgent()` for shared state** — replace polling in `use-tenant-data.ts`
2. **Register 4 frontend tools:** navigateTo, filterTable, exportData, showModal
3. **Replace `ActivityStream` data source** with AG-UI event subscriptions

### Phase 3: Generative UI (Week 4–5)

1. **Build 5 tool render components:** PaymentCard, SubscriberCard, AgentTestResult, WorkflowStep, AlertCard
2. **Wire `useInterrupt()` for payment approvals** — approval/rejection UI
3. **Add programmatic triggers** — "Test Agent", "Morning Brief", "Retry Payment"

### Phase 4: A2A + Production (Week 6)

1. **Deploy Copilot Runtime** (Option A — separate edge Worker)
2. **Register LangoPay A2A agent** in runtime
3. **Enable A2UI middleware** for declarative agent UI rendering
4. **Integrate authentication** — Cloudflare Access JWT → CopilotKit properties
5. **Production hardening** — error boundaries, rate limits, observability

---

## 8. Risks and Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| `@copilotkit/runtime` may not run on Cloudflare Workers edge runtime (Node.js APIs) | **HIGH** | Option A: Deploy runtime on a lightweight Node.js service (Fly.io / CF Pages Function). Option B: Use direct AG-UI agent connection with custom auth |
| CopilotKit v2 is new — API churn risk | **MEDIUM** | Pin exact versions, wrap hooks in project-local abstractions (`useKynesAgent`) |
| AG-UI SSE may conflict with Cloudflare WebSocket-based Worker communication | **LOW** | AG-UI uses standard HTTP SSE — fully supported on Workers |
| Bundle size increase (~50KB gzipped for `react-core` + `react-ui`) | **LOW** | Already lazy-loading pages. CopilotKit components load only when sidebar opens |
| Premium features (threads, observability) require Copilot Cloud | **LOW** | We have existing observability. Threads can be built on D1 if needed |
| HITL interrupts could block payment flows if user doesn't respond | **MEDIUM** | Implement timeout auto-reject (configurable per tenant), fallback to manual queue |

---

## 9. Decision — Build vs. Integrate

### What CopilotKit Gives Us (vs. Building from Scratch)

| Capability | Build from scratch | With CopilotKit |
|---|---|---|
| Streaming chat UI | ~2 weeks (SSE parsing, message rendering, scroll management) | ~2 hours (drop-in `CopilotSidebar`) |
| Agent state sync | ~1 week (WebSocket/polling, state reconciliation) | ~30 min (`useAgent()` → `agent.state`) |
| Tool call visualization | ~1 week (custom protocol, component mapping) | ~2 days (`useRenderTool()` per tool) |
| Human-in-the-loop | ~1 week (interrupt protocol, UI rendering, resume logic) | ~1 day (`useInterrupt()`) |
| A2A protocol bridge | Already built (basic) | Enhanced with CopilotKit's A2UI rendering |
| Frontend tools | ~3 days (tool registry, invocation protocol) | ~2 hours (`useFrontendTool()`) |
| Multi-agent routing | ~1 week (discovery, routing, state isolation) | Built into Copilot Runtime |

**Total estimated savings:** ~6 weeks of frontend agent infrastructure → replaced by CopilotKit integration in ~4–6 weeks (including custom UI, testing, and production hardening).

### Recommendation

**Integrate CopilotKit.** The library is purpose-built for exactly what Kynes MAP needs — connecting AI agents to React admin UIs with rich generative UI, HITL, and shared state. The AG-UI protocol is an open standard (not vendor lock-in), and CopilotKit's A2A support aligns perfectly with the existing LangoPay integration pattern.

The main technical risk (Workers runtime compatibility for Copilot Runtime) is mitigated by deploying the runtime as a separate lightweight service, which is architecturally cleaner anyway.

---

*End of CopilotKit Integration Analysis*
