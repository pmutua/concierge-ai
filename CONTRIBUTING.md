# Contributing to Concierge AI

## Quick Start

```bash
git clone <repo-url>
cd concierge-ai
npm ci                    # Install all workspace dependencies
npm test                  # Run 112 tests — must all pass
npm run typecheck         # TypeScript strict — zero errors
```

## Development

```bash
npm run worker:dev        # Backend: local Cloudflare Worker (port 8787)
npm run ui:dev            # Frontend: Vite dev server (port 5173)
```

## Project Structure

```
packages/worker/    # Backend: Cloudflare Workers + Durable Objects
packages/ui/        # Frontend: React + Vite + Tailwind CSS 4
infra/              # Terraform: D1, KV, R2, Queues, Access
.codex/             # Codex agent configuration (subagents, hooks, rules)
```

## Branch Naming

```
feat/<short-name>     # New features
fix/<short-name>      # Bug fixes
test/<short-name>     # Test additions
```

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(booking): add room availability check endpoint

Implement date-range query against D1 bookings table with tenant isolation.

Test: npm test --workspace=@concierge/worker
```

Types: `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`, `ci`
Scopes: `booking`, `mpesa`, `chat`, `nlu`, `rag`, `dashboard`, `auth`, `db`, `webhook`, `receipt`

## Before Submitting

Every change must pass:

1. `npm run typecheck --workspace=@concierge/worker` — exit 0
2. `npm run typecheck --workspace=@concierge/ui` — exit 0
3. `npm test --workspace=@concierge/worker` — all 112+ tests pass

CI also checks Prettier on changed `ts`, `tsx`, `json`, and `md` files. Run `npx prettier --check <changed-files>` or `npm run format:check` before opening broad formatting PRs.

Infrastructure PRs run Terraform format and validate without R2 backend credentials. Full Terraform plan comments and production apply require configured GitHub secrets and production environment approval.

## Code Standards

- TypeScript strict mode (no `any`, no `@ts-ignore`)
- Functions under 40 lines
- Every DB query includes `WHERE tenant_id = ?`
- Parameterized queries only (no string interpolation in SQL)
- New features require at least one test
- Test data uses Kenyan context: `ten_hotel_01`, `+254700000000`, KES amounts

## Architecture Decisions

- **Single domain:** Hotel only (do not add other domains)
- **Durable Objects:** One per hotel×guest conversation (stateful, low latency)
- **M-Pesa payments:** Always via A2A protocol to LangoPay (never call Daraja directly)
- **AI responses:** Workers AI (Llama 3.1 8B) — not external APIs
- **Tenant isolation:** Enforced at DB, route, and Durable Object level

## Using Codex

This project is configured for [OpenAI Codex](https://developers.openai.com/codex):

```bash
# Review your changes
Spawn the reviewer agent to review packages/worker/src/features/

# Add tests
Use the test_writer agent to add tests for <feature>

# Explore before building
Use the explorer agent to find how M-Pesa flows from webhook to database

# Verify current library/platform documentation
Use the docs_researcher agent to verify the correct D1 batch API for Workers

# Prepare a safe commit and PR handoff
Use the gitops agent to inspect the working tree and draft a PR description
```

See `.codex/agents/` for agent definitions, `AGENTS.md` for full context, and `CAPSTONE_SPEC.md` for the structured task specification.

## Environment Setup

### Required

- Node.js 22+
- npm 10.8+

### Optional (for deployment)

- Cloudflare account (Workers, D1, KV, R2)
- Terraform (for infrastructure provisioning)
- M-Pesa sandbox credentials (Safaricom developer portal)
- Telegram bot token (via @BotFather)
