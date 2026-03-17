# Terraform — Kynes MAP Infrastructure

Infrastructure as Code for provisioning Cloudflare resources used by the Kynes MAP worker.

## Resources Managed

| File | Resource | Terraform Resource | Description |
|---|---|---|---|
| `d1.tf` | D1 Database | `cloudflare_d1_database` | Platform data (tenants, subscribers, payments) |
| `kv.tf` | KV Namespace (cache) | `cloudflare_workers_kv_namespace` | Response cache |
| `kv.tf` | KV Namespace (sessions) | `cloudflare_workers_kv_namespace` | Session storage |
| `r2.tf` | R2 Bucket | `cloudflare_r2_bucket` | File storage (exports, logs) |
| `r2-policies.tf` | R2 CORS | `cloudflare_r2_bucket_cors` | Cross-origin access for admin UI |
| `r2-policies.tf` | R2 Lifecycle | `cloudflare_r2_bucket_lifecycle` | Auto-expire temp files and old logs |
| `queues.tf` | Queue (webhooks) | `cloudflare_queue` | Webhook processing queue |
| `queues.tf` | Queue (analytics) | `cloudflare_queue` | Analytics aggregation queue |
| `worker.tf` | Worker Domain | `cloudflare_workers_custom_domain` | Custom domain binding |
| `access.tf` | Access Application | `cloudflare_zero_trust_access_application` | Zero Trust admin UI protection |
| `access.tf` | Access Policy | `cloudflare_zero_trust_access_policy` | Email domain allow policy |
| `access.tf` | Service Tokens | `cloudflare_zero_trust_access_service_token` | CI/CD and A2A authentication |
| `rate-limiting.tf` | Rate Limits | `cloudflare_rate_limit` | API abuse protection |
| `monitoring.tf` | Notification Policies | `cloudflare_notification_policy` | Error and usage alerts |
| `cron.tf` | Cron Triggers | `cloudflare_workers_cron_trigger` | Scheduled tasks |

## Quick Start

```bash
cd infra/

# 1. Initialize
terraform init

# 2. Configure
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your Cloudflare credentials

# 3. Preview
terraform plan -var-file=terraform.tfvars

# 4. Apply
terraform apply -var-file=terraform.tfvars

# 5. Copy resource IDs to wrangler.jsonc
terraform output wrangler_config_snippet

# 6. Set worker secrets
cd ../packages/worker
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
make secrets           # Set worker secrets interactively
make wrangler-ids      # Print IDs for wrangler.jsonc
make staging           # Full staging deploy pipeline
make production        # Full production deploy (with confirmation)
```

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

See `staging.tfvars.example` and `production.tfvars.example` for templates.

## File Structure

```
infra/
├── main.tf                      # Provider config, locals
├── variables.tf                 # All input variables
├── outputs.tf                   # All outputs (resource IDs, snippets)
├── d1.tf                        # D1 database
├── kv.tf                        # KV namespaces
├── r2.tf                        # R2 bucket
├── r2-policies.tf               # R2 CORS + lifecycle rules
├── queues.tf                    # Cloudflare Queues
├── worker.tf                    # Worker custom domain
├── access.tf                    # Zero Trust Access (app, policy, tokens)
├── rate-limiting.tf             # API rate limits
├── monitoring.tf                # Notification policies
├── cron.tf                      # Cron triggers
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

## Conditional Resources

Several resources only provision when their prerequisites are configured:

| Resource | Condition |
|---|---|
| Custom domain | `var.custom_domain != ""` |
| Access application | `var.zone_id != ""` |
| Rate limits | `var.zone_id != ""` |
| Notification policies | `var.notification_email != ""` |
| Webhook notifications | `var.notification_webhook_url != ""` |
