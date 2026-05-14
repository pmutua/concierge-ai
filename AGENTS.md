# Concierge AI — Smart Hotel Assistant Platform

## Purpose

This repository is optimized for AI-assisted development using Codex and similar agents. Agents must follow structured workflows, minimize unnecessary changes, and produce production-quality code.

---

## Agent Priority Order

1. User instructions (direct prompts override everything)
2. This file (AGENTS.md)
3. Existing codebase patterns
4. `.codex/rules/project.rules` (safety guardrails)

---

## Core Principles

- Prefer clarity over cleverness
- Make minimal, focused changes — only modify what's necessary
- Reuse existing patterns (check codebase before inventing new ones)
- Avoid introducing new dependencies unless necessary
- Fail fast — validate at boundaries, not deep in call stacks
- One responsibility per function/module

---

## Agent Workflow (STRICT)

### Before Coding

1. Understand the task fully — read the user's request twice
2. Scan relevant files — use explorer or search before editing
3. Identify dependencies and constraints — check types, imports, tests
4. Check if similar code already exists — reuse, don't reinvent

### During Coding

- Only modify relevant files
- Keep changes small and atomic (< 40 lines per function)
- Maintain consistency with existing code style
- Never leave TODO/FIXME without an issue reference
- Never commit dead code or commented-out code

### After Coding

1. Run `npx prettier --write` on all changed files — formatting MUST pass
2. Run `npm run typecheck --workspace=@concierge/worker` — must exit 0
3. Run `npm run typecheck --workspace=@concierge/ui` — must exit 0
4. Run `npm test --workspace=@concierge/worker` — all 112+ tests must pass
5. Verify no regressions in related files
6. Ensure code is readable by a new developer without asking questions

---

## Safety (ENFORCED)

- `NEVER` expose secrets, credentials, or API keys in code
- `NEVER` commit `.env` files, build artifacts, or `node_modules`
- `NEVER` modify unrelated files
- `NEVER` run destructive commands (`git push --force`, `rm -rf /`, `git reset --hard`)
- `NEVER` store or log M-Pesa PINs or user credentials
- `NEVER` use raw SQL interpolation — always parameterized queries
- `ALWAYS` use `WHERE tenant_id = ?` in database queries
- `ALWAYS` verify webhook signatures before processing

---

## Pull Request Rules

- Keep PRs small and focused (single responsibility)
- Include in every PR description:
  - **What changed** — brief summary
  - **Why it changed** — motivation/issue reference
  - **How to test** — steps or commands to verify
  - **What this demonstrates** — Codex capability showcased (for competition)
- Each commit must compile cleanly (no broken intermediate states)
- Rebase onto main before merge (linear history)

---

## Project Overview

AI-powered hotel concierge for East African SMEs. Handles room bookings, M-Pesa payments, guest queries via WhatsApp, Telegram, and web chat.

**Stack:** Cloudflare Workers + Hono, D1 (SQLite), KV, R2, Workers AI (Llama 3.1 8B), Durable Objects.

**Monorepo packages:**

- `packages/worker` — Backend: Cloudflare Worker + Durable Objects (Hono router)
- `packages/ui` — Hotel owner dashboard: React + Vite + Tailwind CSS 4 (18-page SPA)
- `packages/event-bridge` — SSE event bridge: pushes real-time events to the dashboard
- `packages/admin` — Admin panel (Next.js, internal tooling)
- `packages/hq` — Reserved for future HQ dashboard; currently empty

---

## Setup & Commands

```bash
npm ci                              # Install all dependencies
npm test                            # Run all tests (112+ tests, 16 files)
npm run typecheck                   # Type check all packages
npm run test --workspace=@concierge/worker  # Worker tests only
npm run typecheck --workspace=@concierge/worker  # Worker typecheck only
npm run typecheck --workspace=@concierge/ui      # UI typecheck only
git config core.hooksPath .githooks # Activate AI attribution hook
```

---

## Verification (MUST run after every change)

After completing any task, you MUST run these checks and confirm they pass:

1. `npx prettier --write` on all changed files — CI will reject unformatted code
2. `npm run typecheck --workspace=@concierge/worker` — must exit 0
3. `npm run typecheck --workspace=@concierge/ui` — must exit 0
4. `npm test --workspace=@concierge/worker` — all 112 tests must pass

