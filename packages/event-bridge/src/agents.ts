// =============================================================================
// Kynes MAP — Startup Agent Registry
//
// Lean startup org — 18 agents, 1 open-plan floor, 5 pods.
// Everyone wears multiple hats. No middle management bloat.
//
// Reporting structure (flat, startup-style):
//
//   YOU (Founder) — watches everything from HQ
//   └── Atlas (CEO) — strategy, approvals, compliance escalation
//        ├── ENG POD — Sage (CTO), Coda (Dev), Lux (QA), Bolt (DevOps)
//        ├── OPS POD — Nova (COO), Relay (Channels), Echo (Concierge),
//        │             Core (Infra), Vault (Security)
//        ├── GROWTH POD — Arc (Growth), Prism (CS), Dash (Analytics)
//        ├── MONEY POD — Mint (Payments), Tally (Billing)
//        └── DOMAIN POD — Index (Knowledge), Terra (Property),
//                         Hive (Commerce), Ember (Services)
//
// =============================================================================

export type KynesPod = "leadership" | "eng" | "ops" | "growth" | "money" | "domain";

export type KynesAgent = {
  id: string;
  name: string;
  role: string;
  desk: string;
  avatar: string;
  pod: KynesPod;
  /** Who this agent reports to (agent id). null = reports to founder. */
  reportsTo: string | null;
  /** Maps to actor_type + actor_id patterns in audit_log */
  matchPatterns: string[];
};

/**
 * The Kynes startup team — 18 agents, 1 open-plan floor, 5 pods.
 *
 * This mirrors a real YC startup: flat hierarchy, everyone owns their
 * domain end-to-end, pod leads report directly to CEO, no layers.
 *
 * Each agent maps to one or more actor patterns from the audit_log table.
 * The 3D office renders these as characters at their assigned desks,
 * moving between pods based on activity.
 */
