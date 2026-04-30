# =============================================================================
# Concierge AI — D1 Database
# =============================================================================

resource "cloudflare_d1_database" "platform_db" {
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-platform"
}
