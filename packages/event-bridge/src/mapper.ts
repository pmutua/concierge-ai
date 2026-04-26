// =============================================================================
// Audit Log → CLAW3D Office Event Mapper
//
// Transforms Platform D1 audit_log rows into CLAW3D-compatible office events
// that drive agent animations, room transitions, and activity cues in the
// 3D visualization layer.
//
// Event schema follows CLAW3D's EventFrame contract so the office scene
// can consume these events natively through its eventTriggers pipeline.
// =============================================================================

import type { AuditRow } from "./index";
import { resolveAgent } from "./agents";

// ---------------------------------------------------------------------------
// Output: CLAW3D Office Event
// ---------------------------------------------------------------------------
export type OfficeEventType =
  | "agent.working"
  | "agent.thinking"
  | "agent.idle"
  | "agent.streaming"
  | "agent.meeting"
  | "agent.server-room"
  | "agent.desk"
  | "agent.escalation"
  | "agent.payment"
  | "agent.error"
  | "system.heartbeat";

export type OfficeEvent = {
  /** Unique event ID (from audit_log) */
  id: string;
  /** ISO timestamp */
  timestamp: string;
  /** CLAW3D agent ID */
  agentId: string;
  /** Agent display name */
  agentName: string;
  /** Office event type — drives animation selection */
  type: OfficeEventType;
  /** Target room/location in the office */
  destination: string;
  /** Animation name for the 3D character */
  animation: string;
  /** Human-readable activity summary */
  summary: string;
  /** Original audit action */
  action: string;
  /** Tenant context */
  tenantId: string | null;
  /** Additional metadata */
  meta: Record<string, unknown>;
};

// ---------------------------------------------------------------------------
// Action → Office behavior mapping
// ---------------------------------------------------------------------------

type OfficeBehavior = {
  type: OfficeEventType;
  destination: string;
  animation: string;
  summaryTemplate: string;
};

