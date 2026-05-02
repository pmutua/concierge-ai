# Terraform — Concierge AI Infrastructure

Infrastructure as Code for provisioning Cloudflare resources used by the Concierge AI platform.
Terraform manages **backend infrastructure only** — frontend apps deploy to Netlify separately.

## Architecture

```
Terraform (this dir)          Wrangler (packages/worker)       CI/CD (GitHub Actions)
─────────────────────         ───────────────────────────      ─────────────────────
D1, KV, R2, Queues     →     inject-tf-outputs.sh patches →   ci.yml deploys worker
Access, Rate Limits           wrangler.jsonc with real IDs     infrastructure.yml applies TF
Monitoring, Domains           Worker code + secrets            on infra/ changes
```

## Resources Managed

| File               | Resource                | Terraform Resource                           | Description                                    |
| ------------------ | ----------------------- | -------------------------------------------- | ---------------------------------------------- |
| `d1.tf`            | D1 Database             | `cloudflare_d1_database`                     | Platform data (tenants, subscribers, payments) |
| `kv.tf`            | KV Namespace (cache)    | `cloudflare_workers_kv_namespace`            | Response cache                                 |
| `kv.tf`            | KV Namespace (sessions) | `cloudflare_workers_kv_namespace`            | Session storage                                |
| `r2.tf`            | R2 Bucket               | `cloudflare_r2_bucket`                       | File storage (exports, logs)                   |
| `r2-policies.tf`   | R2 CORS                 | `cloudflare_r2_bucket_cors`                  | Cross-origin access for admin UI               |
| `r2-policies.tf`   | R2 Lifecycle            | `cloudflare_r2_bucket_lifecycle`             | Auto-expire temp files and old logs            |
| `queues.tf`        | Queue (webhooks)        | `cloudflare_queue`                           | Webhook processing queue                       |
| `queues.tf`        | Queue (analytics)       | `cloudflare_queue`                           | Analytics aggregation queue                    |
| `worker.tf`        | Worker Domain           | `cloudflare_workers_custom_domain`           | Main worker custom domain                      |
| `worker.tf`        | Event-Bridge Domain     | `cloudflare_workers_custom_domain`           | SSE worker custom domain                       |
| `access.tf`        | Access Application      | `cloudflare_zero_trust_access_application`   | Zero Trust admin UI protection                 |
| `access.tf`        | Access Policy           | `cloudflare_zero_trust_access_policy`        | Email domain allow (bound to app)              |
| `access.tf`        | Service Tokens          | `cloudflare_zero_trust_access_service_token` | CI/CD and A2A authentication                   |
| `rate-limiting.tf` | Rate Limits (5 rules)   | `cloudflare_rate_limit`                      | Webhook, admin, AI, chat, Daraja               |
| `monitoring.tf`    | Notification Policies   | `cloudflare_notification_policy`             | Error and usage alerts                         |

> **Note:** Cron triggers are managed by `wrangler.jsonc`, not Terraform (see `cron.tf` comment).

## Quick Start

### Prerequisites

1. **Create R2 state bucket** (one-time, before `terraform init`):
   ```bash
   npx wrangler r2 bucket create concierge-terraform-state
   ```
2. **Create R2 API token** for state backend (S3-compatible):
   - Go to Cloudflare dashboard → R2 → Manage R2 API Tokens
   - Create token with read/write on `concierge-terraform-state`
3. **Set backend credentials** (R2 uses S3 protocol, hence `AWS_*` names):
   ```bash
   export AWS_ACCESS_KEY_ID=<R2 token ID>
   export AWS_SECRET_ACCESS_KEY=<R2 token secret>
   export AWS_ENDPOINT_URL_S3=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   ```

### First Deploy