If any check fails, fix the issue before committing.

---

## Testing (ENFORCED)

- All new features MUST include at least one test
- Do not break existing tests — if a test fails after your change, fix it
- Test names describe behavior: `"returns 404 when booking does not exist"`
- Each test is independent — no shared mutable state between tests
- Use realistic test data with Kenyan context (`ten_hotel_01`, `+254700000000`, KES amounts)
- Aim for ≥ 80% coverage on new code paths
- Framework: Vitest + `@cloudflare/vitest-pool-workers` (tests run in miniflare)

---

## Architecture

```
Guest (WhatsApp/Telegram/Web)
  → Cloudflare Worker (Hono router)
  → DomainOrchestratorDO (conversation state + intent routing)
  → Workers AI (Llama 3.1 8B) → response
  → M-Pesa STK Push (via LangoPay A2A) for payments
  → Daraja Callback → update DB + resume workflow + emit audit_log → SSE

Reconciliation Loop (*/5 * * * *):
  → Fetch unreconciled completed payments
  → Match to orders by tenant + amount + ±10min window
  → Flag unmatched → reconciliation_disputes → owner resolves via dashboard
```

**Durable Objects:**

- `DomainOrchestratorDO` — 1 per hotel×guest, manages conversation state
- `WorkflowSubAgentDO` — multi-step workflows (booking, payment), syncs state to D1
- `ConciergeInternalAgentDO` — internal operations agent (company-plane)

**Cron Triggers:**

- `0 3 * * *` — Daily reminder engine
- `*/5 * * * *` — Autonomous payment reconciliation agent

---

## Hotel Domain (ONLY domain — do NOT add others)

**Intents:** `check_availability`, `get_price`, `make_booking`, `pay_deposit`, `confirm_booking`, `check_in_query`, `checkout_query`, `amenities_query`, `cancellation_query`, `special_request`, `request_airport_pickup`, `complaint`, `payment_confirm/cancel`, `talk_to_human`, `help`, `greeting`

**Flow:** greeting → detect_context → identify_need → classify_guest → present_options → refine → add_ons → lead_capture → confirm

**Concierge Conversation Rules:**

- ONE question per turn (never stack)
- MAX 3 room options at a time
- Progressive lead capture (score ≥ 5 to start, ≥ 10 for conversion CTA)
- Context detection: occasion, group size, returning guest, urgency, budget tier
- Room classification: Solo→Standard, 2→Double/Deluxe, 3-4→Suite, 5+→events team

---

## Key Files

