# Terraform — Kynes MAP Infrastructure

Infrastructure as Code for provisioning Cloudflare resources used by the Kynes MAP worker.

## Resources Managed

| Resource | Terraform Resource | Binding |
|---|---|---|
| Worker Script | `cloudflare_workers_script` | — |
| D1 Database | `cloudflare_d1_database` | `PLATFORM_DB` |
| KV Namespace (cache) | `cloudflare_workers_kv_namespace` | `CACHE_KV` |
| KV Namespace (sessions) | `cloudflare_workers_kv_namespace` | `SESSION_KV` |
| R2 Bucket | `cloudflare_r2_bucket` | `PLATFORM_R2` |
| Queue (webhooks) | `cloudflare_queue` | `WEBHOOK_QUEUE` |
| Queue (analytics) | `cloudflare_queue` | `ANALYTICS_QUEUE` |
| Worker Domain | `cloudflare_workers_custom_domain` | — |

## Usage

```bash
# First time
cd infra/
cp terraform.tfvars.example terraform.tfvars  # fill in values
terraform init
terraform plan
terraform apply

# After infrastructure is provisioned, update wrangler.jsonc IDs
# then deploy the worker:
cd .. && npm run deploy
```

## Environments

Use Terraform workspaces for staging vs production:

```bash
terraform workspace new staging
terraform workspace new production
terraform workspace select staging
terraform apply -var-file=staging.tfvars
```
