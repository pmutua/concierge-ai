# =============================================================================
# Kynes MAP — Worker Cron Triggers
# =============================================================================
# Scheduled tasks for the worker. These trigger the worker's scheduled()
# handler at specified intervals.
# =============================================================================

resource "cloudflare_workers_cron_trigger" "daily_analytics" {
  account_id  = var.cloudflare_account_id
  script_name = var.worker_name

  schedules = [
    { cron = "0 3 * * *" },    # Daily at 03:00 UTC — aggregate analytics
    { cron = "*/15 * * * *" }, # Every 15 min — health check
  ]
}
