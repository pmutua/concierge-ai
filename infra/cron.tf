# =============================================================================
# Concierge AI — Worker Cron Triggers
# =============================================================================
# REMOVED: Cron schedules are managed exclusively in wrangler.jsonc to avoid
# duplication and drift. Wrangler always overwrites Terraform-managed crons
# on deploy, making this file a no-op.
#
# Current schedules (in packages/worker/wrangler.jsonc):
#   - "0 3 * * *"    → Daily reminder engine
#   - "*/5 * * * *"  → Autonomous payment reconciliation
# =============================================================================