export const KYNES_AGENTS: KynesAgent[] = [
  // =========================================================================
  // LEADERSHIP (2) — CEO office corner
  // =========================================================================
  {
    id: "kynes-ceo",
    name: "Atlas",
    role: "CEO",
    desk: "ceo-desk",
    avatar: "🏛️",
    pod: "leadership",
    reportsTo: null, // reports to founder (you)
    matchPatterns: [
      "KynesInternalAgentDO", "ceo_agent", "system:platform",
      "compliance_agent", "audit_review", "cbk_", "regulatory_",
    ],
  },
  {
    id: "kynes-coo",
    name: "Nova",
    role: "COO",
    desk: "coo-desk",
    avatar: "🎯",
    pod: "leadership",
    reportsTo: "kynes-ceo",
    matchPatterns: [
      "DomainOrchestratorDO", "orchestrator", "agent:orchestrator",
      "ops_agent", "infra_alert", "uptime_", "incident_response",
    ],
  },

  // =========================================================================
  // ENG POD (4) — build the product
  // =========================================================================
  {
    id: "kynes-cto",
    name: "Sage",
    role: "CTO",
    desk: "eng-1",
    avatar: "🔧",
    pod: "eng",
    reportsTo: "kynes-ceo",
    matchPatterns: [
      "engineering_agent", "system_health", "incident_",
      "pe_review", "code_review", "pr_review", "security_scan",
      "architecture_", "design_doc",
    ],
  },
  {
    id: "kynes-dev",
    name: "Coda",
    role: "Full-Stack Dev",
    desk: "eng-2",
    avatar: "⌨️",
    pod: "eng",
    reportsTo: "kynes-cto",
    matchPatterns: [
      "pe_codegen", "code_gen", "pr_open", "commit_",
      "feature_", "bugfix_", "refactor_",
    ],
  },
  {
    id: "kynes-qa",
    name: "Lux",
    role: "QA Engineer",
    desk: "eng-3",
    avatar: "🧪",
    pod: "eng",
    reportsTo: "kynes-cto",
    matchPatterns: [
      "pe_qa", "test_run", "staging_deploy", "regression_",
      "e2e_", "unit_test", "coverage_",
    ],
  },
  {
    id: "kynes-devops",
    name: "Bolt",
    role: "DevOps",
    desk: "eng-4",
    avatar: "🚀",
    pod: "eng",
    reportsTo: "kynes-cto",
    matchPatterns: [
      "pe_deploy", "production_deploy", "migration_", "rollback_",
      "pe_monitor", "post_deploy", "health_check", "auto_rollback",
      "wrangler_", "d1_migration",
    ],
  },

  // =========================================================================
  // OPS POD (4) — run the platform day-to-day
  // =========================================================================
  {
    id: "kynes-channels",
    name: "Relay",
    role: "Channel Ops",
    desk: "ops-1",
    avatar: "📱",
    pod: "ops",
    reportsTo: "kynes-coo",
    matchPatterns: [
      "whatsapp", "channel:whatsapp", "telegram", "channel:telegram",
      "sms", "channel:sms", "channel:web", "webhook_",
    ],
  },
  {
    id: "kynes-concierge",
    name: "Echo",
    role: "Customer Concierge",
    desk: "ops-2",
    avatar: "💬",
    pod: "ops",
    reportsTo: "kynes-coo",
    matchPatterns: [
      "WorkflowSubAgentDO", "sub_agent", "agent:workflow",
      "message_", "chat_", "conversation_",
    ],
  },
  {
    id: "kynes-infra",
    name: "Core",
    role: "Infrastructure",
    desk: "ops-3",
    avatar: "⚙️",
    pod: "ops",
    reportsTo: "kynes-coo",
    matchPatterns: [
      "Queue", "queue_", "DLQ", "dlq_",
      "cron_", "alarm_", "worker_", "do_",
    ],
  },
  {
    id: "kynes-security",
    name: "Vault",
    role: "Security",
    desk: "ops-4",
    avatar: "🛡️",
    pod: "ops",
    reportsTo: "kynes-coo",
    matchPatterns: [
      "security_", "fraud_", "kyc_", "rate_limit",
      "pin_redact", "auth_", "access_",
    ],
  },

  // =========================================================================
  // GROWTH POD (3) — grow revenue + keep tenants happy
  // =========================================================================
  {
    id: "kynes-growth",
    name: "Arc",
    role: "Head of Growth",
    desk: "growth-1",
    avatar: "🤝",
    pod: "growth",
    reportsTo: "kynes-ceo",
    matchPatterns: [
      "sales_agent", "prospect_", "trial_", "onboarding_",
      "tenant_create", "tenant_upgrade", "churn_",
    ],
  },
  {
    id: "kynes-cs",
    name: "Prism",
    role: "Customer Success",
    desk: "growth-2",
    avatar: "⭐",
    pod: "growth",
    reportsTo: "kynes-growth",
    matchPatterns: [
      "cs_agent", "tenant_health", "support_escalation",
      "nps_", "feedback_", "ticket_",
    ],
  },
  {
    id: "kynes-intel",
    name: "Dash",
    role: "Data & Analytics",
    desk: "growth-3",
    avatar: "📈",
    pod: "growth",
    reportsTo: "kynes-growth",
    matchPatterns: [
      "analytics", "churn_", "lead_", "metric",
      "mrr_", "arr_", "revenue_", "report_",
    ],
  },

  // =========================================================================
  // MONEY POD (2) — every shilling flows through here
  // =========================================================================
  {
    id: "kynes-payments",
    name: "Mint",
    role: "Payments Lead",
    desk: "money-1",
    avatar: "💰",
    pod: "money",
    reportsTo: "kynes-ceo",
    matchPatterns: [
      "LangoPay", "langopay", "daraja", "mpesa", "paystack",
      "stk_", "payment_", "transaction_", "a2a_",
    ],
  },
  {
    id: "kynes-billing",
    name: "Tally",
    role: "Billing",
    desk: "money-2",
    avatar: "📊",
    pod: "money",
    reportsTo: "kynes-payments",
    matchPatterns: [
      "billing", "subscription", "paystack_webhook",
      "invoice_", "plan_", "upgrade_",
    ],
  },

  // =========================================================================
  // DOMAIN POD (4) — tenant knowledge + domain specialists
  // =========================================================================
  {
    id: "kynes-knowledge",
    name: "Index",
    role: "Knowledge Lead",
    desk: "domain-1",
    avatar: "📚",
    pod: "domain",
    reportsTo: "kynes-coo",
    matchPatterns: [
      "kb_", "rag_", "faq_", "connector_",
      "document_", "upload_",
    ],
  },
  {
    id: "kynes-property",
    name: "Terra",
    role: "Property Specialist",
    desk: "domain-2",
    avatar: "🏠",
    pod: "domain",
    reportsTo: "kynes-knowledge",
    matchPatterns: [
      "property_", "viewing_", "unit_", "maintenance_",
      "real_estate", "landlord",
    ],
  },
  {
    id: "kynes-commerce",
    name: "Hive",
    role: "Commerce Specialist",
    desk: "domain-3",
    avatar: "🛒",
    pod: "domain",
    reportsTo: "kynes-knowledge",
    matchPatterns: [
      "catalogue_", "invoice_", "receipt_", "chama_",
      "retail", "inventory_",
    ],
  },
  {
    id: "kynes-services",
    name: "Ember",
    role: "Services Specialist",
    desk: "domain-4",
    avatar: "🏨",
    pod: "domain",
    reportsTo: "kynes-knowledge",
    matchPatterns: [
      "hotel", "clinic", "booking_", "appointment_",
      "hospitality", "healthcare",
    ],
  },
];

