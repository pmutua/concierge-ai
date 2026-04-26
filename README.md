# Kynes MAP — Multi-Agent Platform

> AI-powered multi-agent platform for East African SMEs. Orchestrates domain-specific sub-agents across WhatsApp, Telegram, USSD, and Web — with M-Pesa payments delegated to LangoPay via A2A protocol.

## Architecture

```
Subscriber ──► WhatsApp/Telegram ──► CF Worker (Ingress)
                                        │
                              ┌─────────┼─────────┐
                              ▼         ▼         ▼
                        Orchestrator  Sub-Agent  Internal
                        (Durable Obj) (Durable)  (Durable)
                              │
                              ▼
                         LangoPay A2A  ←→  M-Pesa
```

- **Runtime**: Cloudflare Workers + Durable Objects
- **Database**: D1 (SQLite) + KV + R2
- **AI**: Workers AI (Llama 3.1 8B)
- **Payments**: LangoPay via Agent-to-Agent (A2A) protocol
- **Channels**: WhatsApp Business API, Telegram, SMS (Africa's Talking), Web

## Domains

hotel · clinic · real_estate · landlord · retail

## Project Structure

```
kynes-map/                         # Monorepo root
├── .github/
│   ├── workflows/ci.yml          # CI/CD — lint, test, build, deploy
│   └── copilot-instructions.md   # Copilot context for the codebase
├── docs/                          # Architecture docs, BRD, sequence diagrams
├── infra/                         # Terraform — D1, KV, R2, Queues provisioning
│   ├── main.tf                    # Provider + locals
│   ├── d1.tf                      # D1 database
│   ├── kv.tf                      # KV namespaces (cache, sessions)
│   ├── r2.tf                      # R2 bucket
│   ├── queues.tf                  # Webhook + analytics queues
│   ├── worker.tf                  # Custom domain (optional)
│   ├── variables.tf               # Input variables
│   └── outputs.tf                 # Resource IDs for wrangler.jsonc
├── packages/
│   ├── worker/                    # @kynes/worker — Cloudflare Worker backend
│   │   ├── src/
│   │   │   ├── index.ts           # Worker entry point (Hono)
│   │   │   ├── config/            # Constants & configuration
│   │   │   ├── shared/            # Types & utilities (domain-bounded modules)
│   │   │   ├── ingress/           # Channel adapters, routing, auth middleware
│   │   │   ├── orchestrator/      # DomainOrchestratorDO (Durable Object)
│   │   │   ├── sub-agents/        # WorkflowSubAgentDO
│   │   │   ├── internal/          # KynesInternalAgentDO
│   │   │   ├── langopay/          # A2A client for payment delegation
│   │   │   ├── routes/            # Hono route modules (admin, chat, webhooks, a2a, mcp, onboarding, daraja)
│   │   │   ├── queue/             # Queue consumer (webhook events, analytics)
│   │   │   └── __tests__/         # 91 tests across 14 files
│   │   ├── migrations/            # D1 database schema (7 migrations)
│   │   ├── wrangler.jsonc         # Cloudflare Workers config
│   │   └── vitest.config.ts       # Test runner config
│   └── ui/                        # @kynes/ui — React + Vite admin portal
│       └── src/
│           ├── api/client.ts      # Typed API client with Bearer auth
│           ├── components/
│           │   ├── layout/        # Shell, Header, Sidebar
│           │   ├── chat/          # AdminChatWidget (test assistant preview)
│           │   └── ui/            # 16 shadcn/ui-style primitives + toast + skeleton
│           ├── hooks/             # useApi, useTenantData hooks
│           ├── lib/               # Types, utils (cn, formatKES, timeAgo, etc.)
│           ├── pages/             # 11 lazy-loaded pages
│           └── stores/            # Zustand (auth, tenant)
├── turbo.json                     # Turborepo task pipeline
└── package.json                   # Workspace root (npm workspaces)
```

## Getting Started

```bash
# Install all dependencies (hoisted to root)
npm install

# Run worker locally
npm run worker:dev

# Run UI dev server
npm run ui:dev

# Run all tests
npm test

# Typecheck everything
npm run typecheck

# Phase 2 preflight (worker typecheck + tests)
npm run phase2:preflight

# Phase 2 remote release (preflight + D1 migrations + deploy)
npm run phase2:release:remote

# Provision infrastructure
cd infra && cp terraform.tfvars.example terraform.tfvars
# Fill in values, then:
terraform init && terraform plan && terraform apply
```

## Deployed Environments

| Environment | Worker URL |
|---|---|
| Development (sandbox) | `https://kynes-map.pmutua.workers.dev` |

## Admin Portal (UI)

The admin portal is a React SPA for **T2 SME business owners** to manage their AI-powered business assistant.

### Pages

| Page | Route | Description |
|---|---|---|
| Login | `/login` | Email-only login; matches to tenant, redirects to dashboard or onboarding |
| Onboarding | `/onboarding` | 5-step wizard to create a new tenant |
| Dashboard | `/dashboard` | KPI cards (customers, conversations, payments, response time) + refresh + setup checklist for new tenants |
| Conversations | `/conversations` | Split-pane: filterable list + message thread with test reply composer |
| Customers | `/customers` | Searchable list with desktop table + mobile card layout |
| Payments | `/payments` | Transaction list with status + date range filters, CSV export, mobile cards |
| Knowledge Base | `/knowledge-base` | Tabbed: document upload (file picker + categories) + FAQ CRUD |
| Channels | `/channels` | Channel configs (WhatsApp, Telegram, SMS, Web) with activate/suspend |
| Analytics | `/analytics` | Period-selectable KPIs + area charts (Recharts) |
| Billing | `/billing` | Plan comparison cards with upgrade confirmation dialog; Enterprise → mailto:sales@kynes.co |
| Settings | `/settings` | Tabbed: Business Info, Assistant config (tone, language, escalation sensitivity, max auto-payment), Branding, Notifications (with save) |

### Key UI Features

- **Toast notifications** — success/error/info feedback (auto-dismiss 4s)
- **Skeleton loading** — CardSkeleton, ListSkeleton, ChatSkeleton placeholders
- **Mobile responsive** — Payments and Customers tables switch to card layout on small screens
- **Test Assistant** — Floating chat widget lets owners preview their AI assistant (calls public `/api/chat/:slug` endpoint)
- **Sidebar persistence** — Collapse state saved to localStorage
- **Auth persistence** — User, token, and tenant state persists to localStorage (`kynes:user`, `kynes:token`, `kynes:tenant`)

### Environment Variables (wrangler.jsonc)

| Variable | Value |
|---|---|
| `ENVIRONMENT` | `development` |
| `DARAJA_BASE_URL` | `https://sandbox.safaricom.co.ke` |
| `DARAJA_ENV` | `sandbox` |
| `DARAJA_TRANSACTION_TYPE` | `CustomerPayBillOnline` |
| `TELEGRAM_API` | `https://api.telegram.org` |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` |

### Secrets (set via `wrangler secret put`)

```bash
DARAJA_CONSUMER_KEY          # Safaricom sandbox consumer key
DARAJA_CONSUMER_SECRET       # Safaricom sandbox consumer secret
DARAJA_SHORTCODE             # Sandbox shortcode (174379)
DARAJA_PASSKEY               # Sandbox passkey
DARAJA_CALLBACK_URL          # STK push callback URL
TELEGRAM_BOT_TOKEN           # Telegram bot token
SANDBOX_API_KEY              # Sandbox API key
WHATSAPP_VERIFY_TOKEN        # WhatsApp webhook verify token
WHATSAPP_API_TOKEN           # WhatsApp Business API token
CF_ACCESS_TEAM_DOMAIN        # Cloudflare Access team domain
CF_ACCESS_AUD                # Cloudflare Access audience tag
KYNES_INTERNAL_SECRET        # Internal agent auth
LANGOPAY_A2A_SECRET          # LangoPay A2A auth
PAYSTACK_SECRET_KEY          # Paystack API secret
PAYSTACK_WEBHOOK_SECRET      # Paystack webhook signing secret
```

### Frontend `.env` (packages/ui/.env)

```bash
VITE_API_URL=https://kynes-map.pmutua.workers.dev   # Or leave empty for local proxy
VITE_COPILOTKIT_PUBLIC_LICENSE_KEY=ck_pub_...
```

## Phase 2 Release Operations

- Runbook: [docs/11-phase-2-release-runbook.md](docs/11-phase-2-release-runbook.md)
- Includes secret checklist, remote migration order, deploy steps, and smoke tests for MCP and Paystack webhook reconciliation.

## Multi-Tenant Model

| Tier | Entity | Example |
|------|--------|---------|
| T1 | Kynes (Platform) | Kynes MAP itself |
| T2 | SME Tenant | Sunrise Properties |
| T3 | End Subscriber | Tenant's customer |

## Plan Tiers

starter · growth · business · enterprise

## Test Tenants (Sandbox)

Seeded via migration `0006_seed_test_data.sql`. Use these for end-to-end testing.

### Telegram Bot

| Field | Value |
|---|---|
| Bot | `@kynesSME_bot` |
| Bot ID | `8753942766` |
| Webhook | `https://kynes-map.pmutua.workers.dev/webhooks/telegram` |

### Test Businesses

| Tenant ID | Name | Domain | Plan | Deep Link |
|---|---|---|---|---|
| `ten_hotel_01` | Savanna Hotel | hotel | starter | [t.me/kynesSME_bot?start=savanna-hotel](https://t.me/kynesSME_bot?start=savanna-hotel) |
| `ten_clinic_01` | Dawa Clinic | clinic | growth | [t.me/kynesSME_bot?start=dawa-clinic](https://t.me/kynesSME_bot?start=dawa-clinic) |
| `ten_realestate_01` | Nyumba Realtors | real_estate | starter | [t.me/kynesSME_bot?start=nyumba-realtors](https://t.me/kynesSME_bot?start=nyumba-realtors) |
| `ten_landlord_01` | Kijani Properties | landlord | starter | [t.me/kynesSME_bot?start=kijani-properties](https://t.me/kynesSME_bot?start=kijani-properties) |
| `ten_retail_01` | Duka Mart | retail | starter | [t.me/kynesSME_bot?start=duka-mart](https://t.me/kynesSME_bot?start=duka-mart) |

### Test Admin Contacts

| Tenant | Admin | Email | Phone |
|---|---|---|---|
| Savanna Hotel | John Kamau | admin@savannahotel.test | +254700100001 |
| Dawa Clinic | Dr. Sarah Otieno | admin@dawaclinic.test | +254700100002 |
| Nyumba Realtors | Grace Muthoni | admin@nyumbarealtors.test | +254700100003 |
| Kijani Properties | James Mwangi | admin@kijaniproperties.test | +254700100004 |
| Duka Mart | Mary Njeri | admin@dukamart.test | +254700100005 |

### End-to-End Test Steps

1. **Connect via deep link** — Tap any deep link above in Telegram
2. **Verify session** — Send `/status` to confirm connected tenant
3. **Quick actions** — Send `/menu` to see domain-specific actions
4. **Search** — Send `/find hotel` to search for businesses
5. **Switch** — Send `/switch` to disconnect and try another tenant
6. **Web chat** — Visit `https://kynes-map.pmutua.workers.dev/api/chat/{tenant-slug}/info` (e.g., `savanna-hotel`)

### API Verification

```powershell
# Health check
Invoke-RestMethod -Uri "https://kynes-map.pmutua.workers.dev/api/health"

# Verify tenant exists (web chat info endpoint)
Invoke-RestMethod -Uri "https://kynes-map.pmutua.workers.dev/api/chat/savanna-hotel/info"
Invoke-RestMethod -Uri "https://kynes-map.pmutua.workers.dev/api/chat/dawa-clinic/info"
Invoke-RestMethod -Uri "https://kynes-map.pmutua.workers.dev/api/chat/duka-mart/info"
```

## License

Proprietary — All rights reserved.
