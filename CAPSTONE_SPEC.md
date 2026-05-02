# Capstone spec — Concierge AI

## Problem Statement

Small hospitality businesses (12,000+ hotels/guesthouses in Kenya) lose ~40% of booking inquiries because guests message on WhatsApp/Telegram at midnight and get no reply until morning. By then, the guest booked somewhere else. Concierge AI is an autonomous hotel booking and guest support platform that replies in <2 seconds, 24/7, in Swahili/English, and collects payment via M-Pesa STK Push — enabling SME hoteliers to compete with chains without hiring night staff. Built for the East African hospitality market where 97% of mobile money runs on M-Pesa.

## What Success Looks Like (Acceptance Criteria)

- [ ] Guest sends "Habari, niko na budget ya 5k kwa usiku moja" on Telegram → AI detects Swahili + budget tier → offers ≤3 rooms → M-Pesa STK push → receipt in <60s total
- [ ] Hotel owner dashboard updates in real-time via SSE when a booking completes (no refresh needed)
- [ ] Payment reconciliation cron matches M-Pesa callbacks to bookings within ±10min window, flags unmatched as disputes
- [ ] All admin endpoints enforce tenant isolation (WHERE tenant_id = ?) — proven by 112+ passing tests
- [ ] Owner approves/rejects payments >KES 15,000 via human-in-the-loop approval queue with AI risk recommendation
- [ ] Knowledge Base RAG answers "What time is checkout?" from uploaded hotel policy documents

## Architecture Sketch

- **Cloudflare Workers + Hono**: HTTP router, Durable Objects for conversation + workflow state
- **D1 (SQLite)**: 51 tables, tenant-isolated, 16 migration files
- **Workers AI (Llama 3.1 8B Instruct)**: Intent classification, Swahili NLU, concierge responses
- **M-Pesa via Daraja API**: STK Push payments through LangoPay A2A agent layer
- **React 18 SPA (Vite + Tailwind 4)**: 18-page owner dashboard with SSE real-time updates
- **Event Bridge Worker**: SSE streaming to dashboard, per-tenant event scoping

## Tech Stack

- Language: TypeScript (strict mode)
- Runtime: Cloudflare Workers (V8 isolate, not Node.js)
- Backend framework: Hono v4.7+
- Frontend: React 18.3 + Vite + Tailwind CSS 4 + Zustand 5 + Radix UI
- Database: Cloudflare D1 (SQLite), KV (cache/sessions), R2 (documents)
- AI: Workers AI (Llama 3.1 8B Instruct) for intent classification + concierge responses
- Payments: Safaricom Daraja M-Pesa, Paystack (card/billing)
- Testing: Vitest + @cloudflare/vitest-pool-workers (miniflare)
- Infrastructure: Terraform 1.9 + Cloudflare provider
- Monorepo: npm workspaces, Turborepo

## Out of Scope (MVP)

- WhatsApp Business API integration (Phase 2 — requires Meta verification)
- SMS via Africa's Talking (placeholder comment in adapter registry, no implementation)
- Multi-language beyond English/Swahili
- Live PMS integration (no external booking system sync yet)
- Mobile app (web-only dashboard for now)
- Multi-domain expansion (hotel domain only — no restaurants, events)

## Open Questions

- Impact Partner brief not yet finalized — current target is East African hospitality SMEs
- WhatsApp Business API approval timeline (Meta verification pending)
- RAG currently uses keyword matching on D1 — future: Vectorize for semantic search with embeddings
- Pricing model for per-tenant AI inference costs

---

## Task Specification Format

> Every task below is a structured instruction for OpenAI Codex. Each task is self-contained, atomic, and verifiable. Tasks are ordered by priority (P0 → P3). Status: ✅ Done | ⏳ Partial | 🔲 Not Started.

---

## How to Use This File

```
# Execute a specific task
Implement task P0-T3 from CAPSTONE_SPEC.md

# Execute a priority level
Implement all P0 tasks from CAPSTONE_SPEC.md

# Check status
Use the explorer agent to verify which CAPSTONE_SPEC tasks are complete
```

Each task follows this format:

- **ID** — Priority-Task number (e.g., P0-T1)
- **Status** — ✅ / ⏳ / 🔲
- **Goal** — One-sentence objective
- **Input** — Files to read, context needed
- **Output** — Files to create/modify, expected behavior
- **Constraints** — Rules that must not be violated
- **Verification** — Command(s) that prove the task is done
- **Demo** — How this shows up in a 5-minute demo

---

## P0 — Security, Payment, and Isolation

### P0-T1: Tenant ID Enforcement on All Queries ✅

**Goal:** Every D1 query that touches tenant-scoped data includes `WHERE tenant_id = ?`.

