# =============================================================================
# Concierge AI — KV Namespaces
# =============================================================================

resource "cloudflare_workers_kv_namespace" "cache_kv" {
  account_id = var.cloudflare_account_id
  title      = "${local.name_prefix}-cache"
}

resource "cloudflare_workers_kv_namespace" "session_kv" {
  account_id = var.cloudflare_account_id
  title      = "${local.name_prefix}-sessions"
}