| Area                  | Path                                                        |
| --------------------- | ----------------------------------------------------------- |
| Task spec (Codex)     | `CAPSTONE_SPEC.md`                                          |
| Worker entry          | `packages/worker/src/index.ts`                              |
| Domain config         | `packages/worker/src/config/domains.ts`                     |
| Orchestrator DO       | `packages/worker/src/orchestrator/do.ts`                    |
| Sub-Agent DO          | `packages/worker/src/sub-agents/do.ts`                      |
| Internal Agent DO     | `packages/worker/src/internal/do.ts`                        |
| Admin routes          | `packages/worker/src/routes/admin.ts`                       |
| Chat routes           | `packages/worker/src/routes/chat.ts`                        |
| Webhook routes        | `packages/worker/src/routes/webhooks.ts`                    |
| A2A routes            | `packages/worker/src/routes/a2a.ts`                         |
| Daraja routes         | `packages/worker/src/routes/daraja.ts`                      |
| MCP routes            | `packages/worker/src/routes/mcp.ts`                         |
| Onboarding routes     | `packages/worker/src/routes/onboarding.ts`                  |
| Concierge prompt      | `packages/worker/src/features/concierge-prompt.ts`          |
| M-Pesa tracker        | `packages/worker/src/features/mpesa-tracker.ts`             |
| Swahili NLU           | `packages/worker/src/features/swahili-intent.ts`            |
| RAG retriever         | `packages/worker/src/features/rag-retriever.ts`             |
| Receipt generator     | `packages/worker/src/features/receipt-generator.ts`         |
| Lead qualifier        | `packages/worker/src/features/lead-qualifier.ts`            |
| KB connector          | `packages/worker/src/features/kb-connector.ts`              |
| Churn detector        | `packages/worker/src/features/churn-detector.ts`            |
| Catalogue             | `packages/worker/src/features/catalogue.ts`                 |
| Chama tracker         | `packages/worker/src/features/chama-tracker.ts`             |
| Invoice workflow      | `packages/worker/src/features/invoice-workflow.ts`          |
| Reminder engine       | `packages/worker/src/features/reminder-engine.ts`           |
| Reconciliation agent  | `packages/worker/src/features/reconciliation-agent.ts`      |
| KYC lite              | `packages/worker/src/features/kyc-lite.ts`                  |
| LangoPay A2A client   | `packages/worker/src/langopay/a2a-client.ts`                |
| Fraud engine          | `packages/worker/src/langopay/fraud-engine.ts`              |
| KYC gate              | `packages/worker/src/langopay/kyc-gate.ts`                  |
| Payment orchestrator  | `packages/worker/src/langopay/payment-orchestrator.ts`      |
| Daraja client         | `packages/worker/src/langopay/daraja-client.ts`             |
| Paystack billing      | `packages/worker/src/langopay/paystack-client.ts`           |
| LangoPay types        | `packages/worker/src/langopay/types.ts`                     |
| Security events       | `packages/worker/src/shared/security-events.ts`             |
| Permissions & RBAC    | `packages/worker/src/shared/types/permissions.ts`           |
| CF Access auth        | `packages/worker/src/ingress/middleware/auth.ts`            |
| A2A auth              | `packages/worker/src/ingress/middleware/a2a-auth.ts`        |
| Permission middleware | `packages/worker/src/ingress/middleware/permissions.ts`     |
| Rate limiter          | `packages/worker/src/ingress/middleware/rate-limit.ts`      |
| Tenant resolver       | `packages/worker/src/ingress/middleware/tenant-resolver.ts` |
| Channel adapters      | `packages/worker/src/ingress/channel-adapters/`             |
| Queue handler         | `packages/worker/src/queue/handler.ts`                      |
| Shared types          | `packages/worker/src/shared/types/`                         |
| Shared utils          | `packages/worker/src/shared/utils/`                         |
| Tests directory       | `packages/worker/src/__tests__/`                            |
| UI entry              | `packages/ui/src/App.tsx`                                   |
| UI API client         | `packages/ui/src/api/client.ts`                             |
| UI types              | `packages/ui/src/lib/types.ts`                              |
| UI env vars           | `packages/ui/src/env.d.ts`                                  |
| UI pages              | `packages/ui/src/pages/`                                    |
| Landing page          | `packages/ui/src/pages/Landing.tsx`                         |
| Hotel Demo page       | `packages/ui/src/pages/HotelDemo.tsx`                       |
| Login page            | `packages/ui/src/pages/Login.tsx`                           |
| Onboarding page       | `packages/ui/src/pages/Onboarding.tsx`                      |
| Dashboard page        | `packages/ui/src/pages/Dashboard.tsx`                       |
| Agent Chat page       | `packages/ui/src/pages/AgentChat.tsx`                       |
| Workflows page        | `packages/ui/src/pages/Workflows.tsx`                       |
| Approvals page        | `packages/ui/src/pages/Approvals.tsx`                       |
| Conversations page    | `packages/ui/src/pages/Conversations.tsx`                   |
| Customers page        | `packages/ui/src/pages/Customers.tsx`                       |
| Live Activity         | `packages/ui/src/pages/LiveActivity.tsx`                    |
| Payments page         | `packages/ui/src/pages/Payments.tsx`                        |
| Knowledge Base        | `packages/ui/src/pages/KnowledgeBase.tsx`                   |
| Channels page         | `packages/ui/src/pages/Channels.tsx`                        |
| Leads page            | `packages/ui/src/pages/Leads.tsx`                           |
| Analytics page        | `packages/ui/src/pages/Analytics.tsx`                       |
| Billing page          | `packages/ui/src/pages/Billing.tsx`                         |
| Settings page         | `packages/ui/src/pages/Settings.tsx`                        |
| App Shell             | `packages/ui/src/components/layout/Shell.tsx`               |
| SSE hook              | `packages/ui/src/hooks/use-sse.ts`                          |
| Auth store            | `packages/ui/src/stores/auth.ts`                            |
| Tenant store          | `packages/ui/src/stores/tenant.ts`                          |
| Toast system          | `packages/ui/src/components/ui/toast.tsx`                   |
| Event Bridge          | `packages/event-bridge/src/index.ts`                        |
| Infra main            | `infra/main.tf`                                             |
| Infra variables       | `infra/variables.tf`                                        |
| Infra outputs         | `infra/outputs.tf`                                          |
| Inject script         | `infra/scripts/inject-tf-outputs.sh`                        |
| Secrets bootstrap     | `infra/scripts/seed-secrets.sh`                             |
| CI workflow           | `.github/workflows/ci.yml`                                  |
| Infra workflow        | `.github/workflows/infrastructure.yml`                      |
| Netlify SPA routing   | `packages/ui/public/_redirects`                             |
| AI attribution hook   | `.githooks/prepare-commit-msg`                              |