// -- Reporting chain helpers ------------------------------------------------

/** Build the full reporting chain from an agent up to the CEO. */
export function getReportingChain(agentId: string): KynesAgent[] {
  const chain: KynesAgent[] = [];
  let current = KYNES_AGENTS.find((a) => a.id === agentId);
  while (current) {
    chain.push(current);
    current = current.reportsTo
      ? KYNES_AGENTS.find((a) => a.id === current!.reportsTo)
      : undefined;
  }
  return chain;
}

/** Get direct reports for an agent. */
export function getDirectReports(agentId: string): KynesAgent[] {
  return KYNES_AGENTS.filter((a) => a.reportsTo === agentId);
}

/** Get all agents in a pod. */
export function getPodMembers(pod: KynesPod): KynesAgent[] {
  return KYNES_AGENTS.filter((a) => a.pod === pod);
}

// -- Resolution -------------------------------------------------------------

/**
 * Resolve a CLAW3D agent from an audit_log row's actor fields.
 */
export function resolveAgent(
  actorType: string,
  actorId: string,
  action: string
): KynesAgent | null {
  const haystack = `${actorType}:${actorId}:${action}`.toLowerCase();

  for (const agent of KYNES_AGENTS) {
    for (const pattern of agent.matchPatterns) {
      if (haystack.includes(pattern.toLowerCase())) {
        return agent;
      }
    }
  }

  // Fallback heuristics — startup style, route to the right person
  const actionLower = action.toLowerCase();
  if (actionLower.startsWith("payment") || actionLower.includes("stk")) {
    return KYNES_AGENTS.find((a) => a.id === "kynes-payments") ?? null;
  }
  if (actionLower.startsWith("message") || actionLower.includes("chat")) {
    return KYNES_AGENTS.find((a) => a.id === "kynes-concierge") ?? null;
  }
  if (actionLower.includes("deploy") || actionLower.includes("migrate")) {
    return KYNES_AGENTS.find((a) => a.id === "kynes-devops") ?? null;
  }
  if (actionLower.includes("test") || actionLower.includes("coverage")) {
    return KYNES_AGENTS.find((a) => a.id === "kynes-qa") ?? null;
  }
  if (actionLower.includes("escalat")) {
    return KYNES_AGENTS.find((a) => a.id === "kynes-coo") ?? null;
  }

  // Last resort: COO handles anything unrouted
  return KYNES_AGENTS.find((a) => a.id === "kynes-coo") ?? null;
}

/**
 * CLAW3D-compatible agent list payload.
 */
export function agentListPayload() {
  return KYNES_AGENTS.map((agent) => ({
    id: agent.id,
    name: agent.name,
    workspace: `/kynes/${agent.pod}`,
    identity: { name: agent.name, emoji: agent.avatar },
    role: agent.role,
    pod: agent.pod,
    desk: agent.desk,
    reportsTo: agent.reportsTo,
  }));
}
