# =============================================================================
# Concierge AI — R2 Bucket CORS & Lifecycle
# =============================================================================

# ---------------------------------------------------------------------------
# CORS — Allow admin UI to upload/download from R2
# ---------------------------------------------------------------------------
resource "cloudflare_r2_bucket_cors" "platform_r2" {
  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.platform_r2.name

  rules = [
    {
      allowed = {
        origins = var.r2_cors_origins
        methods = ["GET", "PUT", "POST", "DELETE", "HEAD"]
        headers = ["Content-Type", "Authorization", "X-Requested-With"]
      }
      max_age_seconds = 3600
    }
  ]
}

# ---------------------------------------------------------------------------
# Lifecycle — Auto-expire temp files and old logs
# ---------------------------------------------------------------------------
resource "cloudflare_r2_bucket_lifecycle" "platform_r2" {
  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.platform_r2.name

  rules = [
    {
      id      = "expire-temp-uploads"
      enabled = true
      conditions = {
        prefix = "tmp/"
      }
      action = {
        type = "Expire"
      }
      expiration = {
        days = 1
      }
    },
    {
      id      = "expire-old-logs"
      enabled = true
      conditions = {
        prefix = "logs/"
      }
      action = {
        type = "Expire"
      }
      expiration = {
        days = local.is_production ? 90 : 30
      }
    },
    {
      id      = "expire-old-exports"
      enabled = true
      conditions = {
        prefix = "exports/"
      }
      action = {
        type = "Expire"
      }
      expiration = {
        days = 30
      }
    }
  ]
}
