// =============================================================================
// Audit Log → Hotel Office Event Mapper
//
// Transforms Platform D1 audit_log rows into office events that drive
// agent animations, room transitions, and activity cues in the 3D
// hotel back-office visualization.
//
// Event schema follows the EventFrame contract so the office scene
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
    destination: "reception",
    animation: "typing",
    summaryTemplate: "Guest message received",
  },
  message_sent: {
    type: "agent.streaming",
    destination: "reception",
    animation: "presenting",
    summaryTemplate: "Sent reply to guest",
  },
  conversation_created: {
    type: "agent.working",
    destination: "reception",
    animation: "greeting",
    summaryTemplate: "New guest conversation started",
  },
  conversation_escalated: {
    type: "agent.escalation",
    destination: "gm-office",
    animation: "discussing",
    summaryTemplate: "Escalated to human staff",
  },

  // -- Bookings --
  booking_created: {
    type: "agent.working",
    destination: "reservations",
    animation: "writing",
    summaryTemplate: "New booking created",
  },
  booking_confirmed: {
    type: "agent.meeting",
    destination: "reservations",
    animation: "celebrating",
    summaryTemplate: "Booking confirmed",
  },
  booking_cancelled: {
    type: "agent.error",
    destination: "reservations",
    animation: "concerned",
    summaryTemplate: "Booking cancelled",
  },
  check_availability: {
    type: "agent.thinking",
    destination: "reservations",
    animation: "thinking",
    summaryTemplate: "Checking room availability",
  },
  room_selected: {
    type: "agent.working",
    destination: "reservations",
    animation: "presenting",
    summaryTemplate: "Guest selected room",
  },

  // -- Payments --
  payment_initiated: {
    type: "agent.payment",
    destination: "cashier",
    animation: "working",
    summaryTemplate: "Initiated M-Pesa STK Push",
  },
  payment_completed: {
    type: "agent.payment",
    destination: "cashier",
    animation: "celebrating",
    summaryTemplate: "Payment confirmed — KES received",
  },
  payment_failed: {
    type: "agent.error",
    destination: "cashier",
    animation: "concerned",
    summaryTemplate: "Payment failed",
  },
  stk_push_sent: {
    type: "agent.payment",
    destination: "cashier",
    animation: "typing",
    summaryTemplate: "STK Push sent to guest phone",
  },
  stk_callback_received: {
    type: "agent.payment",
    destination: "cashier",
    animation: "working",
    summaryTemplate: "Processing M-Pesa callback",
  },
  receipt_generated: {
    type: "agent.working",
    destination: "cashier",
    animation: "writing",
    summaryTemplate: "Receipt generated for guest",
  },

  // -- Knowledge Base --
  kb_document_uploaded: {
    type: "agent.working",
    destination: "back-office",
    animation: "reading",
    summaryTemplate: "Processing hotel policy document",
  },
  kb_connector_synced: {
    type: "agent.working",
    destination: "back-office",
    animation: "typing",
    summaryTemplate: "Syncing knowledge base",
  },
  faq_created: {
    type: "agent.working",
    destination: "back-office",
    animation: "writing",
    summaryTemplate: "New FAQ: guest query answered",
  },
  faq_updated: {
    type: "agent.working",
    destination: "back-office",
    animation: "writing",
    summaryTemplate: "Updated hotel FAQ",
  },

  // -- Revenue & Analytics --
  lead_scored: {
    type: "agent.thinking",
    destination: "revenue-office",
    animation: "thinking",
    summaryTemplate: "Scoring booking lead",
  },
  lead_stage_updated: {
    type: "agent.working",
    destination: "revenue-office",
    animation: "presenting",
    summaryTemplate: "Updated booking pipeline",
  },
  churn_risk_detected: {
    type: "agent.thinking",
    destination: "revenue-office",
    animation: "concerned",
    summaryTemplate: "Guest cancellation risk detected",
  },
  analytics_computed: {
    type: "agent.thinking",
    destination: "revenue-office",
    animation: "working",
    summaryTemplate: "Computing occupancy analytics",
  },

  // -- Security --
  security_event: {
    type: "agent.error",
    destination: "security-booth",
    animation: "alert",
    summaryTemplate: "Security event detected",
  },
  rate_limit_exceeded: {
    type: "agent.error",
    destination: "security-booth",
    animation: "alert",
    summaryTemplate: "Rate limit exceeded",
  },
  fraud_signal_detected: {
    type: "agent.error",
    destination: "security-booth",
    animation: "investigating",
    summaryTemplate: "Investigating suspicious activity",
  },

  // -- Tenant / Admin --
  tenant_created: {
    type: "agent.meeting",
    destination: "gm-office",
    animation: "celebrating",
    summaryTemplate: "New hotel onboarded",
  },
  tenant_updated: {
    type: "agent.working",
    destination: "gm-office",
    animation: "typing",
    summaryTemplate: "Updated hotel configuration",
  },
  settings_updated: {
    type: "agent.working",
    destination: "gm-office",
    animation: "typing",
    summaryTemplate: "Updated settings",
  },

  // -- Guest Services --
  special_request: {
    type: "agent.working",
    destination: "guest-lounge",
    animation: "presenting",
    summaryTemplate: "Handling special request",
  },
  complaint: {
    type: "agent.escalation",
    destination: "guest-lounge",
    animation: "discussing",
    summaryTemplate: "Addressing guest complaint",
  },
  airport_pickup_scheduled: {
    type: "agent.working",
    destination: "lobby",
    animation: "presenting",
    summaryTemplate: "Airport pickup arranged",
  },

  // -- Queue / Infrastructure --
  queue_processed: {
    type: "agent.server-room",
    destination: "server-room",
    animation: "working",
    summaryTemplate: "Processed background job",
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
    destination: "reception",
    animation: "typing",
    summaryTemplate: "New channel configured",
  },
  webhook_received: {
    type: "agent.working",
    destination: "reception",
    animation: "working",
    summaryTemplate: "Webhook received",
  },
};

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

/**
 * Transform a Platform D1 audit_log row into a hotel office event.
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
