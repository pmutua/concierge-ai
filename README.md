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
kynes-map/
├── docs/                  # Architecture docs, BRD, sequence diagrams
├── migrations/            # D1 database schema
├── src/                   # Backend — Cloudflare Worker
│   ├── index.ts           # Worker entry point (Hono)
│   ├── config/            # Constants & configuration
│   ├── shared/            # Types & utilities (domain-bounded modules)
│   ├── ingress/           # Channel adapters, routing, middleware
│   ├── orchestrator/      # DomainOrchestratorDO (Durable Object)
│   ├── sub-agents/        # WorkflowSubAgentDO
│   ├── internal/          # KynesInternalAgentDO
│   ├── langopay/          # A2A client for payment delegation
│   ├── routes/            # Hono route modules (admin, webhooks, a2a)
│   └── queue/             # Queue consumer (webhook events, analytics)
├── ui/                    # Frontend — React + Vite
│   └── src/
│       ├── api/           # Typed API client
│       ├── components/    # UI primitives, layout, agentic UX
│       ├── hooks/         # Data-fetching hooks
│       ├── lib/           # Utils & type definitions
│       ├── pages/         # Route pages (lazy-loaded)
│       └── stores/        # Zustand state management
├── wrangler.jsonc         # Cloudflare Workers config
├── tsconfig.json          # Backend TypeScript config
└── vitest.config.ts       # Test runner config
```

## Getting Started

```bash
# Install dependencies
npm install
cd ui && npm install && cd ..

# Run locally
npx wrangler dev

# Run UI dev server
cd ui && npm run dev

# Run tests
npx vitest run
```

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
