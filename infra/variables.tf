# =============================================================================
# Concierge AI — Terraform Variables
# =============================================================================

variable "cloudflare_api_token" {
  description = "Cloudflare API token with Workers, D1, KV, R2, Queues permissions"
  type        = string
  sensitive   = true
}

variable "cloudflare_account_id" {
  description = "Cloudflare account ID"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "staging"
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Environment must be 'staging' or 'production'."
  }
}

variable "worker_name" {
  description = "Name of the Cloudflare Worker"
  type        = string
  default     = "concierge-ai"
}

variable "custom_domain" {
  description = "Custom domain for the worker (optional)"
  type        = string
  default     = ""
}

variable "zone_id" {
  description = "Cloudflare zone ID for custom domain (required if custom_domain is set)"
  type        = string
  default     = ""
}

# ---------------------------------------------------------------------------
# Secrets — passed to worker as encrypted environment variables
# ---------------------------------------------------------------------------

variable "whatsapp_verify_token" {
  description = "WhatsApp webhook verification token"
  type        = string
  sensitive   = true
  default     = ""
}

variable "whatsapp_api_token" {
  description = "WhatsApp Cloud API token"
  type        = string
  sensitive   = true
  default     = ""
}

variable "cf_access_team_domain" {
  description = "Cloudflare Access team domain (e.g., concierge-ai.cloudflareaccess.com)"
  type        = string
  default     = ""
}

variable "cf_access_aud" {
  description = "Cloudflare Access application audience tag"
  type        = string
  default     = ""
}

variable "concierge_internal_secret" {
  description = "Shared secret for Concierge AI internal agent auth"
  type        = string
  sensitive   = true
  default     = ""
}

variable "langopay_a2a_secret" {
  description = "Shared secret for LangoPay A2A protocol"
  type        = string
  sensitive   = true
  default     = ""
}

# ---------------------------------------------------------------------------
# Zero Trust Access
# ---------------------------------------------------------------------------

variable "access_allowed_email_domain" {
  description = "Email domain allowed through Cloudflare Access (e.g. concierge-ai.co)"
  type        = string
  default     = ""
}

variable "access_allowed_idps" {
  description = "List of identity provider IDs allowed for Access (empty = all)"
  type        = list(string)
  default     = []
}

# ---------------------------------------------------------------------------
# R2 CORS
# ---------------------------------------------------------------------------

variable "r2_cors_origins" {
  description = "Allowed origins for R2 bucket CORS (admin UI URLs)"
  type        = list(string)
  default     = ["http://localhost:5173", "http://localhost:8787"]
}

# ---------------------------------------------------------------------------
# Monitoring
# ---------------------------------------------------------------------------

variable "notification_email" {
  description = "Email address for Cloudflare notification policies (empty = disabled)"
  type        = string
  default     = ""
}

variable "notification_webhook_url" {
  description = "Webhook URL for alerts (Slack, PagerDuty, etc.). Empty = disabled"
  type        = string
  default     = ""
}

variable "notification_webhook_secret" {
  description = "Shared secret for the notification webhook"
  type        = string
  sensitive   = true
  default     = ""
}

# ---------------------------------------------------------------------------
# Rate Limiting
# ---------------------------------------------------------------------------

variable "rate_limit_action_mode" {
  description = "Rate limit action mode: 'simulate' (staging) or 'ban' (production)"
  type        = string
  default     = "simulate"
  validation {
    condition     = contains(["simulate", "ban"], var.rate_limit_action_mode)
    error_message = "Must be 'simulate' or 'ban'."
  }
}

# ---------------------------------------------------------------------------
# Event-Bridge Worker
# ---------------------------------------------------------------------------

variable "event_bridge_worker_name" {
  description = "Name of the event-bridge Cloudflare Worker"
  type        = string
  default     = "concierge-event-bridge"
}

variable "event_bridge_custom_domain" {
  description = "Custom domain for the event-bridge worker (optional)"
  type        = string
  default     = ""
}

# ---------------------------------------------------------------------------
# Additional Secrets (inventory — set via wrangler secret put)
# ---------------------------------------------------------------------------

variable "daraja_consumer_key" {
  description = "M-Pesa Daraja API consumer key"
  type        = string
  sensitive   = true
  default     = ""
}

variable "daraja_consumer_secret" {
  description = "M-Pesa Daraja API consumer secret"
  type        = string
  sensitive   = true
  default     = ""
}

variable "daraja_shortcode" {
  description = "M-Pesa Daraja business shortcode"
  type        = string
  default     = ""
}

variable "daraja_passkey" {
  description = "M-Pesa Daraja STK push passkey"
  type        = string
  sensitive   = true
  default     = ""
}

variable "daraja_callback_secret" {
  description = "HMAC secret for verifying Daraja callback signatures"
  type        = string
  sensitive   = true
  default     = ""
}

variable "telegram_bot_token" {
  description = "Telegram bot token for channel adapter"
  type        = string
  sensitive   = true
  default     = ""
}

variable "paystack_secret_key" {
  description = "Paystack secret key for billing"
  type        = string
  sensitive   = true
  default     = ""
}

variable "event_bridge_secret" {
  description = "Shared secret for event-bridge worker auth"
  type        = string
  sensitive   = true
  default     = ""
}
