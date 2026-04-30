# =============================================================================
# Concierge AI — Terraform Outputs
# =============================================================================
# These values plug directly into wrangler.jsonc after provisioning.
# =============================================================================

# ---------------------------------------------------------------------------
# Data Store IDs (for wrangler.jsonc)
# ---------------------------------------------------------------------------

output "d1_database_id" {
  description = "D1 database ID for wrangler.jsonc → d1_databases[0].database_id"
  value       = cloudflare_d1_database.platform_db.id
}

output "d1_database_name" {
  description = "D1 database name"
  value       = cloudflare_d1_database.platform_db.name
}

output "kv_cache_id" {
  description = "KV namespace ID for wrangler.jsonc → kv_namespaces[0].id (CACHE_KV)"
  value       = cloudflare_workers_kv_namespace.cache_kv.id
}

output "kv_session_id" {
  description = "KV namespace ID for wrangler.jsonc → kv_namespaces[1].id (SESSION_KV)"
  value       = cloudflare_workers_kv_namespace.session_kv.id
}

output "r2_bucket_name" {
  description = "R2 bucket name for wrangler.jsonc → r2_buckets[0].bucket_name"
  value       = cloudflare_r2_bucket.platform_r2.name
}

output "queue_webhook_name" {
  description = "Queue name for wrangler.jsonc → queues.producers[0].queue"
  value       = cloudflare_queue.webhook_queue.queue_name
}

output "queue_analytics_name" {
  description = "Queue name for wrangler.jsonc → queues.producers[1].queue"
  value       = cloudflare_queue.analytics_queue.queue_name
}

# ---------------------------------------------------------------------------
# Access & Security
# ---------------------------------------------------------------------------

output "access_app_aud" {
  description = "Cloudflare Access application audience tag"
  value       = var.zone_id != "" ? cloudflare_zero_trust_access_application.admin_ui[0].aud : "Not configured"
}

output "ci_service_token_client_id" {
  description = "CI/CD service token client ID"
  value       = cloudflare_zero_trust_access_service_token.ci_deploy.client_id
}

output "ci_service_token_client_secret" {
  description = "CI/CD service token client secret (sensitive)"
  value       = cloudflare_zero_trust_access_service_token.ci_deploy.client_secret
  sensitive   = true
}

output "a2a_service_token_client_id" {
  description = "A2A agent service token client ID"
  value       = cloudflare_zero_trust_access_service_token.a2a_agent.client_id
}

output "a2a_service_token_client_secret" {
  description = "A2A agent service token client secret (sensitive)"
  value       = cloudflare_zero_trust_access_service_token.a2a_agent.client_secret
  sensitive   = true
}

# ---------------------------------------------------------------------------
# Domain
# ---------------------------------------------------------------------------

output "custom_domain" {
  description = "Custom domain hostname (if configured)"
  value       = var.custom_domain != "" ? var.custom_domain : "Not configured — using *.workers.dev"
}

output "environment" {
  description = "Current deployment environment"
  value       = var.environment
}

# ---------------------------------------------------------------------------
# Convenience: wrangler.jsonc snippet
# ---------------------------------------------------------------------------

output "wrangler_config_snippet" {
  description = "Copy these IDs into wrangler.jsonc"
  value       = <<-EOT
    ┌──────────────────────────────────────────────────┐
    │  Update wrangler.jsonc with these resource IDs:  │
    ├──────────────────────────────────────────────────┤
    │  D1 database_id : ${cloudflare_d1_database.platform_db.id}
    │  CACHE_KV id    : ${cloudflare_workers_kv_namespace.cache_kv.id}
    │  SESSION_KV id  : ${cloudflare_workers_kv_namespace.session_kv.id}
    │  R2 bucket_name : ${cloudflare_r2_bucket.platform_r2.name}
    │  Webhook queue  : ${cloudflare_queue.webhook_queue.queue_name}
    │  Analytics queue: ${cloudflare_queue.analytics_queue.queue_name}
    └──────────────────────────────────────────────────┘
  EOT
}