**Input:** `packages/worker/src/routes/admin.ts`, `packages/worker/src/features/*.ts`, `packages/worker/src/langopay/*.ts`

**Output:** All SQL statements include tenant_id filter. No cross-tenant reads possible.

**Constraints:**

- Platform-level aggregate queries (e.g., admin stats) are the ONLY exception
- Parameterized queries only — never string interpolation

**Verification:**

```bash
grep -rn "PLATFORM_DB.prepare" packages/worker/src/ | grep -v "tenant_id" | grep -v "platform_"
# Must return zero lines (excluding platform-level queries)
npm test --workspace=@concierge/worker  # 112 tests pass
```

**Demo:** Reconciliation agent no longer leaks cross-tenant payment data.

---

### P0-T2: Permission Middleware on All Admin Routes ⏳

**Goal:** Every admin API endpoint is gated by `requirePermission()` middleware with one of the 40 defined permissions.

**Input:** `packages/worker/src/routes/admin.ts`, `packages/worker/src/ingress/middleware/permissions.ts`, `packages/worker/src/shared/types/permissions.ts`

**Output:** Current code has 96 admin route handlers; 73 have explicit `requirePermission()` checks and all routes pass through global `cfAccessAuth` + `resolveRole`. Remaining platform/tenant operations need explicit permission checks before this task is complete.

**Constraints:**

- 9 roles (4 platform + 5 tenant) mapped to 40 permissions
- Denial emits `security_event` to audit_log

**Verification:**

```bash
npm test --workspace=@concierge/worker  # permissions.test.ts: 18 tests pass
```

**Demo:** Non-owner role trying to change billing gets 403 + audit log entry.

---

### P0-T3: Step-Up Authentication for Sensitive Actions 🔲

**Goal:** Sensitive admin actions require re-authentication (time-limited token) before execution.

**Input:** `packages/worker/src/ingress/middleware/auth.ts`, `docs/07-security-reliability-runbook.md`

**Output:**

- New middleware: `packages/worker/src/ingress/middleware/step-up.ts`
- Actions requiring step-up: role assignment, exports, payment config, reversals, billing changes, channel credential changes, production publish
- Step-up token: 5-minute TTL, stored in SESSION_KV
- UI: Modal prompts re-authentication before sensitive action

**Constraints:**

- Step-up is additional to base auth (not a replacement)
- Must audit log the step-up request and result
- Dev mode: `dev-step-up-token` bypasses for testing only

**Verification:**

```bash
npm test --workspace=@concierge/worker  # New test: step-up.test.ts (≥5 tests)
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Owner tries to change M-Pesa credentials → modal asks for re-auth → proceeds only after confirmation.

---

### P0-T4: Idempotency Keys for Payment Operations 🔲

**Goal:** Payment intents, Daraja callbacks, and workflow actions are idempotent — duplicate requests are safely rejected.

**Input:** `packages/worker/src/routes/daraja.ts`, `packages/worker/src/langopay/payment-orchestrator.ts`, `packages/worker/src/sub-agents/do.ts`

**Output:**

- New table: `idempotency_keys` (key TEXT PK, tenant_id TEXT, response TEXT, created_at INTEGER, expires_at INTEGER)
- Migration: `migrations/0017_idempotency_keys.sql`
- Helper: `packages/worker/src/shared/utils/idempotency.ts`
- Daraja callback checks `checkout_request_id` before processing
- STK push checks `idempotency_key` header before initiating

**Constraints:**

- Keys expire after 24 hours
- Tenant-scoped (include tenant_id in key lookup)
- Return cached response for duplicate request (don't re-process)

**Verification:**

```bash
npm test --workspace=@concierge/worker  # New tests proving duplicate rejection
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Double-tapping "Pay" button doesn't create two M-Pesa prompts.

---

### P0-T5: Tenant Secret Isolation 🔲

**Goal:** Channel tokens, Daraja credentials, and service credentials are stored per-tenant in encrypted KV, not shared env vars.

**Input:** `packages/worker/wrangler.jsonc`, `packages/worker/src/ingress/middleware/tenant-resolver.ts`

**Output:**

- New KV namespace: `TENANT_SECRETS_KV`
- Key format: `secret:{tenant_id}:{secret_type}` (e.g., `secret:ten_hotel_01:daraja_consumer_key`)
- Helper: `packages/worker/src/shared/utils/tenant-secrets.ts`
- Migration path: fall back to env vars if per-tenant secret not set (backwards compatible)

**Constraints:**

