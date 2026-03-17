# =============================================================================
# Kynes MAP — Terraform Provider Configuration
# =============================================================================

terraform {
  required_version = ">= 1.5"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }

  # Remote state — uncomment and configure for team use
  # backend "s3" {
  #   bucket = "kynes-terraform-state"
  #   key    = "kynes-map/terraform.tfstate"
  #   region = "auto"
  #   # For Cloudflare R2 backend:
  #   # endpoint = "https://<ACCOUNT_ID>.r2.cloudflarestorage.com"
  # }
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
