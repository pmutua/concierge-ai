# =============================================================================
# Concierge AI — Worker Script (Cloudflare Workers)
# =============================================================================
# NOTE: The worker code is deployed via `wrangler deploy`, not Terraform.
# Terraform provisions the supporting infrastructure (D1, KV, R2, Queues)
# and outputs the resource IDs needed by wrangler.jsonc.
#
# If you want Terraform to also deploy the worker script, uncomment below
# and run `npm run build` before `terraform apply`.
# =============================================================================

# Custom domain (optional)
resource "cloudflare_workers_custom_domain" "main" {
  count      = var.custom_domain != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  zone_id    = var.zone_id
  hostname   = var.custom_domain
  service    = var.worker_name
}

# ---------------------------------------------------------------------------
# Event-Bridge Worker — Custom domain (optional)
# ---------------------------------------------------------------------------
resource "cloudflare_workers_custom_domain" "event_bridge" {
  count      = var.event_bridge_custom_domain != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  zone_id    = var.zone_id
  hostname   = var.event_bridge_custom_domain
  service    = var.event_bridge_worker_name
}