- Secrets never logged or returned in API responses
- Only `tenant_owner` + step-up can write secrets
- Audit log on every read/write
- Secrets encrypted at rest (KV encryption is handled by Cloudflare)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```

**Demo:** Two hotels can use different Daraja shortcodes without exposing each other's credentials.

---

### P0-T6: PIN Redaction and Security Events ✅

**Goal:** Any M-Pesa PIN sent in chat is immediately redacted, logged as a security event, and the user is warned.

**Input:** `packages/worker/src/shared/utils/pin-redaction.ts`, `packages/worker/src/shared/security-events.ts`

**Output:** 18 security event types emitted. PIN patterns detected and replaced with `[REDACTED]`. Security event logged to D1 + queued for alerts.

**Verification:**

```bash
npm test --workspace=@concierge/worker  # pin-redaction.test.ts: 9 tests pass
```

**Demo:** Guest accidentally types "my pin is 1234" → AI responds "For your safety, never share your PIN in chat."

---

### P0-T7: A2A/MCP JWT Validation ✅

**Goal:** All A2A and MCP inbound requests validate JWT issuer, audience, tenant, agent, scope, and expiry.

**Input:** `packages/worker/src/ingress/middleware/a2a-auth.ts`, `packages/worker/src/routes/a2a.ts`, `packages/worker/src/routes/mcp.ts`

**Output:** Invalid tokens rejected with 401/403. Valid tokens have claims extracted and passed to handlers.

**Verification:**

```bash
npm test --workspace=@concierge/worker  # a2a-auth.test.ts: 9 tests, a2a-route.test.ts: 8 tests pass
```

**Demo:** External agent calls LangoPay A2A → validates scope includes `payment:create` → processes STK push.

---

### P0-T8: Fraud Scoring System ✅

**Goal:** Every payment intent is scored for fraud risk. High-risk payments are blocked or escalated for human approval.

**Input:** `packages/worker/src/langopay/fraud-engine.ts`, `packages/worker/src/langopay/kyc-gate.ts`

**Output:** Fraud scores: allow (<40), review (40-70), block (>70). Review → human approval queue. Block → immediate rejection.

**Verification:**

```bash
npm test --workspace=@concierge/worker  # fraud-engine.test.ts: 7 tests, kyc-gate.test.ts: 7 tests pass
```

**Demo:** Payment of KES 50,000 from new customer → fraud score 65 → escalated to owner approval queue.

---

### P0-T9: Reconciliation Agent Hardening ✅

**Goal:** Payment reconciliation cron handles errors gracefully, never leaks cross-tenant data, uses atomic DB operations.

**Input:** `packages/worker/src/features/reconciliation-agent.ts`, `packages/worker/src/routes/daraja.ts`

**Output:**

- `createDispute` query includes `AND tenant_id = ?`
- `runReconciliation` wrapped in try-catch with structured logging
- Daraja callback uses `D1.batch()` for atomic status updates
- Silent `.catch(() => {})` replaced with logged errors in 3 feature modules

**Verification:**

```bash
npm test --workspace=@concierge/worker  # reconciliation-agent.test.ts: 3 tests pass
```

**Demo:** Cron runs every 5 min → matches payments → flags disputes → owner resolves in dashboard.

---

### P0-T10: Telegram Edge Case Hardening ✅

**Goal:** Telegram bot handles all edge cases without silent failures, data leaks, or duplicate processing.

**Input:** `packages/worker/src/ingress/channel-adapters/telegram.ts`

**Output:**

- Block group/supergroup messages (private chats only)
- Ignore edited messages (prevent duplicate payments)
- Respond to non-text messages with friendly hint
- Guard empty/whitespace and >2000 char messages
- Validate phone numbers with E.164 regex
- Wrap KV writes in try-catch with user-friendly errors
- Per-chat rate limiting (12 msg/min via CACHE_KV)

**Constraints:**

- Always return 200 to Telegram (prevent retry loops)
- Never expose internal errors to users
- Rate limit feedback is gentle, not punitive

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker  # All 112 tests pass
```

**Demo:** Send sticker → "I can only process text messages." Send 13 msgs in 1 min → "You're sending too quickly."

---

## P1 — Core Product Completeness

### P1-T1: Team Management ⏳

**Goal:** Hotel owners can invite team members, assign roles, and manage access to their tenant.

**Input:** `packages/worker/src/routes/admin.ts`, `packages/worker/src/shared/types/permissions.ts`, `packages/ui/src/pages/Settings.tsx`

**Output:**

- API endpoints: partial implementation exists at `GET /admin/tenants/:id/team`, `POST /admin/tenants/:id/team`, `PUT /admin/tenants/:id/team/:memberId`, `DELETE /admin/tenants/:id/team/:memberId`
- Current storage uses `subscribers`; dedicated `team_members` table is not present
- Migration: not present yet
- UI: Team tab in Settings page — invite by email, role picker, remove button
- Email invite: generate invite token in KV with 7-day TTL