---

## Multi-Agent Workflow (How to Use)

This project has 5 custom Codex subagents in `.codex/agents/`. Use them by asking Codex to spawn them.

### Available Agents

| Agent             | What it does                                                                        | When to use                                                           |
| ----------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `reviewer`        | Reviews code for bugs, security, missing tests                                      | After implementing a feature, before committing                       |
| `test_writer`     | Writes Vitest tests following project patterns                                      | After implementing a feature that needs tests                         |
| `explorer`        | Reads codebase to find files, trace flows, gather context                           | Before starting a new feature (to understand existing code)           |
| `docs_researcher` | Fetches up-to-date library docs via MCP (Hono, CF Workers, Vitest, React, Tailwind) | When you need to verify an API, check correct usage, or find examples |
| `gitops`          | Manages safe git workflows, commits, PR readiness, and CI/CD troubleshooting        | Before committing, opening PRs, or changing CI/CD workflows           |

### Task Specification (CAPSTONE_SPEC.md)

All project tasks are defined in `CAPSTONE_SPEC.md` at the repository root. Each task has:

- **ID** — Priority-Task number (P0-T1 through P3-T5)
- **Status** — ✅ Done | ⏳ Partial | 🔲 Not Started
- **Goal, Input, Output, Constraints, Verification, Demo**

Agents are configured to consult CAPSTONE_SPEC.md when relevant:

- `explorer` cross-references tasks when gathering context
- `reviewer` verifies changes meet task Output and Constraints
- `test_writer` uses task Verification and Constraints for test design
- `stop_verify.py` hook reminds to check task-specific verification

### Example Prompts (copy-paste these into Codex)

**Execute a CAPSTONE_SPEC task:**

```
Implement task P0-T3 from CAPSTONE_SPEC.md
```

**Execute a priority level:**

```
Implement all remaining P2 tasks from CAPSTONE_SPEC.md
```

**Single agent:**

```
Spawn the reviewer agent to review my changes in packages/worker/src/features/
```

**Single agent (tests):**

```
Use the test_writer agent to add tests for the receipt-generator feature
```

**Multi-agent parallel review (competition showcase):**

```
I want a thorough review of the current changes. Spawn one agent per concern:
1. Security issues (reviewer)
2. Missing test coverage (test_writer)
3. Architecture alignment (explorer)
```

**Exploration before coding:**

```
Use the explorer agent to find how M-Pesa STK push flows from webhook to database
```

**Documentation lookup:**

```
Use the docs_researcher agent to verify the correct D1 batch API for Workers
```

**Git workflow and CI/CD:**

```
Use the gitops agent to prepare a safe commit and PR description for the current changes
```

### MCP Servers (configured in `.codex/config.toml`)

Codex has access to these external tool servers for up-to-date context:

| Server                     | What it provides                                                          | Auth                                   |
| -------------------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| `context7`                 | Library docs: Hono, Vitest, React, Tailwind, Zod, Zustand, D1, KV, R2, DO | Free (optional API key)                |
| `cloudflare-bindings`      | Build with D1, KV, R2, AI, Queues, DO primitives                          | OAuth (`codex mcp login`)              |
| `cloudflare-docs`          | Cloudflare developer documentation reference                              | OAuth (`codex mcp login`)              |
| `cloudflare-observability` | Debug logs, analytics (disabled by default)                               | OAuth (`codex mcp login`)              |
| `github`                   | PR management, issues, code search                                        | `GITHUB_PERSONAL_ACCESS_TOKEN` env var |
| `paystack`                 | Full Paystack API: transactions, customers, subscriptions, transfers      | `PAYSTACK_TEST_SECRET_KEY` env var     |

