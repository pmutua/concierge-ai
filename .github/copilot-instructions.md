# Kynes MAP — Copilot Instructions

## Project Overview

Kynes MAP is a multi-agent platform for East African SMEs. Monorepo with `@kynes/worker` (Cloudflare Workers + Hono), `@kynes/ui` (React + Vite T2 tenant dashboard), and `@kynes/admin` (Next.js T1 platform console).

## Tech Stack

### Worker (`@kynes/worker`)

- **Runtime**: Cloudflare Workers + Hono
- **Database**: D1 (SQLite) — 12 migrations applied
- **Storage**: KV (cache, sessions) + R2 (documents)
- **AI**: Workers AI (Llama 3.1 8B)
- **Durable Objects**: DomainOrchestratorDO, WorkflowSubAgentDO, KynesInternalAgentDO
- **Queues**: kynes-webhooks, kynes-analytics
- **Tests**: Vitest + @cloudflare/vitest-pool-workers — 91 tests / 14 files

### UI (`@kynes/ui`)

- **React** 18.3, **Vite** 6, **TypeScript** 5.7
- **Tailwind CSS** 4 (with `@tailwindcss/vite` plugin, `@theme` directive)
- **State**: Zustand 5 (`useAuthStore`, `useTenantStore`)
- **Routing**: React Router 7 (lazy-loaded pages)
- **UI primitives**: Radix UI + shadcn/ui-style components
- **Charts**: Recharts 2.15
- **Icons**: lucide-react
- **Forms**: React Hook Form + Zod

## Deployed Environments

| Environment | Worker URL | Status |
|---|---|---|
| Development (sandbox) | `https://kynes-map.pmutua.workers.dev` | Active |

## Worker Environment Variables

### Non-secret vars (in `wrangler.jsonc`)

