# =============================================================================
# Concierge AI — Monitoring & Notification Policies
# =============================================================================
# Alert policies that notify the team when workers fail or hit limits.
# Requires notification mechanism (email, webhook, or PagerDuty).
# =============================================================================

# ---------------------------------------------------------------------------
# Worker error rate — fires when worker errors spike
# ---------------------------------------------------------------------------
resource "cloudflare_notification_policy" "http_origin_errors" {
  count      = var.notification_email != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}: Origin Error Spike"
  alert_type = "http_alert_origin_error"
  enabled    = true

  mechanisms = {
    email = [
      { id = var.notification_email }
    ]
  }

  filters = {
    enabled = ["true"]
  }
}

# ---------------------------------------------------------------------------
# Edge errors — 5xx responses from Cloudflare edge
# ---------------------------------------------------------------------------
resource "cloudflare_notification_policy" "http_edge_errors" {
  count      = var.notification_email != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}: Edge Error Spike"
  alert_type = "http_alert_edge_error"
  enabled    = true

  mechanisms = {
    email = [
      { id = var.notification_email }
    ]
  }

  filters = {
    enabled = ["true"]
  }
}

# ---------------------------------------------------------------------------
# Expiring service tokens — alert before CI/A2A tokens expire
# ---------------------------------------------------------------------------
resource "cloudflare_notification_policy" "expiring_tokens" {
  count      = var.notification_email != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}: Expiring Service Token"
  alert_type = "expiring_service_token_alert"
  enabled    = true

  mechanisms = {
    email = [
      { id = var.notification_email }
    ]
  }

  filters = {
    enabled = ["true"]
  }
}

# ---------------------------------------------------------------------------
# Optional: Webhook integration (PagerDuty, Slack, etc.)
# ---------------------------------------------------------------------------
resource "cloudflare_notification_policy_webhooks" "ops_webhook" {
  count      = var.notification_webhook_url != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}: Ops Webhook"
  url        = var.notification_webhook_url
  secret     = var.notification_webhook_secret
}