### Quality Gate (Automatic)

A Stop hook (`.codex/hooks/stop_verify.py`) automatically reminds Codex to run verification before finishing any task:

1. `npm run typecheck --workspace=@concierge/worker`
2. `npm run typecheck --workspace=@concierge/ui`
3. `npm test --workspace=@concierge/worker`

You don't need to do anything — this fires automatically when Codex tries to stop.

### Rules (Automatic)

`.codex/rules/project.rules` blocks dangerous commands (`git push --force`, `git reset --hard`, `rm -rf /`) and auto-allows safe ones (`npm`, `git`, `npx wrangler`).

---

## Impact Statement

**Who benefits:** Mary, 35, runs a 12-room guesthouse in Nairobi Westlands with 3 staff. She loses ~40% of booking inquiries because guests message on WhatsApp at midnight and get no reply until morning. By then, the guest booked somewhere else.

**Impact theme:** Financial inclusion — enabling small hospitality businesses to compete with hotel chains by automating booking + payment collection in local languages via local payment rails.

**Measurable outcomes:**

- Booking abandonment: 40% → <10% (AI replies in <2 seconds, 24/7)
- Manual reply time saved: ~4 hours/day per hotel owner
- Payment friction: 6 steps → 4 steps (M-Pesa STK push vs manual paybill)
- Revenue recovery: KES 15,000–30,000/month in captured bookings that would have been lost

**Market:** 12,000+ registered hotels/guesthouses in Kenya (Tourism Regulatory Authority). 90%+ use WhatsApp for guest communication. 97% of mobile money transactions use M-Pesa.

---

## Demo Scenarios (prioritize tasks that strengthen these flows)

1. **Telegram Booking** — Guest: "Habari, niko na budget ya 5k kwa usiku moja" → AI detects budget tier + Swahili → offers max 3 rooms → guest picks → M-Pesa STK push or Paystack card → receipt
2. **Concierge Conversation Flow** — AI asks ONE question at a time, detects context (group size, occasion, urgency), classifies guest to room tier, progressive lead capture at score ≥ 5
3. **Swahili/Sheng NLU** — "Si mkubwa, mko na room ya 2 pax na breakfast?" → detects group=2, intent=check_availability, language=mixed
4. **Dashboard Live Update** — Booking completes → dashboard shows conversation + payment in real-time via SSE
5. **Knowledge Base RAG** — "What time is checkout?" → AI retrieves from uploaded policy doc
6. **Agent Chat** — Hotel owner talks directly to Concierge AI, sees tool calls (availability check, payment) rendered inline
7. **Workflow Visualization** — Owner sees active workflows fetched from backend with Load More pagination, search, filters, compact rows with step progress bars
8. **Human-in-the-Loop Approvals** — AI escalates large payment (> KES 15,000) → owner sees risk badge + AI recommendation → approves/rejects via API call from scalable queue
9. **Guest Web Chat** — Visitor lands on marketing page → floating chat widget → books room without login → identifies by phone number for M-Pesa
10. **Paystack Billing** — Owner selects plan → Paystack inline popup collects card/M-Pesa → webhook confirms → plan upgraded instantly
11. **Autonomous Reconciliation** — Cron runs every 5 min → matches completed M-Pesa payments to bookings by tenant+amount+time window → flags unmatched as disputes → owner resolves via dashboard

---

## Showcase Rules (MUST follow for every change)

This project is for a live demo competition. Every change MUST:

1. **Be demo-ready** — Produce visible, testable results showable in 5 minutes
2. **Be snippet-friendly** — Functions < 40 lines. One-line comment at top of each new function
3. **Be anonymized** — NEVER real names/emails/phones/keys. Use: `+254700000000`, `guest@example.test`, `ten_hotel_01`
4. **Be safe** — No credential logging, no data exfiltration. Secrets via env vars only
5. **Be East African** — KES currency, M-Pesa payments, Swahili/Sheng phrases, Nairobi context
6. **Tell a story** — Each PR description MUST include "What this demonstrates" explaining what Codex capability was used
7. **Be entertaining** — Swahili greetings, Kenyan slang in test names, humorous but respectful hotel scenarios

---

## Commit Message Format