```bash
cd infra/

# 1. Initialize (connects to R2 state backend)
terraform init

# 2. Configure
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your Cloudflare credentials

# 3. Preview
terraform plan

# 4. Apply
terraform apply

# 5. Inject resource IDs into wrangler.jsonc
bash scripts/inject-tf-outputs.sh

# 6. Deploy worker
cd ../packages/worker
npm run db:migrate:remote
npx wrangler deploy

# 7. Set worker secrets
npx wrangler secret put WHATSAPP_VERIFY_TOKEN
npx wrangler secret put WHATSAPP_API_TOKEN
# ... etc
```

## Using the Makefile

```bash
cd infra/

make help              # Show all targets
make init              # terraform init
make plan ENV=staging  # Plan for staging
make apply             # Apply saved plan
make output            # Show outputs
make inject            # Auto-patch wrangler.jsonc with terraform IDs
make deploy            # inject → migrate D1 → deploy worker
make secrets           # Set worker secrets interactively
make wrangler-ids      # Print IDs for wrangler.jsonc (manual copy)
make staging           # Full staging deploy pipeline
make production        # Full production deploy (with confirmation)
```

## CI/CD Integration

Two GitHub Actions workflows handle infrastructure and code:

| Workflow             | Triggers                          | What it does                                                                 |
| -------------------- | --------------------------------- | ---------------------------------------------------------------------------- |
| `ci.yml`             | All pushes/PRs                    | Typecheck, test, build UI, changed-file Prettier check, deploy on main       |
| `infrastructure.yml` | Manual only (`workflow_dispatch`) | Terraform fmt + validate; full plan only when backend secrets are configured |

`ci.yml` intentionally checks formatting only for changed `ts`, `tsx`, `json`, and `md` files. The repository has historical formatting drift, so changed-file checking prevents unrelated files from blocking focused PRs while still requiring new edits to be formatted.

`infrastructure.yml` automatic push/PR triggers are currently disabled. Run it manually from the GitHub Actions UI when you want infra validation. Because the `apply` job is still gated to `main` push events, the current manual workflow validates and plans but does not auto-apply.

`infrastructure.yml` supports two validation modes:

- Without R2/Cloudflare secrets: runs `terraform fmt -check -recursive`, `terraform init -backend=false`, and `terraform validate`.
- With R2/Cloudflare secrets: runs backend `terraform init`, `terraform validate`, `terraform plan`, and applies on approved `main` pushes.

### GitHub Secrets for Deploy and Full Terraform Plan

| Secret                       | Purpose                                       |
| ---------------------------- | --------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`       | Worker deploy + Terraform provider            |
| `CLOUDFLARE_ACCOUNT_ID`      | Account identifier                            |
| `R2_STATE_ACCESS_KEY_ID`     | R2 API token for Terraform state backend      |
| `R2_STATE_SECRET_ACCESS_KEY` | R2 API secret for Terraform state backend     |
| `CLOUDFLARE_ZONE_ID`         | Zone ID (optional — omit for `*.workers.dev`) |
| `CUSTOM_DOMAIN`              | Custom domain (optional)                      |
| `ACCESS_EMAIL_DOMAIN`        | Email domain for Access policy (optional)     |
| `NOTIFICATION_EMAIL`         | Alert recipient (optional)                    |

If the required R2 or Cloudflare secrets are absent, CI skips real Terraform planning instead of failing at backend initialization. This keeps fork/PR validation safe while preserving full infrastructure plans for configured trusted environments.

`.env.example` at the repository root lists the same GitHub Actions secrets, Worker secrets, UI env vars, and Terraform variables as a blank inventory. Do not put real values in `.env.example` or commit local `.env` files.

### Required GitHub Environment

Create a `production` environment with **required reviewers** for the terraform apply approval gate.

> **Why `AWS_*` vars?** R2 is S3-compatible. Terraform's `backend "s3"` expects AWS-style
> credentials. The actual values are Cloudflare R2 tokens — no AWS account needed.

## Environment Management

Use Terraform workspaces + env-specific tfvars for staging vs production:

```bash
# Staging
terraform workspace new staging
terraform workspace select staging
terraform apply -var-file=staging.tfvars

