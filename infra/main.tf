# =============================================================================
# Concierge AI — Terraform Provider Configuration
# =============================================================================

terraform {
  required_version = ">= 1.5"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }

  # Remote state in Cloudflare R2 (S3-compatible)
  # Requires: CLOUDFLARE_ACCOUNT_ID env var or AWS_* creds pointing to R2
  backend "s3" {
    bucket                      = "concierge-terraform-state"
    key                         = "concierge-ai/terraform.tfstate"
    region                      = "auto"
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_region_validation      = true
    skip_requesting_account_id  = true
    skip_s3_checksum            = true
    use_path_style              = true
    # Set via environment:
    #   AWS_ACCESS_KEY_ID     = R2 token ID
    #   AWS_SECRET_ACCESS_KEY = R2 token secret
    #   AWS_ENDPOINT_URL_S3   = https://<ACCOUNT_ID>.r2.cloudflarestorage.com
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# ---------------------------------------------------------------------------
# Locals
# ---------------------------------------------------------------------------

locals {
  name_prefix   = "${var.worker_name}-${var.environment}"
  is_production = var.environment == "production"
}
