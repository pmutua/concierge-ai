// =============================================================================
// Environment type for the Event Bridge Worker
// =============================================================================

export interface Env {
  // D1 — shared read-only access to Platform DB
  PLATFORM_DB: D1Database;

  // Vars
  ENVIRONMENT: string;
  POLL_INTERVAL_MS?: string;
  ALLOWED_ORIGINS?: string;

  // Secrets
  EVENT_BRIDGE_SECRET: string;
}