const ACTION_MAP: Record<string, OfficeBehavior> = {
  // -- Chat / Conversation --
  message_received: {
    type: "agent.working",
    destination: "desk",
    animation: "typing",
    summaryTemplate: "Processing incoming message",
  },
  message_sent: {
    type: "agent.streaming",
    destination: "desk",
    animation: "presenting",
    summaryTemplate: "Sent response to customer",
  },
  conversation_created: {
    type: "agent.working",
    destination: "reception",
    animation: "greeting",
    summaryTemplate: "Started new conversation",
  },
  conversation_escalated: {
    type: "agent.escalation",
    destination: "meeting-room",
    animation: "discussing",
    summaryTemplate: "Escalated to human operator",
  },

  // -- Payments --
  payment_initiated: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "working",
    summaryTemplate: "Initiated M-Pesa STK Push",
  },
  payment_completed: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "celebrating",
    summaryTemplate: "Payment confirmed",
  },
  payment_failed: {
    type: "agent.error",
    destination: "finance-room",
    animation: "concerned",
    summaryTemplate: "Payment failed",
  },
  stk_push_sent: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "typing",
    summaryTemplate: "STK Push sent to customer",
  },
  stk_callback_received: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "working",
    summaryTemplate: "Processing STK callback",
  },

  // -- Knowledge Base --
  kb_document_uploaded: {
    type: "agent.working",
    destination: "library",
    animation: "reading",
    summaryTemplate: "Processing new KB document",
  },
  kb_connector_synced: {
    type: "agent.working",
    destination: "library",
    animation: "typing",
    summaryTemplate: "Syncing knowledge connector",
  },
  faq_created: {
    type: "agent.working",
    destination: "library",
    animation: "writing",
    summaryTemplate: "Created new FAQ entry",
  },
  faq_updated: {
    type: "agent.working",
    destination: "library",
    animation: "writing",
    summaryTemplate: "Updated FAQ entry",
  },

  // -- Leads & Analytics --
  lead_scored: {
    type: "agent.thinking",
    destination: "analytics-room",
    animation: "thinking",
    summaryTemplate: "Scoring lead",
  },
  lead_stage_updated: {
    type: "agent.working",
    destination: "analytics-room",
    animation: "presenting",
    summaryTemplate: "Updated lead pipeline stage",
  },
  churn_risk_detected: {
    type: "agent.thinking",
    destination: "analytics-room",
    animation: "concerned",
    summaryTemplate: "Detected churn risk signal",
  },
  analytics_computed: {
    type: "agent.thinking",
    destination: "analytics-room",
    animation: "working",
    summaryTemplate: "Computing analytics",
  },

  // -- Security --
  security_event: {
    type: "agent.error",
    destination: "security-room",
    animation: "alert",
    summaryTemplate: "Security event detected",
  },
  rate_limit_exceeded: {
    type: "agent.error",
    destination: "security-room",
    animation: "alert",
    summaryTemplate: "Rate limit exceeded",
  },
  fraud_signal_detected: {
    type: "agent.error",
    destination: "security-room",
    animation: "investigating",
    summaryTemplate: "Investigating fraud signal",
  },
  kyc_validation: {
    type: "agent.working",
    destination: "security-room",
    animation: "reviewing",
    summaryTemplate: "Running KYC validation",
  },

  // -- Tenant / Admin --
  tenant_created: {
    type: "agent.meeting",
    destination: "meeting-room",
    animation: "celebrating",
    summaryTemplate: "New tenant onboarded",
  },
  tenant_updated: {
    type: "agent.working",
    destination: "desk",
    animation: "typing",
    summaryTemplate: "Updated tenant configuration",
  },
  settings_updated: {
    type: "agent.working",
    destination: "desk",
    animation: "typing",
    summaryTemplate: "Updated settings",
  },

  // -- Domain Operations --
  property_created: {
    type: "agent.working",
    destination: "domain-desk",
    animation: "writing",
    summaryTemplate: "Created property listing",
  },
  viewing_scheduled: {
    type: "agent.working",
    destination: "domain-desk",
    animation: "presenting",
    summaryTemplate: "Scheduled property viewing",
  },
  unit_rent_recorded: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "working",
    summaryTemplate: "Recorded rent payment",
  },
  maintenance_ticket_created: {
    type: "agent.working",
    destination: "domain-desk",
    animation: "typing",
    summaryTemplate: "Created maintenance ticket",
  },
  invoice_processed: {
    type: "agent.working",
    destination: "finance-room",
    animation: "reviewing",
    summaryTemplate: "Processing invoice",
  },
  invoice_approved: {
    type: "agent.meeting",
    destination: "finance-room",
    animation: "celebrating",
    summaryTemplate: "Invoice approved",
  },
  receipt_generated: {
    type: "agent.working",
    destination: "finance-room",
    animation: "writing",
    summaryTemplate: "Generated receipt",
  },
  catalogue_updated: {
    type: "agent.working",
    destination: "domain-desk",
    animation: "typing",
    summaryTemplate: "Updated product catalogue",
  },
  chama_contribution: {
    type: "agent.payment",
    destination: "finance-room",
    animation: "working",
    summaryTemplate: "Recorded chama contribution",
  },
  reminder_sent: {
    type: "agent.working",
    destination: "desk",
    animation: "presenting",
    summaryTemplate: "Sent scheduled reminder",
  },

  // -- Queue / Infrastructure --
  queue_processed: {
    type: "agent.server-room",
    destination: "server-room",
    animation: "working",
    summaryTemplate: "Processed queue message",
  },
  dlq_received: {
    type: "agent.error",
    destination: "server-room",
    animation: "concerned",
    summaryTemplate: "Message moved to dead letter queue",
  },

  // -- Channels --
  channel_created: {
    type: "agent.working",
    destination: "comms-room",
    animation: "typing",
    summaryTemplate: "New channel configured",
  },
  webhook_received: {
    type: "agent.working",
    destination: "server-room",
    animation: "working",
    summaryTemplate: "Webhook received",
  },
};

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

/**
 * Transform a Platform D1 audit_log row into a CLAW3D office event.
 *
 * Returns null if the row can't be meaningfully mapped (unknown actor + action).
 */
export function mapAuditToOfficeEvent(row: AuditRow): OfficeEvent | null {
  const agent = resolveAgent(row.actor_type, row.actor_id, row.action);
  if (!agent) return null;

  // Try exact action match, then prefix match, then fallback
  const behavior =
    ACTION_MAP[row.action] ??
    findPrefixMatch(row.action) ??
    defaultBehavior(row.action);

  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(row.metadata || "{}");
  } catch {
    // ignore malformed JSON
  }

  return {
    id: row.id,
    timestamp: row.created_at,
    agentId: agent.id,
    agentName: agent.name,
    type: behavior.type,
    destination: resolveDestination(behavior.destination, agent.desk),
    animation: behavior.animation,
    summary: behavior.summaryTemplate,
    action: row.action,
    tenantId: row.tenant_id,
    meta,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function findPrefixMatch(action: string): OfficeBehavior | null {
  const lower = action.toLowerCase();
  for (const [key, behavior] of Object.entries(ACTION_MAP)) {
    if (lower.startsWith(key.split("_")[0])) {
      return behavior;
    }
  }
  return null;
}

function defaultBehavior(action: string): OfficeBehavior {
  return {
    type: "agent.working",
    destination: "desk",
    animation: "working",
    summaryTemplate: `${action.replace(/_/g, " ")}`,
  };
}

function resolveDestination(behavior: string, agentDesk: string): string {
  if (behavior === "desk") return agentDesk;
  return behavior;
}
