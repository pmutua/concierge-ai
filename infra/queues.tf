# =============================================================================
# Concierge AI — Queues
# =============================================================================

resource "cloudflare_queue" "webhook_queue" {
  account_id = var.cloudflare_account_id
  queue_name = "${local.name_prefix}-webhooks"
}

resource "cloudflare_queue" "analytics_queue" {
  account_id = var.cloudflare_account_id
  queue_name = "${local.name_prefix}-analytics"
}