**Constraints:**

- Only `tenant_owner` and `tenant_admin` can invite
- Only `tenant_owner` can assign `tenant_admin` role
- Audit log on all team changes
- Cannot remove self (owner)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
npm test --workspace=@concierge/worker  # New test: team-management.test.ts (≥5 tests)
```

**Demo:** Owner invites receptionist → they login → see limited dashboard (no billing, no payment config).

---

### P1-T2: Approvals UX Improvements ✅

**Goal:** Approval queue shows risk context, AI recommendations, and action consequences via tooltips.

**Input:** `packages/ui/src/pages/Approvals.tsx`

**Output:**

- Risk badges with tooltips explaining severity level
- Approve/Reject buttons with consequence tooltips
- AI recommendation section with sparkle icon
- Priority sorting (high risk first)
- Compact collapsible rows with Load More pagination

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Owner sees "high risk" badge → hovers → tooltip: "Amount exceeds KES 15,000 or unusual pattern" → reads AI recommendation → approves.

---

### P1-T3: Dashboard Actionable Insights ✅

**Goal:** Dashboard shows contextual nudges when KPIs indicate problems, with direct links to fix.

**Input:** `packages/ui/src/pages/Dashboard.tsx`

**Output:**

- InsightBar component renders up to 2 contextual nudges
- Triggers: low payment success (<85%), high escalations (>5), low AI resolution (<70%), low conversion (<10%)
- Each nudge links to the relevant page (Payments, Conversations, Knowledge Base)
- SSE connection indicator (Live/Connecting/Offline)
- Tooltip on every KPI card explaining what it means

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Dashboard shows amber bar: "Payment success rate is 78% — check failed transactions for patterns" → click → goes to Payments page.

---

### P1-T4: Analytics Tooltips and Error Handling ✅

**Goal:** Analytics page KPIs have hover tooltips and error handling uses toast instead of console.error.

**Input:** `packages/ui/src/pages/Analytics.tsx`

**Output:**

- 7 KPI cards with `tip` prop (hover explanations)
- Recharts tooltip aliased to avoid naming conflict with Radix Tooltip
- `console.error` replaced with `useToast("error", "Failed to load analytics")`

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Hover "Conversion Rate" → tooltip: "% of conversations that lead to a booking or payment."

---

### P1-T5: Payments Page Memoization and Tooltips ✅

**Goal:** Payments page stats are memoized and stat cards have explanatory tooltips.

**Input:** `packages/ui/src/pages/Payments.tsx`

**Output:**

- `useMemo` wrapping filter/stats computations (volume, success rate, avg payment)
- Tooltip on each stat card explaining the metric
- `aria-label` on search input

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Hover "Success rate" → tooltip: "% of STK pushes that completed. Below 85% may indicate connectivity issues."

---

### P1-T6: Onboarding Improvements 🔲

**Goal:** 5-step onboarding wizard validates each step and guides the owner to go-live readiness.

**Input:** `packages/ui/src/pages/Onboarding.tsx`, `packages/worker/src/routes/onboarding.ts`

**Output:**

- Step 1: Business profile (name, location, category, phone)
- Step 2: Room inventory (add rooms with name, price, capacity, photos)
- Step 3: Channel setup (Telegram deep link auto-generated, WhatsApp guidance)
- Step 4: Payment setup (M-Pesa shortcode or use platform shared shortcode)
- Step 5: Knowledge base import (upload policies, FAQs, or use templates)
- Go-live checklist: all steps marked complete → "Your AI is ready!"

**Constraints:**

- Each step validates before allowing next
- Business profile creates tenant in D1
- Room inventory creates catalogue_items
- Progress saved to D1 (resume if interrupted)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
npm run typecheck --workspace=@concierge/worker
```

**Demo:** New hotel owner signs up → 5-step wizard → uploads room photos → connects Telegram → AI starts handling guests.

---

### P1-T7: Workflow Timeline View 🔲

**Goal:** Expanded workflow row shows a visual timeline of all steps with timestamps, durations, and failure reasons.

**Input:** `packages/ui/src/pages/Workflows.tsx`, `packages/worker/src/sub-agents/do.ts`

**Output:**

- Timeline component: vertical line with step nodes (completed=green, active=blue pulse, failed=red, pending=gray)
- Each node shows: label, timestamp, duration, detail text
- Failed steps show reason + retry button
- Human handoff steps show "Waiting for approval" with link to Approvals

**Constraints:**

