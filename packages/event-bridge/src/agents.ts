// =============================================================================
// Concierge AI — Hotel Staff Agent Registry
//
// Virtual hotel back-office — 10 agents, 1 floor, 4 departments.
// Each agent maps to a hotel role that lights up during guest interactions.
//
// Reporting structure:
//
//   YOU (Hotel Owner) — watches everything from HQ
//   └── Amani (General Manager) — oversight, approvals, escalations
//        ├── FRONT OFFICE — Zuri (Front Desk), Jabali (Concierge AI)
//        ├── HOUSEKEEPING — Imani (Rooms Manager), Baraka (Night Auditor)
//        ├── REVENUE — Nia (Revenue Manager), Lango (Payment Agent)
//        └── GUEST SERVICES — Fadhili (Guest Relations), Maarifa (Knowledge),
//                             Usalama (Security)
//
// =============================================================================

export type ConciergePod = "management" | "front-office" | "housekeeping" | "revenue" | "guest-services";

export type ConciergeAgent = {
  id: string;
  name: string;
  role: string;
  desk: string;
  avatar: string;
  pod: ConciergePod;
  /** Who this agent reports to (agent id). null = reports to owner. */
  reportsTo: string | null;
  /** Maps to actor_type + actor_id patterns in audit_log */
  matchPatterns: string[];
};

/**
 * The Concierge AI hotel team — 10 agents across 4 departments.
 *
 * Maps to a virtual hotel back-office. When a guest messages on WhatsApp
 * or Telegram, you see the Front Desk agent light up, then Concierge AI
 * processes the booking, Payment Agent handles M-Pesa, and Guest Relations
 * sends confirmation. All animated in real-time.
 *
 * Each agent maps to one or more actor patterns from the audit_log table.
 */
export const CONCIERGE_AGENTS: ConciergeAgent[] = [
  // =========================================================================
  // MANAGEMENT (1) — GM office
  // =========================================================================
  {
    id: "hotel-gm",
    name: "Amani",
    role: "General Manager",
    desk: "gm-desk",
    avatar: "🏨",
    pod: "management",
    reportsTo: null,
    matchPatterns: [
      "ConciergeInternalAgentDO", "system:platform", "ceo_agent",
      "compliance_agent", "audit_review", "tenant_create",
      "settings_updated", "tenant_updated",
    ],
  },

  // =========================================================================
  // FRONT OFFICE (2) — reception & guest intake
  // =========================================================================
  {
    id: "hotel-frontdesk",
    name: "Zuri",
    role: "Front Desk",
    desk: "reception-1",
    avatar: "🛎️",
    pod: "front-office",
    reportsTo: "hotel-gm",
    matchPatterns: [
      "whatsapp", "channel:whatsapp", "telegram", "channel:telegram",
      "channel:web", "webhook_", "message_received", "conversation_created",
      "DomainOrchestratorDO", "orchestrator",
    ],
  },
  {
    id: "hotel-concierge",
    name: "Jabali",
    role: "Concierge AI",
    desk: "reception-2",
    avatar: "🤖",
    pod: "front-office",
    reportsTo: "hotel-frontdesk",
    matchPatterns: [
      "WorkflowSubAgentDO", "sub_agent", "agent:workflow",
      "message_sent", "chat_", "conversation_",
      "check_availability", "get_price", "make_booking",
      "amenities_query", "special_request",
    ],
  },

  // =========================================================================
  // HOUSEKEEPING (2) — rooms & maintenance
  // =========================================================================
  {
    id: "hotel-rooms",
    name: "Imani",
    role: "Rooms Manager",
    desk: "housekeeping-1",
    avatar: "🛏️",
    pod: "housekeeping",
    reportsTo: "hotel-gm",
    matchPatterns: [
      "booking_", "room_", "check_in", "checkout",
      "availability_", "occupancy_", "maintenance_",
      "hotel", "hospitality",
    ],
  },
  {
    id: "hotel-nightaudit",
    name: "Baraka",
    role: "Night Auditor",
    desk: "housekeeping-2",
    avatar: "🌙",
    pod: "housekeeping",
    reportsTo: "hotel-rooms",
    matchPatterns: [
      "cron_", "alarm_", "queue_", "DLQ", "dlq_",
      "Queue", "worker_", "do_", "report_",
      "analytics_computed", "revenue_",
    ],
  },

  // =========================================================================
  // REVENUE (2) — payments & pricing
  // =========================================================================
  {
    id: "hotel-revenue",
    name: "Nia",
    role: "Revenue Manager",
    desk: "revenue-1",
    avatar: "📊",
    pod: "revenue",
    reportsTo: "hotel-gm",
    matchPatterns: [
      "analytics", "lead_", "metric", "mrr_",
      "pricing_", "rate_", "forecast_",
      "billing", "subscription", "invoice_",
    ],
  },
  {
    id: "hotel-payments",
    name: "Lango",
    role: "Payment Agent",
    desk: "revenue-2",
    avatar: "💰",
    pod: "revenue",
    reportsTo: "hotel-revenue",
    matchPatterns: [
      "LangoPay", "langopay", "daraja", "mpesa",
      "stk_", "payment_", "transaction_", "a2a_",
      "receipt_", "deposit_",
    ],
  },

  // =========================================================================
  // GUEST SERVICES (4) — experience, knowledge, security
  // =========================================================================
  {
    id: "hotel-guestrel",
    name: "Fadhili",
    role: "Guest Relations",
    desk: "guest-services-1",
    avatar: "⭐",
    pod: "guest-services",
    reportsTo: "hotel-gm",
    matchPatterns: [
      "cs_agent", "support_escalation", "complaint",
      "feedback_", "ticket_", "nps_",
      "cancellation_", "special_request", "talk_to_human",
    ],
  },
  {
    id: "hotel-knowledge",
    name: "Maarifa",
    role: "Knowledge Base",
    desk: "guest-services-2",
    avatar: "📚",
    pod: "guest-services",
    reportsTo: "hotel-guestrel",
    matchPatterns: [
      "kb_", "rag_", "faq_", "connector_",
      "document_", "upload_", "checkout_query",
      "check_in_query", "amenities_query",
    ],
  },
  {
    id: "hotel-security",
    name: "Usalama",
    role: "Security",
    desk: "guest-services-3",
    avatar: "🛡️",
    pod: "guest-services",
    reportsTo: "hotel-gm",
    matchPatterns: [
      "security_", "fraud_", "rate_limit",
      "auth_", "access_", "pin_redact",
    ],
  },
  {
    id: "hotel-transport",
    name: "Safari",
    role: "Transport & Logistics",
    desk: "guest-services-4",
    avatar: "🚐",
    pod: "guest-services",
    reportsTo: "hotel-guestrel",
    matchPatterns: [
      "airport_pickup", "transport_", "shuttle_",
      "request_airport_pickup", "logistics_",
    ],
  },
];

