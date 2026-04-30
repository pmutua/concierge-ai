# =============================================================================
# Concierge AI — Rate Limiting
# =============================================================================
# Protects API endpoints from abuse. Requires a zone_id (custom domain).
# NOTE: cloudflare_rate_limit is deprecated in favour of the Ruleset Engine.
# These will be migrated to cloudflare_ruleset when the provider adds full
# rate_limit action support. The resource still works in provider v5.
# =============================================================================

# ---------------------------------------------------------------------------
# Webhook endpoints — 60 req/min per IP (WhatsApp sends bursts)
# ---------------------------------------------------------------------------
resource "cloudflare_rate_limit" "webhook_api" {
  count     = var.zone_id != "" ? 1 : 0
  zone_id   = var.zone_id
  threshold = 60
  period    = 60

  match = {
    request = {
      url_pattern = "*/gateway/webhook*"
      methods     = ["POST"]
    }
    response = {
      statuses       = [200, 201, 202, 204]
      origin_traffic = true
    }
  }

  action = {
    mode    = var.rate_limit_action_mode
    timeout = 60
    response = {
      content_type = "application/json"
      body         = "{\"error\":\"rate_limited\",\"message\":\"Too many requests\"}"
    }
  }
}

# ---------------------------------------------------------------------------
# Admin API — 120 req/min per IP
# ---------------------------------------------------------------------------
resource "cloudflare_rate_limit" "admin_api" {
  count     = var.zone_id != "" ? 1 : 0
  zone_id   = var.zone_id
  threshold = 120
  period    = 60

  match = {
    request = {
      url_pattern = "*/api/admin/*"
      methods     = ["_ALL_"]
    }
    response = {
      statuses       = [200, 201, 202, 204]
      origin_traffic = true
    }
  }

  action = {
    mode    = var.rate_limit_action_mode
    timeout = 60
    response = {
      content_type = "application/json"
      body         = "{\"error\":\"rate_limited\",\"message\":\"Too many requests\"}"
    }
  }
}

# ---------------------------------------------------------------------------
# CopilotKit / AI endpoint — 30 req/min per IP (expensive AI calls)
# ---------------------------------------------------------------------------
resource "cloudflare_rate_limit" "copilot_api" {
  count     = var.zone_id != "" ? 1 : 0
  zone_id   = var.zone_id
  threshold = 30
  period    = 60

  match = {
    request = {
      url_pattern = "*/copilot/*"
      methods     = ["POST"]
    }
    response = {
      statuses       = [200, 201, 202, 204]
      origin_traffic = true
    }
  }

  action = {
    mode    = var.rate_limit_action_mode
    timeout = 120
    response = {
      content_type = "application/json"
      body         = "{\"error\":\"rate_limited\",\"message\":\"Too many AI requests\"}"
    }
  }
}

# ---------------------------------------------------------------------------
# Guest Chat — 45 req/min per IP (public facing)
# ---------------------------------------------------------------------------
resource "cloudflare_rate_limit" "chat_api" {
  count     = var.zone_id != "" ? 1 : 0
  zone_id   = var.zone_id
  threshold = 45
  period    = 60

  match = {
    request = {
      url_pattern = "*/api/chat/*"
      methods     = ["POST"]
    }
    response = {
      statuses       = [200, 201, 202, 204]
      origin_traffic = true
    }
  }

  action = {
    mode    = var.rate_limit_action_mode
    timeout = 60
    response = {
      content_type = "application/json"
      body         = "{\"error\":\"rate_limited\",\"message\":\"Too many chat requests\"}"
    }
  }
}

# ---------------------------------------------------------------------------
# Daraja M-Pesa Callbacks — 100 req/min per IP (Safaricom servers)
# ---------------------------------------------------------------------------
resource "cloudflare_rate_limit" "daraja_callback" {
  count     = var.zone_id != "" ? 1 : 0
  zone_id   = var.zone_id
  threshold = 100
  period    = 60

  match = {
    request = {
      url_pattern = "*/gateway/daraja/*"
      methods     = ["POST"]
    }
    response = {
      statuses       = [200, 201, 202, 204]
      origin_traffic = true
    }
  }

  action = {
    mode    = var.rate_limit_action_mode
    timeout = 60
    response = {
      content_type = "application/json"
      body         = "{\"error\":\"rate_limited\",\"message\":\"Too many callback requests\"}"
    }
  }
}
