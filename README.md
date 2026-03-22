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
- **Channels**: WhatsApp Business API, Telegram, USSD, Web

## Project Structure

```
kynes-map/                         # Monorepo root
├── .github/workflows/ci.yml      # CI/CD — lint, test, build, deploy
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
│   │   │   ├── ingress/           # Channel adapters, routing, middleware
│   │   │   ├── orchestrator/      # DomainOrchestratorDO (Durable Object)
│   │   │   ├── sub-agents/        # WorkflowSubAgentDO
│   │   │   ├── internal/          # KynesInternalAgentDO
│   │   │   ├── langopay/          # A2A client for payment delegation
│   │   │   ├── routes/            # Hono route modules (admin, webhooks, a2a)
│   │   │   └── queue/             # Queue consumer (webhook events, analytics)
│   │   ├── migrations/            # D1 database schema
│   │   ├── wrangler.jsonc         # Cloudflare Workers config
│   │   └── vitest.config.ts       # Test runner config
│   └── ui/                        # @kynes/ui — React + Vite admin portal
│       └── src/
│           ├── api/               # Typed API client
│           ├── components/        # UI primitives, layout, agentic UX
│           ├── hooks/             # Data-fetching hooks
│           ├── lib/               # Utils & type definitions
│           ├── pages/             # Route pages (lazy-loaded)
│           └── stores/            # Zustand state management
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

## Phase 2 Release Operations

- Runbook: [docs/11-phase-2-release-runbook.md](docs/11-phase-2-release-runbook.md)
- Includes secret checklist, remote migration order, deploy steps, and smoke tests for MCP and Paystack webhook reconciliation.

## Multi-Tenant Model

| Tier | Entity | Example |
|------|--------|---------|
| T1 | Kynes (Platform) | Kynes MAP itself |
| T2 | SME Tenant | Sunrise Properties |
| T3 | End Subscriber | Tenant's customer |

## Domains

Real Estate · Hospitality · Healthcare · Finance/SACCO · Retail · Education · Logistics · Agriculture · Professional Services · Beauty & Wellness

## License

Proprietary — All rights reserved.