// -- Reporting chain helpers ------------------------------------------------

/** Build the full reporting chain from an agent up to the CEO. */
export function getReportingChain(agentId: string): ConciergeAgent[] {
  const chain: ConciergeAgent[] = [];
  let current = CONCIERGE_AGENTS.find((a) => a.id === agentId);
  while (current) {
    chain.push(current);
    current = current.reportsTo
      ? CONCIERGE_AGENTS.find((a) => a.id === current!.reportsTo)
      : undefined;
  }
  return chain;
}

/** Get direct reports for an agent. */
export function getDirectReports(agentId: string): ConciergeAgent[] {
  return CONCIERGE_AGENTS.filter((a) => a.reportsTo === agentId);
}

/** Get all agents in a pod. */
export function getPodMembers(pod: ConciergePod): ConciergeAgent[] {
  return CONCIERGE_AGENTS.filter((a) => a.pod === pod);
}

// -- Resolution -------------------------------------------------------------

/**
 * Resolve a hotel staff agent from an audit_log row's actor fields.
 */
export function resolveAgent(
  actorType: string,
  actorId: string,
  action: string
): ConciergeAgent | null {
  const haystack = `${actorType}:${actorId}:${action}`.toLowerCase();

  for (const agent of CONCIERGE_AGENTS) {
    for (const pattern of agent.matchPatterns) {
      if (haystack.includes(pattern.toLowerCase())) {
        return agent;
      }
    }
  }

  // Fallback heuristics — route to the right hotel staff member
  const actionLower = action.toLowerCase();
  if (actionLower.startsWith("payment") || actionLower.includes("stk") || actionLower.includes("mpesa")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-payments") ?? null;
  }
  if (actionLower.startsWith("message") || actionLower.includes("chat")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-concierge") ?? null;
  }
  if (actionLower.includes("booking") || actionLower.includes("room") || actionLower.includes("availability")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-rooms") ?? null;
  }
  if (actionLower.includes("receipt") || actionLower.includes("invoice")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-revenue") ?? null;
  }
  if (actionLower.includes("escalat") || actionLower.includes("complaint")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-guestrel") ?? null;
  }
  if (actionLower.includes("kb_") || actionLower.includes("rag_") || actionLower.includes("faq")) {
    return CONCIERGE_AGENTS.find((a) => a.id === "hotel-knowledge") ?? null;
  }

  // Last resort: Front Desk handles anything unrouted
  return CONCIERGE_AGENTS.find((a) => a.id === "hotel-frontdesk") ?? null;
}

/**
 * HQ-compatible agent list payload for the 3D office visualization.
 */
export function agentListPayload() {
  return CONCIERGE_AGENTS.map((agent) => ({
    id: agent.id,
    name: agent.name,
    workspace: `/hotel/${agent.pod}`,
    identity: { name: agent.name, emoji: agent.avatar },
    role: agent.role,
    pod: agent.pod,
    desk: agent.desk,
    reportsTo: agent.reportsTo,
  }));
}