- Timeline data comes from WorkflowSubAgentDO state
- API endpoint: `GET /admin/tenants/:id/workflows/:workflowId/timeline`
- Compact by default, expand on click

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Owner clicks active booking workflow → sees timeline: "Guest inquired (2s) → Room selected (1s) → Payment pending (waiting…)"

---

### P1-T8: Transaction Detail Drawer 🔲

**Goal:** Clicking a payment row opens a slide-out drawer with full transaction details, callback history, and reconciliation status.

**Input:** `packages/ui/src/pages/Payments.tsx`, `packages/worker/src/routes/admin.ts`

**Output:**

- Drawer component: slides from right, shows transaction metadata
- Fields: amount, status, M-Pesa receipt, checkout request ID, customer name/phone, timestamps, callback history (all attempts), reconciliation match status
- Actions: "Retry STK Query" button (for pending payments), "Download Receipt" (for completed)
- API endpoint: `GET /admin/tenants/:id/payments/:transactionId/detail`

**Constraints:**

- Only accessible with `payment:read` permission
- M-Pesa receipt codes displayed but not copyable (protect_content pattern)
- Callback history shows raw status codes for debugging

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Owner clicks failed payment → drawer shows "Daraja returned: Insufficient balance" + retry button.

---

### P1-T9: Knowledge Base Processing Status 🔲

**Goal:** Uploaded documents show processing state (uploading → processing → indexed → error) with progress indicator.

**Input:** `packages/ui/src/pages/KnowledgeBase.tsx`, `packages/worker/src/features/rag-retriever.ts`

**Output:**

- Document status badges: "Processing" (amber pulse), "Indexed" (green), "Error" (red with reason)
- Backend: queue document for processing after R2 upload
- Processing: extract text → chunk → generate embeddings → store in D1/Vectorize
- Error handling: if processing fails, show error reason + "Retry" button

**Constraints:**

- Large documents (>1MB) processed async via queue
- Status stored in D1 `kb_documents.status` column
- Processing doesn't block the upload response

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Owner uploads 20-page hotel policy PDF → sees "Processing…" badge → 5s later → "Indexed" → guest asks "checkout time?" → AI answers from doc.

---

### P1-T10: Channel Health Dashboard 🔲

**Goal:** Channels page shows webhook health status, last message timestamp, and message rate per channel.

**Input:** `packages/ui/src/pages/Channels.tsx`, `packages/worker/src/routes/admin.ts`

**Output:**

- Health indicator: green (active, <5min since last msg), amber (>1hr), red (>24hr or errors)
- Stats per channel: messages today, messages this week, last active timestamp
- Webhook test button: sends test payload and verifies response
- Error log: last 5 webhook failures with status codes

**Constraints:**

- Health data from D1 `channel_configs` + `conversations` tables
- Test button only available to `tenant_owner` and `tenant_admin`
- Webhook failures logged to `channel_errors` table

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
npm run typecheck --workspace=@concierge/worker
```

**Demo:** Owner sees Telegram channel "Active" (green) with "142 messages today" + WhatsApp "Inactive" (red) with "Webhook failing: 401."

---

## P2 — Operations, Reliability, and Scale

### P2-T1: Structured Logging with Correlation ID 🔲

**Goal:** Every request gets a `correlationId` that flows through ingress → DO → features → response, enabling end-to-end tracing.

**Input:** `packages/worker/src/index.ts`, `packages/worker/src/shared/utils/logging.ts`

**Output:**

- Middleware: `packages/worker/src/ingress/middleware/correlation.ts` — generates or extracts `X-Correlation-ID` header
- All `log()` calls include `correlationId` field
- DO receives correlationId in message payload
- Response headers include `X-Correlation-ID`
- Event bridge events include correlationId

**Constraints:**

- Use `crypto.randomUUID()` for generation
- Accept incoming `X-Correlation-ID` if present (for A2A chains)
- Never log PII in correlation context

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```

**Demo:** Support investigates failed payment → searches by correlationId → sees full chain: webhook received → DO processed → Daraja called → callback failed.

---

### P2-T2: Dead Letter Queue for Failed Messages 🔲

**Goal:** Messages that fail processing are moved to a dead-letter queue for manual retry or investigation.

**Input:** `packages/worker/src/queue/handler.ts`, `packages/worker/wrangler.jsonc`

**Output:**

- New queue: `concierge-dead-letter` in wrangler.jsonc
- Queue handler: if message fails 3 times, move to dead-letter instead of dropping
- Admin API: `GET /admin/platform/dead-letter` — list failed messages
- Admin API: `POST /admin/platform/dead-letter/:id/retry` — re-enqueue message
- D1 table: `dead_letter_messages` (id, queue, payload, error, attempts, created_at)

**Constraints:**