# Production
terraform workspace new production
terraform workspace select production
terraform apply -var-file=production.tfvars
```

Key differences between environments:

| Setting                  | Staging               | Production             |
| ------------------------ | --------------------- | ---------------------- |
| `rate_limit_action_mode` | `simulate` (log only) | `ban` (actually block) |
| R2 lifecycle retention   | 30 days               | 90 days                |
| Notification policies    | Optional              | Required               |
| Custom domain            | Optional              | Required               |

See `staging.tfvars.example` and `production.tfvars.example` for templates.

## File Structure

```
infra/
├── main.tf                      # Provider config, R2 state backend, locals
├── variables.tf                 # All input variables
├── outputs.tf                   # All outputs (resource IDs for wrangler)
├── d1.tf                        # D1 database
├── kv.tf                        # KV namespaces
├── r2.tf                        # R2 bucket
├── r2-policies.tf               # R2 CORS + lifecycle rules
├── queues.tf                    # Cloudflare Queues
├── worker.tf                    # Worker + event-bridge custom domains
├── access.tf                    # Zero Trust Access (app, policy, tokens)
├── rate-limiting.tf             # API rate limits (5 rules)
├── monitoring.tf                # Notification policies
├── cron.tf                      # Empty — crons managed by wrangler.jsonc
├── scripts/
│   └── inject-tf-outputs.sh     # Patches wrangler.jsonc with terraform IDs
├── Makefile                     # Automation targets
├── terraform.tfvars.example     # General template
├── staging.tfvars.example       # Staging config template
├── production.tfvars.example    # Production config template
└── README.md                    # This file
```

## Secrets Strategy

Worker secrets are **not** managed by Terraform (Cloudflare provider v5 does not
have a standalone `cloudflare_workers_secret` resource). Instead:

1. **Local dev**: Set in `.dev.vars` (gitignored)
2. **Staging/Production**: Use `wrangler secret put <NAME>` or `make secrets`
3. **CI/CD**: Use GitHub Actions secrets → `wrangler secret put` in workflow

Secrets tracked in `variables.tf` (for documentation/inventory, not deployment):

- `whatsapp_verify_token`, `whatsapp_api_token`
- `concierge_internal_secret`, `langopay_a2a_secret`
- `daraja_consumer_key`, `daraja_consumer_secret`, `daraja_shortcode`, `daraja_passkey`, `daraja_callback_secret`
- `telegram_bot_token`, `paystack_secret_key`, `event_bridge_secret`

## Conditional Resources

Several resources only provision when their prerequisites are configured:

| Resource                    | Condition                              |
| --------------------------- | -------------------------------------- |
| Main worker custom domain   | `var.custom_domain != ""`              |
| Event-bridge custom domain  | `var.event_bridge_custom_domain != ""` |
| Access application + policy | `var.zone_id != ""`                    |
| Rate limits (all 5 rules)   | `var.zone_id != ""`                    |
| Notification policies       | `var.notification_email != ""`         |
| Webhook notifications       | `var.notification_webhook_url != ""`   |

## What Terraform Does NOT Manage

| Resource                | Managed by                                                | Why                                                            |
| ----------------------- | --------------------------------------------------------- | -------------------------------------------------------------- |
| Worker code deployment  | `wrangler deploy` via CI                                  | Code changes more frequently than infra                        |
| Event-bridge deployment | `wrangler deploy` via CI                                  | Same reason                                                    |
| Frontend (UI, Admin)    | Netlify                                                   | Different platform; HQ package is reserved but not implemented |
| Cron triggers           | `wrangler.jsonc`                                          | Wrangler owns cron schedule definitions                        |
| Worker secrets          | `wrangler secret put`                                     | No TF resource in provider v5                                  |
| D1 migrations           | `npm run db:migrate:remote --workspace=@concierge/worker` | Schema changes are applied through ordered D1 execute scripts  |