Follow [Conventional Commits](https://www.conventionalcommits.org/) strictly:

```
<type>(<scope>): <short imperative description>

<body — explain WHY, not WHAT>

What this demonstrates:
- <What Codex capability was showcased>

Test: <verification command>
```

**Types:** `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`, `ci`
**Scopes:** `booking`, `mpesa`, `chat`, `nlu`, `rag`, `dashboard`, `auth`, `db`, `webhook`, `receipt`

Rules:

- Subject line ≤ 72 chars, imperative mood ("add", not "added")
- Body wraps at 80 chars
- Reference issue numbers if applicable: `Closes #12`
- Breaking changes: add `!` after type — `feat(api)!: rename endpoint`

---

## AI Attribution Policy

When AI tools meaningfully contribute to a change, include the correct trailer:

| Tool    | Trailer                                         |
| ------- | ----------------------------------------------- |
| Codex   | `Co-Authored-By: codex <codex@openai.com>`      |
| Claude  | `Co-Authored-By: claude <claude@anthropic.com>` |
| Copilot | `Co-Authored-By: copilot <copilot@github.com>`  |

**When to attribute:**

- Large feature generated by AI → attribute
- Refactor suggested/written by AI → attribute
- Bug fix substantially authored by AI → attribute

**When NOT to attribute:**

- Simple autocomplete (Copilot tab-complete) → skip
- Trivial changes you would have written identically → skip
- No meaningful AI assistance → do NOT add the trailer

> Attribution should mean: "AI meaningfully contributed to this change."
> If every commit has it, it loses credibility.

---

## Git Workflow

- Work on feature branches: `feat/<short-name>`, `fix/<short-name>`, `test/<short-name>`
- Each branch = ONE focused change (single responsibility)
- Commits must be atomic — one logical change per commit, compiles cleanly at every commit
- Rebase onto main before PR (linear history)
- Never commit dead code, commented-out code, or TODO without an issue reference
- Never commit secrets, `.env` files, or build artifacts
- AI attribution hook: `git config core.hooksPath .githooks` (`.githooks/prepare-commit-msg` prompts per commit)
- CI Prettier checks are changed-file scoped; do not reformat unrelated files unless the task is a dedicated formatting cleanup
- Terraform PR validation may run without R2 backend credentials; full plan/apply requires configured secrets and production approval

---

## Software Engineering Standards

### Design Principles

- **KISS** — Simplest solution that works. No premature abstraction
- **YAGNI** — Don't build it until you need it
- **DRY** — Extract only after 3+ repetitions (Rule of Three)
- **Single Responsibility** — Each function/module does one thing well
- **Fail Fast** — Validate inputs at boundaries, not deep in call stacks
- **Defense in Depth** — Tenant isolation at DB + route + DO level

### Code Quality Gates

Before ANY code is committed, it must pass:

1. **Type safety** — `tsc --noEmit` (zero errors)
2. **Tests** — All existing tests pass + new tests for new code
3. **No regressions** — Existing functionality unchanged unless intentionally modified
4. **Security** — No SQL injection, no credential exposure, no XSS vectors
5. **Readability** — A new developer can understand the function without asking questions

### Testing Standards

- Unit tests for pure functions and utilities
- Integration tests for API routes (test real D1 + KV bindings via miniflare)
- Each test is independent — no shared mutable state between tests
- Test names describe behavior: `"returns 404 when booking does not exist"`
- Use realistic test data with Kenyan context
- Aim for ≥ 80% coverage on new code paths

### Error Handling

- Use typed error returns, not thrown exceptions (where possible)
- Log errors with `correlationId` + `tenantId` for traceability
- Return user-friendly messages to API consumers (never expose stack traces)
- Distinguish between 4xx (client error) and 5xx (server error) correctly

### Performance

- N+1 queries are forbidden — batch or join
- KV cache for hot paths (tenant config, session data)
- Keep Durable Object alarm handlers < 30s
- No synchronous blocking in request handlers

---

## Critical Rules

- `NEVER` omit `WHERE tenant_id = ?` in database queries
- `NEVER` store or log M-Pesa credentials outside Wrangler secrets
- `NEVER` request or store a user's M-Pesa PIN
- `NEVER` add features for domains other than `hotel`
- `ALWAYS` verify webhook signatures before processing messages
- `ALWAYS` inject `correlationId` on every request
- `ALWAYS` use parameterized queries (no raw SQL interpolation)
- `ALWAYS` write at least one test for new features
- `ALWAYS` keep functions under 40 lines

---

## Code Style

- TypeScript strict mode
- Hono.js for HTTP routing (worker)
- React 18 + Vite + Tailwind CSS 4 (UI — single SPA with 18 pages)
- Zustand for state management (auth, tenant stores)
- Radix UI + shadcn/ui component library
- Structured logging with `correlationId` and `tenantId`
- All SQL via helper functions (parameterized, never raw)
- Thin route handlers — business logic in DOs and feature modules
- One-line comment on every exported function
- Test data: `ten_hotel_01`, `sub_guest_01`, `+254700000000`, KES amounts

---

## Environment

- **Runtime:** Cloudflare Workers (Node-compatible, V8 isolate)
- **Node:** 22 | **npm:** 10.8.2 | **Monorepo:** Turborepo
- **Database:** D1 (SQLite), 16 migration files, 51 tables
- **Storage:** KV (cache/sessions), R2 (documents)
- **Infrastructure:** Terraform 1.9 + Cloudflare provider ~5.0 (state in R2)
- **CI/CD:** GitHub Actions (ci.yml + infrastructure.yml)
- **Frontend deploy:** Netlify (UI, Admin); HQ package is reserved but not implemented
- **Deployed:** `https://concierge-ai.pmutua.workers.dev`
- **Test framework:** Vitest + @cloudflare/vitest-pool-workers

---

## UI Architecture & Patterns

### Environment Variables (packages/ui/.env)

```env
VITE_API_URL=https://concierge-ai.pmutua.workers.dev   # Worker base URL
VITE_EVENT_BRIDGE_URL=https://event-bridge.pmutua.workers.dev  # SSE endpoint
VITE_EVENT_BRIDGE_TOKEN=<optional-auth-token>           # Event bridge auth
```

### Key Patterns

| Pattern                             | Location                 | Notes                                                                                                  |
| ----------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------ |
| **API client with session timeout** | `src/api/client.ts`      | Centralized `API_BASE` from `VITE_API_URL`, auto-logout on 401                                         |
| **SSE with auto-reconnect**         | `src/hooks/use-sse.ts`   | Exponential backoff (5s → 30s max), retry counter triggers re-connect                                  |
| **Debounced search**                | `KnowledgeBase.tsx`      | 400ms debounce via `useEffect` + `setTimeout` pattern                                                  |
| **Client-side file validation**     | `KnowledgeBase.tsx`      | Extension + size (10MB) + empty check before upload                                                    |
| **Toast feedback on all mutations** | All pages                | `useToast()` from `@/components/ui/toast` — always show success/error                                  |
| **Auth guard + redirect**           | `Login.tsx`, `Shell.tsx` | Authenticated → `/dashboard` redirect; Unauthenticated → `/` (landing); Shell validates token on mount |
| **Cursor-based pagination**         | KB, Payments, Approvals  | `cursorStack` for back navigation, `nextCursor` for forward                                            |
| **Streaming chat**                  | `AgentChat.tsx`          | Uses `CHAT_BASE` (from `VITE_API_URL`), SSE text-delta + tool-call events                              |
| **Reconciliation disputes**         | `Payments.tsx`           | `ReconciliationSection` component — Match/Write Off actions                                            |
| **Loading skeletons**               | Dashboard, Analytics, KB | Shimmer placeholders instead of spinner text                                                           |

### UI Rules

- `ALWAYS` use `useToast()` for user-visible feedback on async operations
- `ALWAYS` validate files client-side before upload (extension, size, empty)
- `ALWAYS` debounce search inputs that trigger API calls (≥ 300ms)
- `ALWAYS` add `aria-label` to icon-only buttons
- `ALWAYS` use `API_BASE` / `CHAT_BASE` — never hardcode `/api/...` paths
- `NEVER` use inline styles for static values (use Tailwind); only for dynamic values
- `NEVER` leave error handlers as only `console.error` — always toast the user

---

## Notes

This file is intentionally structured for maximum AI agent performance and accuracy. Keep sections concise — agents perform best with clear constraints, not lengthy prose. Update this file whenever patterns, rules, or architecture change.
