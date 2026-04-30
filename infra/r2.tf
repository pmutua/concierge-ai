# =============================================================================
# Concierge AI — R2 Bucket
# =============================================================================

resource "cloudflare_r2_bucket" "platform_r2" {
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-platform"
  location   = "WEUR"
}
