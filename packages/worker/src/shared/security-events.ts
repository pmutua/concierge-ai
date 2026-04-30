// =============================================================================
// Concierge AI — Security Event Taxonomy
// =============================================================================
// Canonical security event types from §19 of technical design.
// All security-relevant events are emitted through this module for
// consistent formatting, audit trail, and queue dispatch.
// =============================================================================

import type { Env } from "./types";
import { generateEntityId } from "./utils";
import { log } from "./utils/logging";

// ---------------------------------------------------------------------------
// Event Type Enum
// ---------------------------------------------------------------------------

export const SecurityEventType = {
  PIN_DISCLOSURE_ATTEMPT: "PIN_DISCLOSURE_ATTEMPT",
  HIGH_FREQUENCY_PIN_ATTEMPT: "HIGH_FREQUENCY_PIN_ATTEMPT",
  PAYMENT_POLICY_DENIED: "PAYMENT_POLICY_DENIED",
  PAYMENT_RISK_ESCALATED: "PAYMENT_RISK_ESCALATED",
  PAYMENT_CALLBACK_DELAY: "PAYMENT_CALLBACK_DELAY",
  FRAUD_BLOCK_TRIGGERED: "FRAUD_BLOCK_TRIGGERED",
  A2A_AUTH_FAILURE: "A2A_AUTH_FAILURE",
  MCP_SCOPE_DENIED: "MCP_SCOPE_DENIED",
  TENANT_AUTHZ_DENIED: "TENANT_AUTHZ_DENIED",
  // Admin action audit events
  ADMIN_PERMISSION_DENIED: "ADMIN_PERMISSION_DENIED",
  TEAM_MEMBER_INVITED: "TEAM_MEMBER_INVITED",
  TEAM_MEMBER_SUSPENDED: "TEAM_MEMBER_SUSPENDED",
  TEAM_ROLE_CHANGED: "TEAM_ROLE_CHANGED",
  BILLING_PLAN_CHANGED: "BILLING_PLAN_CHANGED",
  CHANNEL_CONFIGURED: "CHANNEL_CONFIGURED",
  PAYMENT_RETRIED: "PAYMENT_RETRIED",
  TENANT_SETTINGS_CHANGED: "TENANT_SETTINGS_CHANGED",
} as const;

export type SecurityEventTypeValue =
  (typeof SecurityEventType)[keyof typeof SecurityEventType];

// ---------------------------------------------------------------------------
// Event Payload
// ---------------------------------------------------------------------------

export interface SecurityEvent {
  type: SecurityEventTypeValue;
  tenantId: string | null | undefined;
  actorType: "system" | "admin" | "subscriber" | "agent";
  actorId: string;
  correlationId?: string;
  metadata: Record<string, unknown>;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// SHA-256 helper for PII hashing
// ---------------------------------------------------------------------------

export async function hashPii(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ---------------------------------------------------------------------------
// Emit a security event — writes to audit_log and dispatches to queue
// ---------------------------------------------------------------------------

export async function emitSecurityEvent(
  env: Env,
  event: SecurityEvent,
): Promise<void> {
  const actorIdHash = await hashPii(event.actorId);

  // 1. Persist to audit_log with hashed actor_id
  try {
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log
       (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        generateEntityId("sec"),
        event.tenantId,
        event.actorType,
        actorIdHash,
        event.type,
        "security_event",
        event.correlationId ?? null,
        JSON.stringify({
          ...event.metadata,
          correlationId: event.correlationId,
          timestamp: event.timestamp,
        }),
      )
      .run();
  } catch (err) {
    log("error", "Failed to persist security event", {
      type: event.type,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // 2. Dispatch to queue for downstream processing (alerting, dashboards)
  try {
    await env.WEBHOOK_QUEUE.send({
      type: event.type,
      tenantId: event.tenantId,
      actorType: event.actorType,
      actorIdHash,
      correlationId: event.correlationId,
      metadata: event.metadata,
      timestamp: event.timestamp,
    });
  } catch {
    // Queue failures are non-fatal — audit_log is the source of truth
    log("warn", "Failed to queue security event", { type: event.type });
  }

  log("warn", `Security event: ${event.type}`, {
    tenantId: event.tenantId,
    correlationId: event.correlationId,
    ...event.metadata,
  });
}
