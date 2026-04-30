# =============================================================================
# Concierge AI — Zero Trust Access (Admin UI + API Protection)
# =============================================================================
# Protects the admin dashboard and API endpoints using Cloudflare Access.
# Requires a zone and domain to be configured.
# =============================================================================

# ---------------------------------------------------------------------------
# Access Application — Admin Dashboard
# ---------------------------------------------------------------------------
resource "cloudflare_zero_trust_access_application" "admin_ui" {
  count      = var.zone_id != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-admin"
  type       = "self_hosted"

  domain                     = var.custom_domain != "" ? var.custom_domain : "${var.worker_name}.${var.zone_id}.workers.dev"
  session_duration           = "24h"
  auto_redirect_to_identity  = true
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "lax"

  allowed_idps = var.access_allowed_idps

  # Bind the email domain policy to this application
  policies = [{
    id         = cloudflare_zero_trust_access_policy.admin_email_domain[0].id
    precedence = 1
  }]
}

# ---------------------------------------------------------------------------
# Access Policy — Allow email domain (reusable, bound to app via `policies`)
# ---------------------------------------------------------------------------
resource "cloudflare_zero_trust_access_policy" "admin_email_domain" {
  count      = var.zone_id != "" ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-admin-email"
  decision   = "allow"

  include = [
    {
      email_domain = {
        domain = var.access_allowed_email_domain
      }
    }
  ]
}

# ---------------------------------------------------------------------------
# Service Token — CI/CD + Agent-to-Agent calls
# ---------------------------------------------------------------------------
resource "cloudflare_zero_trust_access_service_token" "ci_deploy" {
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-ci-deploy"
  duration   = "8760h" # 1 year
}

resource "cloudflare_zero_trust_access_service_token" "a2a_agent" {
  account_id = var.cloudflare_account_id
  name       = "${local.name_prefix}-a2a-agent"
  duration   = "8760h"
}