- Retry limit: 3 attempts with exponential backoff (5s, 30s, 120s)
- Dead-letter messages include the original error + stack trace
- Only `platform_admin` and `platform_ops` can view/retry
- Auto-expire dead-letter entries after 30 days

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker  # New test proving retry → dead-letter flow
```

**Demo:** Daraja callback fails 3x → message in dead-letter → ops retries → payment completes.

---

### P2-T3: SSE Reconnection and Event Replay 🔲

**Goal:** Event bridge supports reconnection with `Last-Event-ID` to replay missed events, preventing data loss during disconnects.

**Input:** `packages/event-bridge/src/index.ts`, `packages/ui/src/hooks/use-sse.ts`

**Output:**

- Event bridge: store last 100 events per tenant in KV with sequence IDs
- On reconnect with `Last-Event-ID`: replay events since that ID
- UI hook: send `Last-Event-ID` header on reconnect
- Events include monotonic `id` field for ordering

**Constraints:**

- Events scoped to tenant_id (never cross-tenant replay)
- KV TTL: 1 hour for event buffer
- Max replay: 100 events (if client missed more, full refresh)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Owner's laptop sleeps 5 min → wakes → dashboard auto-reconnects → missed booking events appear without manual refresh.

---

### P2-T4: Alert Thresholds from Runbook 🔲

**Goal:** Automated alerts when key metrics breach thresholds defined in the security/reliability runbook.

**Input:** `docs/07-security-reliability-runbook.md`, `packages/worker/src/features/reconciliation-agent.ts`

**Output:**

- New feature module: `packages/worker/src/features/alert-engine.ts`
- Thresholds: payment failure rate >20% (5min window), response time >10s (p95), unmatched payments >5 (per run), error rate >5% (per endpoint)
- Alert delivery: emit to `WEBHOOK_QUEUE` with type `alert` → event bridge → dashboard toast
- D1 table: `alert_history` (id, tenant_id, alert_type, threshold, actual_value, created_at, acknowledged_at)

**Constraints:**

- Check thresholds in reconciliation cron (already runs \*/5 min)
- Don't alert on first breach (require 2 consecutive breaches to avoid noise)
- Owner can acknowledge alerts to clear them

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```

**Demo:** 3 payments fail in 5 min → dashboard toast: "⚠️ Payment failure rate 40% — check M-Pesa status."

---

### P2-T5: Data Retention and Cleanup Jobs 🔲

**Goal:** Scheduled job purges old conversation logs, audit entries, and analytics data per retention policy.

**Input:** `packages/worker/src/index.ts` (cron triggers), `docs/07-security-reliability-runbook.md`

**Output:**

- New cron trigger: `0 4 * * 0` (weekly, Sunday 4am)
- Feature module: `packages/worker/src/features/data-retention.ts`
- Retention policies: conversations >90 days → archive to R2 then delete from D1, audit_log >1 year → archive, analytics_events >180 days → delete
- Before delete: write archived data to R2 with path `archive/{tenant_id}/{table}/{year-month}.jsonl`

**Constraints:**

