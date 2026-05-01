// =============================================================================
// Concierge AI — Lead Qualifier
// =============================================================================
// Scores and qualifies leads from messaging channels. Captures BANT-like
// signals (Budget, Authority, Need, Timeline) from conversation context.
// Manages lead pipeline stages: new → qualified → contacted → converted → lost.
// =============================================================================

import type { Env } from "../shared/types";
import { log } from "../shared/utils";

export type LeadStage = "new" | "qualified" | "contacted" | "converted" | "lost";

export interface LeadRecord {
  id: string;
  tenantId: string;
  subscriberId: string;
  phone: string;
  name: string | null;
  channel: string;
  domainId: string;
  stage: LeadStage;
  score: number;
  signals: LeadSignals;
  intentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadSignals {
  hasBudgetSignal: boolean;
  hasNeedSignal: boolean;
  hasTimelineSignal: boolean;
  hasAuthoritySignal: boolean;
  keyPhrases: string[];
  intentHistory: string[];
}

export interface LeadScoreResult {
  leadId: string;
  score: number;
  stage: LeadStage;
  signals: LeadSignals;
  isNewLead: boolean;
  recommendation: string;
}

// Signal detection patterns
const BUDGET_PATTERNS = [
  /\b(budget|bei|pesa|afford|cost|price|how\s*much|bei\s*gani|ngapi)\b/i,
  /\b(ready\s*to\s*pay|can\s*pay|willing\s*to\s*pay|tayari\s*kulipa)\b/i,
  /\d[\d,]*\s*(ksh|kes|shillings?|bob)/i,
  /\b(rent|deposit|security\s*deposit|monthly\s*rent)\b/i,
];

const NEED_PATTERNS = [
  /\b(need|want|looking\s*for|nataka|ninahitaji|naomba|interested)\b/i,
  /\b(book|reserve|order|buy|purchase|nunua|agiza)\b/i,
  /\b(tayari\s*kununua|ready\s*to\s*buy)\b/i,
  /\b(bedroom|bedsitter|studio|apartment|house|flat|nyumba)\b/i,
  /\b(vacant|available|for\s*rent|for\s*sale|to\s*let)\b/i,
  /\b(maintenance|repair|plumbing|electrical|fundi)\b/i,
];

const TIMELINE_PATTERNS = [
  /\b(today|tomorrow|this\s*week|next\s*week|urgent|haraka|sasa|leo|kesho)\b/i,
  /\b(when\s*can|how\s*soon|asap|immediately)\b/i,
  /\b(before|by|within\s*\d+\s*(days?|weeks?|months?))\b/i,
  /\b(move\s*in|moving|relocat|viewing)\b/i,
];

const AUTHORITY_PATTERNS = [
  /\b(i\s*(am|m)\s*the\s*(owner|manager|boss|director|ceo|tenant|landlord))\b/i,
  /\b(my\s*(company|business|hotel|clinic|property|shop|duka|apartment|house|unit))\b/i,
  /\b(decision\s*maker|authorize|approval)\b/i,
];

// Nairobi location patterns for property-specific lead scoring
const LOCATION_PATTERNS = [
  /\b(kilimani|westlands|karen|lavington|kileleshwa|hurlingham|langata)\b/i,
  /\b(parklands|spring\s*valley|runda|muthaiga|riverside|upperhill)\b/i,
  /\b(south\s*[bc]|ruaka|rongai|syokimau|kitengela|nairobi)\b/i,
];

/**
 * Score a lead from a user message + conversation history.
 * Creates or updates the lead record in D1.
 */
export async function scoreLead(
  tenantId: string,
  subscriberId: string,
  phone: string,
  name: string | null,
  channel: string,
  domainId: string,
  messageText: string,
  intentId: string | null,
  conversationHistory: string[],
  env: Env,
): Promise<LeadScoreResult> {
  // Check for existing lead
  const existing = await env.PLATFORM_DB.prepare(
    `SELECT id, score, stage, signals, intent_id FROM leads
     WHERE tenant_id = ? AND subscriber_id = ?
     LIMIT 1`,
  )
    .bind(tenantId, subscriberId)
    .first<{ id: string; score: number; stage: string; signals: string; intent_id: string | null }>();

  const allText = [messageText, ...conversationHistory].join(" ");
  const signals = detectSignals(allText, intentId, existing);

  const score = computeScore(signals);
  const stage = determineStage(score, existing?.stage as LeadStage | undefined);

  const recommendation = generateRecommendation(stage, score, signals, domainId);

  if (existing) {
    // Update existing lead
    await env.PLATFORM_DB.prepare(
      `UPDATE leads SET score = ?, stage = ?, signals = ?, intent_id = COALESCE(?, intent_id),
       updated_at = datetime('now') WHERE id = ?`,
    )
      .bind(score, stage, JSON.stringify(signals), intentId, existing.id)
      .run();

    return {
      leadId: existing.id,
      score,
      stage,
      signals,
      isNewLead: false,
      recommendation,
    };
  }

  // Create new lead
  const leadId = `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await env.PLATFORM_DB.prepare(
    `INSERT INTO leads (id, tenant_id, subscriber_id, phone, name, channel, domain_id, stage, score, signals, intent_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(leadId, tenantId, subscriberId, phone, name, channel, domainId, stage, score, JSON.stringify(signals), intentId)
    .run();

  log("info", "New lead captured", { tenantId, leadId, score, stage });

  // KDPA: Log automated decision for transparency (Section 35)
  void env.PLATFORM_DB.prepare(
    `INSERT INTO automated_decisions (id, subscriber_id, tenant_id, decision_type, decision_result, confidence, explanation)
     VALUES (?, ?, ?, 'lead_score', ?, ?, ?)`,
  )
    .bind(
      `ad_${crypto.randomUUID().slice(0, 12)}`,
      subscriberId,
      tenantId,
      `score:${score},stage:${stage}`,
      score / 100,
      `Lead scored ${score}/100 → stage "${stage}". Signals: ${signals.keyPhrases.join(", ")}`,
    )
    .run()
    .catch((err) => log("warn", "Failed to persist lead decision", { subscriberId, error: String(err) }));

  return {
    leadId,
    score,
    stage,
    signals,
    isNewLead: true,
    recommendation,
  };
}

/**
 * Get lead pipeline summary for a tenant.
 */
export async function getLeadPipeline(
  tenantId: string,
  env: Env,
): Promise<{
  total: number;
  byStage: Record<LeadStage, number>;
  recentLeads: Array<{
    id: string;
    name: string | null;
    phone: string;
    stage: LeadStage;
    score: number;
    channel: string;
    createdAt: string;
  }>;
  conversionRate: number;
}> {
  const stageCounts = await env.PLATFORM_DB.prepare(
    `SELECT stage, COUNT(*) as count FROM leads WHERE tenant_id = ? GROUP BY stage`,
  )
    .bind(tenantId)
    .all<{ stage: string; count: number }>();

  const byStage: Record<LeadStage, number> = {
    new: 0,
    qualified: 0,
    contacted: 0,
    converted: 0,
    lost: 0,
  };

  let total = 0;
  for (const row of stageCounts.results ?? []) {
    byStage[row.stage as LeadStage] = row.count;
    total += row.count;
  }

  const recentRows = await env.PLATFORM_DB.prepare(
    `SELECT id, name, phone, stage, score, channel, created_at
     FROM leads WHERE tenant_id = ?
     ORDER BY created_at DESC LIMIT 20`,
  )
    .bind(tenantId)
    .all<{ id: string; name: string | null; phone: string; stage: string; score: number; channel: string; created_at: string }>();

  const conversionRate = total > 0 ? Math.round((byStage.converted / total) * 100) : 0;

  return {
    total,
    byStage,
    recentLeads: (recentRows.results ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      stage: r.stage as LeadStage,
      score: r.score,
      channel: r.channel,
      createdAt: r.created_at,
    })),
    conversionRate,
  };
}