| Variable | Value | Description |
|---|---|---|
| `ENVIRONMENT` | `development` | Runtime environment |
| `LOG_LEVEL` | `info` | Logging verbosity |
| `DARAJA_BASE_URL` | `https://sandbox.safaricom.co.ke` | M-Pesa API base URL |
| `DARAJA_ENV` | `sandbox` | Daraja environment (sandbox/production) |
| `DARAJA_TRANSACTION_TYPE` | `CustomerPayBillOnline` | STK push transaction type |
| `TELEGRAM_API` | `https://api.telegram.org` | Telegram Bot API base URL |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` | CORS allowed origins |

### Secrets (set via `wrangler secret put`, NEVER in code or wrangler.jsonc)

| Secret | Description | Set? |
|---|---|---|
| `DARAJA_CONSUMER_KEY` | Safaricom sandbox consumer key | Yes |
| `DARAJA_CONSUMER_SECRET` | Safaricom sandbox consumer secret | Yes |
| `DARAJA_SHORTCODE` | Safaricom sandbox shortcode (174379) | Yes |
| `DARAJA_PASSKEY` | Safaricom sandbox passkey | Yes |
| `DARAJA_CALLBACK_URL` | STK push callback URL | Yes |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token for channel ingress | Yes |
| `SANDBOX_API_KEY` | Sandbox API key for external integrations | Yes |
| `WHATSAPP_VERIFY_TOKEN` | WhatsApp webhook verification token | Not yet |
| `WHATSAPP_API_TOKEN` | WhatsApp Business API token | Not yet |
| `CF_ACCESS_TEAM_DOMAIN` | Cloudflare Access team domain | Not yet |
| `CF_ACCESS_AUD` | Cloudflare Access audience tag | Not yet |
| `KYNES_INTERNAL_SECRET` | Internal agent auth secret | Yes |
| `LANGOPAY_A2A_SECRET` | LangoPay A2A protocol auth secret | Yes |
| `PAYSTACK_SECRET_KEY` | Paystack API secret key | Yes |
| `PAYSTACK_WEBHOOK_SECRET` | Paystack webhook signing secret (same as secret key) | Yes |

## Frontend Environment Variables

Set in `packages/ui/.env`:

| Variable | Description |
|---|---|
| `VITE_API_URL` | Deployed worker URL. Leave empty for local dev (Vite proxy to localhost:8787) |
| `VITE_COPILOTKIT_PUBLIC_LICENSE_KEY` | CopilotKit license key |

## Key Architecture Decisions

- **5 Domains**: hotel, clinic, real_estate, landlord, retail
- **4 Channels**: whatsapp, telegram, sms, web
- **Plan tiers**: starter, growth, business, enterprise (no "professional")
- **CORS**: Origin-aware via `ALLOWED_ORIGINS` env var; credentials enabled
- **Secrets**: Always via `wrangler secret put`, never committed to source
- **Auth (dev)**: `cfAccessAuth` middleware bypasses JWT verification when `ENVIRONMENT=development`. Login sends `"dev-token"` as Bearer token. Production will use Cloudflare Access SSO. Auth state persists to localStorage (`kynes:user`, `kynes:token`, `kynes:tenant`).
- **Multi-tenant**: T1 (Platform) → T2 (SME Tenant) → T3 (End Subscriber). Dashboard serves T2 only. T3 interacts via messaging channels.
- **Admin chat widget**: Preview/sandbox tool for T2 owners to test their AI assistant — not a support channel. Calls `POST /api/chat/:tenantSlug`.
- **KDPA Compliance**: Kenya Data Protection Act 2019 — consent management, DSAR processing, automated decision transparency (§35), profiling opt-out, breach registry, data retention schedules. Enforced by ODPC.
- **Monitoring**: AI call tracking (`ai_model_calls`), error event logging (`error_events`), conversation metrics (`conversation_metrics`). Platform admin views in `@kynes/admin`.

## Worker Route Modules

| File | Description |
|---|---|
| `routes/admin.ts` | All admin API endpoints (dashboard stats, customers, conversations, payments, KB, FAQs, KB connectors, channels, analytics, settings, tenant CRUD, monitoring, KDPA compliance) |
| `routes/chat.ts` | Public web chat endpoints (`/api/chat/:slug/info`, `POST /api/chat/:slug`, `GET /api/chat/privacy`) |
| `routes/webhooks.ts` | Telegram & WhatsApp webhook ingress |
| `routes/daraja.ts` | M-Pesa STK push callback handler |
| `routes/a2a.ts` | Agent-to-Agent protocol endpoints |
| `routes/mcp.ts` | Model Context Protocol server |
| `routes/onboarding.ts` | Tenant creation during onboarding |

## Worker Feature Modules

| File | Description |
|---|---|
| `features/mpesa-tracker.ts` | M-Pesa STK push tracking and status polling |
| `features/swahili-intent.ts` | Swahili/Sheng intent parsing for NLU |
| `features/receipt-generator.ts` | Receipt generation and retrieval |
| `features/churn-detector.ts` | Churn risk analysis and signal logging (+ KDPA automated decision logging) |
| `features/kyc-lite.ts` | Lightweight KYC validation and collection prompts |
| `features/chama-tracker.ts` | Chama (savings group) management and contributions |
| `features/invoice-workflow.ts` | Invoice processing and approval workflow |
| `features/catalogue.ts` | Product/service catalogue CRUD with image upload |
| `features/rag-retriever.ts` | RAG context retrieval from R2-stored documents |
| `features/lead-qualifier.ts` | Lead scoring, pipeline management, stage transitions (+ KDPA automated decision logging) |
| `features/reminder-engine.ts` | Scheduled reminder execution |
| `features/property-manager.ts` | Property listings CRUD, search, matching (real_estate) |
| `features/viewing-scheduler.ts` | Viewing scheduling, slots, confirm/cancel/complete (real_estate) |
| `features/unit-manager.ts` | Unit management, rent tracking, maintenance tickets (landlord) |
| `features/kb-connector.ts` | Pluggable KB connectors (Google Docs/Drive, Notion, Dropbox, HTTP, Custom) with sync engine |

## UI Pages

| Page | Description |
|---|---|
| `Login` | Email-only login; matches email to tenant, redirects to dashboard or onboarding |
| `Onboarding` | 5-step wizard to create a new tenant |
| `Dashboard` | KPI cards + secondary metrics + refresh button + setup checklist for new tenants |
| `Conversations` | Split-pane: filterable conversation list + message thread with test reply input |
| `Subscribers` | Searchable subscriber list with mobile card layout |
| `Payments` | Transaction list with status + date range filters, CSV export, mobile card layout |
| `KnowledgeBase` | Tabbed: document upload (with file picker) + FAQ CRUD + KB Connectors (Google Docs, Drive, Notion, Dropbox, HTTP, Custom) with sync/toggle/delete |
| `Channels` | Channel cards with setup guides, Telegram deep links, WhatsApp Meta wizard, Web auto-config, real health stats |
| `Leads` | Lead pipeline with scoring, stage management, and filters |
| `Analytics` | Period-selectable KPIs + Recharts area charts |
| `Billing` | Plan comparison cards with upgrade confirmation dialog; Enterprise → mailto:sales@kynes.co |
| `Settings` | Tabbed: Business Info, Assistant config, Branding, Notifications (with save) |
| `Properties` | Property listings CRUD with grid view, filters by type/listing/search (real_estate domain) |
| `Viewings` | Viewing schedule management with confirm/cancel/complete actions (real_estate domain) |
| `Units` | Tabbed: unit management + maintenance tickets with status workflow (landlord domain) |

## UI Components

| Component | Description |
|---|---|
| `layout/Shell` | Authenticated layout — redirects to `/login` if no user; renders Sidebar + Header + page + AdminChatWidget |
| `layout/Header` | Page title, tenant name, user avatar with logout |
| `layout/Sidebar` | Collapsible nav (persists to localStorage), 9 nav links, brand logo, tenant name |
| `chat/AdminChatWidget` | Floating "Test Assistant" button → chat panel for previewing AI assistant responses |
| `ui/toast` | ToastProvider + useToast() hook — success/error/info types, auto-dismiss 4s |
| `ui/skeleton` | Skeleton, CardSkeleton, ListSkeleton, ChatSkeleton loading placeholders |

## Admin Console (`@kynes/admin`)

- **Next.js** 15.5, **TypeScript**, **Tailwind CSS**
- Platform-owner (T1) console at port 3002
- Auto-attaches Bearer token via `NEXT_PUBLIC_ADMIN_TOKEN`

### Admin Pages

| Page | Description |
|---|---|
| `Dashboard` | Platform-wide KPI stats (tenants, subscribers, conversations, revenue) |
| `Tenants` | Tenant list with drill-down, suspend/activate actions |
| `Agent Performance` | Conversation KPIs, AI model stats, per-tenant resolution rates |
| `AI Calls` | AI call summary, type breakdown, recent call log |
| `Errors` | Severity KPIs, category breakdown, filterable error feed |
| `KDPA Compliance` | Tabbed: DSAR management + Breach registry + Data retention schedule |
| `Audit Log` | Platform audit trail with tenant filter |
| `System Health` | Worker, database, queue health checks |
| `Settings` | Platform configuration |

## UI Hooks

| Hook | Description |
|---|---|
| `useApi` | Generic data-fetching hook with loading/error/refetch states |
| `useTenantData` | Load tenant-scoped data with auto-refresh |

## API Client Methods

The UI API client (`packages/ui/src/api/client.ts`) auto-attaches Bearer token from auth store.

| Method | Endpoint |
|---|---|
| `createTenant` | `POST /onboarding/tenants` |
| `listTenants` | `GET /admin/tenants` |
| `getTenant` | `GET /admin/tenants/:id` |
| `updateTenant` | `PUT /admin/tenants/:id` |
| `upgradePlan` | `PUT /admin/tenants/:id/plan` |
| `getTenantSettings` | `GET /admin/tenants/:id/settings` |
| `updateTenantSettings` | `PUT /admin/tenants/:id/settings` |
| `getDashboardStats` | `GET /admin/tenants/:id/dashboard` |
| `listCustomers` | `GET /admin/tenants/:id/customers` |
| `listConversations` | `GET /admin/tenants/:id/conversations` |
| `getConversation` | `GET /admin/tenants/:id/conversations/:convoId` |
| `uploadKBDocument` | `POST /admin/tenants/:id/kb` (FormData) |
| `listKBDocuments` | `GET /admin/tenants/:id/kb` |
| `deleteKBDocument` | `DELETE /admin/tenants/:id/kb/:docId` |
| `listFAQs` | `GET /admin/tenants/:id/faqs` |
| `createFAQ` / `updateFAQ` / `deleteFAQ` | CRUD on `/admin/tenants/:id/faqs` |
| `listTransactions` | `GET /admin/tenants/:id/payments` |
| `listChannels` | `GET /admin/tenants/:id/channels` |
| `createChannel` / `updateChannel` | CRUD on `/admin/tenants/:id/channels` |
| `getAnalytics` | `GET /admin/tenants/:id/analytics` |
| `listProperties` | `GET /admin/tenants/:id/properties` |
| `getProperty` | `GET /admin/tenants/:id/properties/:propId` |
| `createProperty` / `updateProperty` / `deleteProperty` | CRUD on `/admin/tenants/:id/properties` |
| `listViewings` / `getUpcomingViewings` | `GET /admin/tenants/:id/viewings` |
| `confirmViewing` / `cancelViewing` / `completeViewing` | `PUT /admin/tenants/:id/viewings/:id/{action}` |
| `listUnits` / `getUnit` / `createUnit` / `updateUnit` | CRUD on `/admin/tenants/:id/units` |
| `getUnitBalance` | `GET /admin/tenants/:id/units/:unitId/balance` |
| `listMaintenanceTickets` / `updateTicketStatus` | CRUD on `/admin/tenants/:id/maintenance` |
| `listConnectors` | `GET /admin/tenants/:id/kb/connectors` |
| `createConnector` | `POST /admin/tenants/:id/kb/connectors` |
| `updateConnector` | `PUT /admin/tenants/:id/kb/connectors/:connectorId` |
| `deleteConnector` | `DELETE /admin/tenants/:id/kb/connectors/:connectorId` |
| `syncConnector` | `POST /admin/tenants/:id/kb/connectors/:connectorId/sync` |
| `getLeadPipeline` | `GET /admin/tenants/:id/leads` |
| `updateLeadStage` | `PUT /admin/tenants/:id/leads/:leadId/stage` |

## D1 Migrations

| Migration | Description |
|---|---|
| `0001_initial_schema.sql` | Core tables: tenants, customers, conversations, messages |
| `0002_payments_schema.sql` | Transactions, payment logs |
| `0003_security_hardening.sql` | Rate limiting, audit logs |
| `0004_scheduled_payments.sql` | Scheduled/recurring payment support |
| `0005_paystack_billing.sql` | Paystack billing integration tables |
| `0006_kynes_domain_workflows.sql` | Domain workflow configurations |
| `0006_seed_test_data.sql` | Seed 5 test tenants for sandbox testing |
| `0007_feature_tables.sql` | Feature module tables (catalogue, chama, invoices, receipts, reminders) |
| `0008_leads_and_metrics.sql` | Leads pipeline, lead scores, engagement metrics |
| `0009_properties_and_viewings.sql` | Properties, viewings, maintenance tickets, seed data |
| `0010_kb_connectors.sql` | KB connectors table + connector_id/external_id on kb_documents |
| `0011_monitoring_tables.sql` | ai_model_calls, error_events, conversation_metrics tables |
| `0012_kdpa_compliance.sql` | consent_records, data_subject_requests, data_breaches, automated_decisions, retention_schedule + subscriber consent columns |

## Setting a New Secret

```powershell
cd packages/worker
"<value>" | npx wrangler secret put <KEY_NAME>
```

## Deploy Commands

```powershell
# Deploy worker
cd packages/worker
npx wrangler deploy

# Run D1 migrations
npx wrangler d1 migrations apply kynes-platform --remote

# Check health
Invoke-RestMethod -Uri "https://kynes-map.pmutua.workers.dev/api/health"
```

## Test Tenants (Sandbox)

| Tenant ID | Name | Domain | Admin Email |
|---|---|---|---|
| `ten_hotel_01` | Savanna Hotel | hotel | admin@savannahotel.test |
| `ten_clinic_01` | Dawa Clinic | clinic | admin@dawaclinic.test |
| `ten_realestate_01` | Nyumba Realtors | real_estate | admin@nyumbarealtors.test |
| `ten_landlord_01` | Kijani Properties | landlord | admin@kijaniproperties.test |
| `ten_retail_01` | Duka Mart | retail | admin@dukamart.test |