- KDPA compliance: tenant can request shorter retention
- Never delete active bookings or pending payments
- Run in batches (1000 rows per iteration) to avoid D1 timeout
- Log summary: "Archived 2,340 conversations, deleted 1,200 analytics events"

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```

**Demo:** Weekly cron archives 90-day-old conversations to R2 → D1 stays lean → queries stay fast.

---

## P3 — Experience and Growth

### P3-T1: Role-Specific Dashboard Views 🔲

**Goal:** Dashboard adapts content based on user role — owner sees revenue + billing, manager sees operations, viewer sees read-only metrics.

**Input:** `packages/ui/src/pages/Dashboard.tsx`, `packages/ui/src/stores/auth.ts`

**Output:**

- `tenant_owner`: Full dashboard (KPIs + insights + billing link + team link)
- `tenant_admin`: Full dashboard minus billing direct-edit
- `tenant_manager`: Operations view (conversations, bookings, escalations — no revenue numbers)
- `tenant_member`: Assigned conversations count + quick links to their queue
- `tenant_viewer`: Read-only KPIs (no action buttons, no links to settings)

**Constraints:**

- Role comes from `useAuthStore` (already available)
- Components conditionally render based on role
- No server-side changes needed (API already permission-gated)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Receptionist (tenant_member) sees: "You have 3 active conversations" + link to Conversations page. No revenue data.

---

### P3-T2: Localized Admin Copy (English/Swahili) 🔲

**Goal:** UI supports English and Swahili toggle for the admin dashboard, with translated labels, buttons, and empty states.

**Input:** `packages/ui/src/pages/*.tsx`, `packages/ui/src/stores/`

**Output:**

- New store: `packages/ui/src/stores/locale.ts` (Zustand, persists to localStorage)
- Translation files: `packages/ui/src/i18n/en.json`, `packages/ui/src/i18n/sw.json`
- Hook: `useT(key: string)` returns translated string
- Language toggle in Settings page and Shell header
- Minimum: translate all page titles, button labels, empty states, and toast messages

**Constraints:**

- Default: English
- Persist choice per user in localStorage
- Swahili translations must be natural (not Google Translate — use East African Swahili)
- Technical terms (e.g., "webhook", "API") stay in English

**Verification:**

```bash
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Owner switches to Swahili → "Dashboard" becomes "Dashibodi" → "Payments" becomes "Malipo" → "Approve" becomes "Kubali."

---

### P3-T3: Developer API Keys and SDK Groundwork 🔲

**Goal:** Tenants can generate API keys for programmatic access (e.g., PMS integration, custom webhooks).

**Input:** `packages/worker/src/routes/admin.ts`, `packages/worker/src/ingress/middleware/auth.ts`

**Output:**

- D1 table: `api_keys` (id, tenant_id, name, key_hash, permissions, created_at, last_used_at, expires_at, status)
- API: `POST /admin/tenants/:id/api-keys` — generate key (show once, store hash)
- API: `GET /admin/tenants/:id/api-keys` — list keys (masked)
- API: `DELETE /admin/tenants/:id/api-keys/:keyId` — revoke
- Auth middleware: accept `Authorization: Bearer sk_live_...` → resolve tenant + permissions from api_keys table
- UI: API Keys section in Settings page

**Constraints:**

- Keys are `sk_live_` + 32-char random hex (shown once at creation)
- Store only SHA-256 hash in DB
- Permissions are subset of tenant role permissions
- Rate limit: 100 req/min per key
- Only `tenant_owner` can create/revoke keys

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
npm test --workspace=@concierge/worker
```

**Demo:** Hotel's PMS calls `POST /api/bookings` with API key → booking created → guest gets confirmation on Telegram.

---

### P3-T4: Billing Usage Meters and Plan Limits 🔲

**Goal:** Track usage (conversations, payments, storage) against plan limits and warn owners before hitting caps.

**Input:** `packages/worker/src/langopay/paystack-client.ts`, `packages/ui/src/pages/Billing.tsx`

**Output:**

- D1 table: `usage_meters` (id, tenant_id, metric, period, count, limit, updated_at)
- Metrics tracked: conversations_month, payments_month, storage_bytes, team_members
- Plan limits: Starter (50 convos, 20 payments, 100MB), Growth (500, 200, 1GB), Business (unlimited)
- Warning at 80% usage → dashboard insight bar + email notification
- Hard block at 100% → API returns 429 with upgrade CTA
- UI: Usage progress bars on Billing page

**Constraints:**

- Meters increment atomically (D1 UPDATE with +1)
- Reset monthly via cron (`0 0 1 * *`)
- Grace period: 10% over limit before hard block
- Never block active payment flows (let them complete)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
npm test --workspace=@concierge/worker
```

**Demo:** Starter plan hotel hits 45/50 conversations → insight bar: "You've used 90% of your monthly conversations. Upgrade for unlimited."

---

### P3-T5: Feature Flags for Phased Rollout 🔲

**Goal:** New features can be gated behind feature flags, enabling gradual rollout per tenant or percentage.

**Input:** `packages/worker/src/shared/utils/`, `packages/worker/wrangler.jsonc`

**Output:**

- Helper: `packages/worker/src/shared/utils/feature-flags.ts`
- KV-based flags: `flag:{flag_name}` → `{ enabled: boolean, tenants?: string[], percentage?: number }`
- API: `GET /admin/platform/flags`, `PUT /admin/platform/flags/:name`
- Middleware helper: `isFeatureEnabled(flagName, tenantId, env)`
- Default flags: `team_management`, `api_keys`, `swahili_ui`, `workflow_timeline`

**Constraints:**

- Only `platform_admin` can manage flags
- Percentage-based: hash(tenantId + flagName) % 100 < percentage
- Tenant list: explicit opt-in (for beta testers)
- Cache flag values in memory for request duration (don't hit KV per check)

**Verification:**

```bash
npm run typecheck --workspace=@concierge/worker
npm test --workspace=@concierge/worker
```

**Demo:** Enable `workflow_timeline` for 20% of tenants → gradually increase → 100% → remove flag.

---

## UI/UX Completeness (Done This Session)

### UX-T1: Chat Typing Indicator and Suggestion Chips ✅

**Goal:** Replace Loader2 spinner with animated typing dots. Show suggestion chips for common actions.

**Input:** `packages/ui/src/pages/AgentChat.tsx`, `packages/ui/src/pages/HotelDemo.tsx`, `packages/ui/src/pages/Landing.tsx`

**Output:** Animated 3-dot typing indicator. Suggestion chips below chat input for quick actions.

**Verification:** `npm run typecheck --workspace=@concierge/ui`

---

### UX-T2: Accessibility (WCAG 2.1 AA) ✅

**Goal:** All interactive elements have proper labels, focus indicators, and reduced-motion support.

**Input:** `packages/ui/src/index.css`, all page files with search inputs

**Output:**

- `focus-visible` outline rule in CSS
- `prefers-reduced-motion` disables animations
- `aria-label` on all search inputs (Customers, Conversations, KB, Payments)
- `aria-label` on chat input and send buttons

**Verification:** `npm run typecheck --workspace=@concierge/ui`

---

### UX-T3: React Error Boundary ✅

**Goal:** App doesn't white-screen on component crash. Shows friendly error UI with reload button.

**Input:** `packages/ui/src/components/layout/Shell.tsx`

**Output:** `PageErrorBoundary` class component wrapping `<Outlet />`. Catches errors, logs to console, renders error card with "Reload" button.

**Verification:** `npm run typecheck --workspace=@concierge/ui`

---

## CI/CD and Documentation Completeness (Done This Session)

### CI-T1: Changed-File Formatting Gate ✅

**Goal:** CI enforces Prettier on files changed by a pull request without blocking unrelated work on historical formatting drift.

**Input:** `.github/workflows/ci.yml`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`

**Output:**

- `lint-typecheck` checks changed `ts`, `tsx`, `json`, and `md` files only
- Pull requests diff against `origin/${{ github.base_ref }}...HEAD`
- Main pushes diff against the push range
- Documentation explains when to use changed-file checks versus broad formatting cleanup

**Verification:**

```bash
npx prettier --check .github/workflows/ci.yml README.md CONTRIBUTING.md AGENTS.md
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
```

**Demo:** A focused CI/docs PR passes formatting checks without requiring a noisy 100+ file repository reformat.

---

### CI-T2: Terraform Validation Without Backend Secrets ✅

**Goal:** Manual infrastructure workflow runs validate Terraform syntax and formatting even when R2 backend or Cloudflare credentials are not configured.

**Input:** `.github/workflows/infrastructure.yml`, `infra/README.md`, `.env.example`

**Output:**

- Infrastructure workflow is currently manual-only via `workflow_dispatch`; automatic push/PR triggers are disabled for now
- Workflow preflight detects R2 backend and Cloudflare credentials
- `terraform fmt -check -recursive` always runs for infra changes
- Manual validation can run `terraform init -backend=false` and `terraform validate`
- Real `terraform plan` runs only when secrets are configured
- Production apply remains gated to `main` push events, so the current manual workflow does not auto-apply
- Root `.env.example` inventories GitHub Actions secrets, Worker secrets, UI env vars, and Terraform variables without real values

**Verification:**

```bash
npx prettier --check .github/workflows/infrastructure.yml infra/README.md README.md CAPSTONE_SPEC.md .env.example
npm run typecheck --workspace=@concierge/worker
npm run typecheck --workspace=@concierge/ui
```

**Demo:** Infra changes can be validated manually in forked or unconfigured environments, while production deploy remains secret-gated.

---

## Verification Summary

After ALL tasks are implemented, run:

```bash
npm run typecheck --workspace=@concierge/worker  # Must exit 0
npm run typecheck --workspace=@concierge/ui       # Must exit 0
npm test --workspace=@concierge/worker            # All 112+ tests pass
npx prettier --check <changed ts/tsx/json/md files>
npx wrangler deploy                               # Deploys cleanly
```

For infrastructure-only changes, CI also runs:

```bash
terraform fmt -check -recursive
terraform init -backend=false  # When R2 backend secrets are unavailable
terraform validate
```

---

## Task Execution Rules for Codex

1. **Read the task fully** before writing any code.
2. **Check existing code** — the feature may already be partially implemented.
3. **One task = one commit** — don't combine unrelated changes.
4. **Tests required** — every P0/P1 task must include at least one test.
5. **Tenant isolation** — every new DB query includes `WHERE tenant_id = ?`.
6. **Functions < 40 lines** — extract helpers if logic grows.
7. **No dead code** — don't leave TODO/FIXME without an issue reference.
8. **Run verification** — typecheck + tests must pass before marking complete.
9. **Demo-ready** — every change should be showable in a 5-minute demo.
10. **East African context** — use KES, M-Pesa, Swahili phrases, Nairobi in test data.