/**
 * Manually update a lead's stage (from admin dashboard).
 */
export async function updateLeadStage(
  tenantId: string,
  leadId: string,
  newStage: LeadStage,
  env: Env,
): Promise<boolean> {
  const result = await env.PLATFORM_DB.prepare(
    `UPDATE leads SET stage = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?`,
  )
    .bind(newStage, leadId, tenantId)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function detectSignals(
  allText: string,
  intentId: string | null,
  existing?: { signals: string } | null,
): LeadSignals {
  const prev: LeadSignals = existing
    ? JSON.parse(existing.signals)
    : { hasBudgetSignal: false, hasNeedSignal: false, hasTimelineSignal: false, hasAuthoritySignal: false, keyPhrases: [], intentHistory: [] };

  const hasBudgetSignal = prev.hasBudgetSignal || BUDGET_PATTERNS.some((p) => p.test(allText));
  const hasNeedSignal = prev.hasNeedSignal || NEED_PATTERNS.some((p) => p.test(allText));
  const hasTimelineSignal = prev.hasTimelineSignal || TIMELINE_PATTERNS.some((p) => p.test(allText));
  const hasAuthoritySignal = prev.hasAuthoritySignal || AUTHORITY_PATTERNS.some((p) => p.test(allText));

  // Extract key phrases (budget amounts, dates, etc.)
  const keyPhrases = [...prev.keyPhrases];
  const budgetMatch = allText.match(/\d[\d,]*\s*(ksh|kes|shillings?|bob)/i);
  if (budgetMatch && !keyPhrases.includes(budgetMatch[0])) {
    keyPhrases.push(budgetMatch[0]);
  }

  // Extract Nairobi location mentions (property-specific)
  for (const pattern of LOCATION_PATTERNS) {
    const locMatch = allText.match(pattern);
    if (locMatch && !keyPhrases.includes(locMatch[0].toLowerCase())) {
      keyPhrases.push(locMatch[0].toLowerCase());
    }
  }

  // Extract bedroom counts
  const bedroomMatch = allText.match(/(\d)\s*(?:bed(?:room)?s?|br)\b/i);
  if (bedroomMatch && !keyPhrases.includes(`${bedroomMatch[1]}BR`)) {
    keyPhrases.push(`${bedroomMatch[1]}BR`);
  }

  const intentHistory = [...prev.intentHistory];
  if (intentId && !intentHistory.includes(intentId)) {
    intentHistory.push(intentId);
  }

  // Keep arrays bounded
  return {
    hasBudgetSignal,
    hasNeedSignal,
    hasTimelineSignal,
    hasAuthoritySignal,
    keyPhrases: keyPhrases.slice(-10),
    intentHistory: intentHistory.slice(-20),
  };
}

function computeScore(signals: LeadSignals): number {
  let score = 10; // base score for any interaction

  if (signals.hasNeedSignal) score += 25;
  if (signals.hasBudgetSignal) score += 25;
  if (signals.hasTimelineSignal) score += 20;
  if (signals.hasAuthoritySignal) score += 15;

  // Bonus for hot intents
  const hotIntents = [
    "hot_lead", "pricing_inquiry", "make_booking", "book_appointment", "pay_rent", "place_order",
    "browse_listings", "property_details", "book_viewing", "check_balance", "maintenance_request", "new_tenant_inquiry",
  ];
  const hotCount = signals.intentHistory.filter((i) => hotIntents.includes(i)).length;
  score += Math.min(hotCount * 5, 15);

  // Property-specific: location mention = strong signal
  if (signals.keyPhrases.some((p) => LOCATION_PATTERNS.some((lp) => lp.test(p)))) {
    score += 10;
  }

  return Math.min(score, 100);
}

function determineStage(score: number, currentStage?: LeadStage): LeadStage {
  // Never downgrade from converted/lost
  if (currentStage === "converted" || currentStage === "lost") return currentStage;

  if (score >= 70) return currentStage === "contacted" ? "contacted" : "qualified";
  if (score >= 40) return currentStage === "contacted" ? "contacted" : "new";
  return "new";
}

function generateRecommendation(
  _stage: LeadStage,
  score: number,
  signals: LeadSignals,
  domainId: string,
): string {
  if (score >= 70) {
    const missing: string[] = [];
    if (!signals.hasBudgetSignal) missing.push("budget");
    if (!signals.hasTimelineSignal) missing.push("timeline");

    if (missing.length === 0) {
      return `Hot lead! Ready to convert. Follow up immediately via ${domainId}-specific offer.`;
    }
    return `Strong lead (score ${score}). Confirm ${missing.join(" and ")} to close.`;
  }

  if (score >= 40) {
    return `Warm lead. Nurture with ${domainId} content — product details, pricing, or testimonials.`;
  }

  return "Early stage. Continue conversation to understand needs.";
}
