// =============================================================================
// Concierge AI — Churn Signal Detector
// =============================================================================
// Monitors subscriber engagement across channels and detects churn risk signals.
// Scores risk as LOW / MEDIUM / HIGH and logs to churn_events table.
//
// Signals monitored:
//   1. No engagement in 30+ days (WhatsApp/Telegram active accounts)
//   2. Explicit cancel/leave language ("niache tu", "how do I cancel?")
//   3. 2+ consecutive failed payments
//   4. Unresolved complaint > 48 hours
//   5. Telegram bot blocked (403 from API)
//   6. Negative sentiment detected
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ChurnSignalType =
  | "inactivity"
  | "cancel_language"
  | "payment_failures"
  | "unresolved_complaint"
  | "bot_blocked"
  | "negative_sentiment";

export type RiskLevel = "low" | "medium" | "high";

export interface ChurnSignal {
  type: ChurnSignalType;
  score: number; // 0–100 contribution
  details: string;
}

export interface ChurnAnalysisResult {
  subscriberId: string;
  tenantId: string;
  riskLevel: RiskLevel;
  totalScore: number;
  signals: ChurnSignal[];
  recommendedAction: string;
  winBackDraft?: string;
}

// ---------------------------------------------------------------------------
// Main Detector
// ---------------------------------------------------------------------------

/**
 * Run churn analysis for a single subscriber.
 */
export async function analyzeChurnRisk(
  tenantId: string,
  subscriberId: string,
  env: Env,
): Promise<ChurnAnalysisResult> {
  const signals: ChurnSignal[] = [];

  // Run all signal checks in parallel
  const [inactivity, paymentFailures, unresolvedComplaints] = await Promise.all([
    checkInactivity(tenantId, subscriberId, env),
    checkPaymentFailures(tenantId, subscriberId, env),
    checkUnresolvedComplaints(tenantId, subscriberId, env),
  ]);

  if (inactivity) signals.push(inactivity);
  if (paymentFailures) signals.push(paymentFailures);
  if (unresolvedComplaints) signals.push(unresolvedComplaints);

  const totalScore = signals.reduce((sum, s) => sum + s.score, 0);
  const riskLevel = scoreToRisk(totalScore);
  const recommendedAction = getRecommendedAction(riskLevel, signals);
  const winBackDraft = riskLevel === "high" ? generateWinBackDraft(signals) : undefined;

  const result: ChurnAnalysisResult = {
    subscriberId,
    tenantId,
    riskLevel,
    totalScore: Math.min(100, totalScore),
    signals,
    recommendedAction,
    winBackDraft,
  };

  // Persist the churn event
  await persistChurnEvent(env, result);

  // KDPA Section 35: Log automated profiling decision for transparency
  if (riskLevel !== "low") {
    void env.PLATFORM_DB.prepare(
      `INSERT INTO automated_decisions (id, subscriber_id, tenant_id, decision_type, decision_result, confidence, explanation)
       VALUES (?, ?, ?, 'churn_flag', ?, ?, ?)`,
    )
      .bind(
        `ad_${crypto.randomUUID().slice(0, 12)}`,
        subscriberId,
        tenantId,
        `risk:${riskLevel}`,
        Math.min(100, totalScore) / 100,
        `Churn risk "${riskLevel}" (score ${Math.min(100, totalScore)}/100). ${recommendedAction}`,
      )
      .run()
      .catch((err) => log("warn", "Failed to persist churn decision", { subscriberId, error: String(err) }));
  }

  return result;
}

/**
 * Run batch churn analysis for all active subscribers of a tenant.
 * Returns only subscribers with MEDIUM or HIGH risk.
 */
export async function batchChurnAnalysis(
  tenantId: string,
  env: Env,
): Promise<ChurnAnalysisResult[]> {
  const rows = await env.PLATFORM_DB.prepare(
    "SELECT id FROM subscribers WHERE tenant_id = ? AND status = 'active'",
  )
    .bind(tenantId)
    .all<{ id: string }>();

  if (!rows.results?.length) return [];

  const results: ChurnAnalysisResult[] = [];

  // Process in batches of 10 to avoid overwhelming D1
  const batchSize = 10;
  for (let i = 0; i < rows.results.length; i += batchSize) {
    const batch = rows.results.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((row) => analyzeChurnRisk(tenantId, row.id, env)),
    );
    results.push(...batchResults.filter((r) => r.riskLevel !== "low"));
  }

  return results;
}

// ---------------------------------------------------------------------------
// Signal: Inactivity (no messages in 30+ days)
// ---------------------------------------------------------------------------

async function checkInactivity(
  tenantId: string,
  subscriberId: string,
  env: Env,
): Promise<ChurnSignal | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT MAX(m.created_at) as last_msg
     FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE c.tenant_id = ? AND c.subscriber_id = ? AND m.role = 'user'`,
  )
    .bind(tenantId, subscriberId)
    .first<{ last_msg: string | null }>();

  if (!row?.last_msg) {
    return {
      type: "inactivity",
      score: 20,
      details: "No message history found for this subscriber.",
    };
  }

  const lastActivity = new Date(row.last_msg).getTime();
  const daysSince = (Date.now() - lastActivity) / (1000 * 60 * 60 * 24);

  if (daysSince > 60) {
    return {
      type: "inactivity",
      score: 50,
      details: `Last engagement was ${Math.round(daysSince)} days ago (> 60 days).`,
    };
  }
  if (daysSince > 30) {
    return {
      type: "inactivity",
      score: 30,
      details: `Last engagement was ${Math.round(daysSince)} days ago (> 30 days).`,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Signal: Consecutive Payment Failures
// ---------------------------------------------------------------------------

async function checkPaymentFailures(
  tenantId: string,
  subscriberId: string,
  env: Env,
): Promise<ChurnSignal | null> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT status FROM payment_intents
     WHERE tenant_id = ? AND subscriber_id = ?
     ORDER BY created_at DESC
     LIMIT 5`,
  )
    .bind(tenantId, subscriberId)
    .all<{ status: string }>();

  if (!rows.results?.length) return null;

  let consecutiveFailures = 0;
  for (const row of rows.results) {
    if (row.status === "failed" || row.status === "cancelled") {
      consecutiveFailures++;
    } else {
      break;
    }
  }

  if (consecutiveFailures >= 3) {
    return {
      type: "payment_failures",
      score: 45,
      details: `${consecutiveFailures} consecutive payment failures.`,
    };
  }
  if (consecutiveFailures >= 2) {
    return {
      type: "payment_failures",
      score: 30,
      details: `${consecutiveFailures} consecutive payment failures.`,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Signal: Unresolved Complaints (> 48 hours)
// ---------------------------------------------------------------------------

async function checkUnresolvedComplaints(
  tenantId: string,
  subscriberId: string,
  env: Env,
): Promise<ChurnSignal | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as count FROM conversations
     WHERE tenant_id = ? AND subscriber_id = ? AND status = 'escalated'
       AND created_at <= datetime('now', '-48 hours')`,
  )
    .bind(tenantId, subscriberId)
    .first<{ count: number }>();

  if ((row?.count ?? 0) > 0) {
    return {
      type: "unresolved_complaint",
      score: 35,
      details: `${row!.count} escalated conversation(s) unresolved for > 48 hours.`,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Signal: Cancel Language Detection (called externally from intent parser)
// ---------------------------------------------------------------------------

/**
 * Log a cancel-language churn signal. Called by the Swahili intent parser
 * when it detects cancel_request intent.
 */
export async function logCancelLanguageSignal(
  tenantId: string,
  subscriberId: string,
  message: string,
  env: Env,
): Promise<void> {
  const result: ChurnAnalysisResult = {
    subscriberId,
    tenantId,
    riskLevel: "high",
    totalScore: 60,
    signals: [
      {
        type: "cancel_language",
        score: 60,
        details: `Customer used cancel language: "${message.slice(0, 100)}"`,
      },
    ],
    recommendedAction: "Immediate owner outreach with win-back offer.",
    winBackDraft: generateWinBackDraft([
      { type: "cancel_language", score: 60, details: message.slice(0, 100) },
    ]),
  };

  await persistChurnEvent(env, result);
}

/**
 * Log a bot-blocked churn signal. Called by the Telegram adapter
 * when a 403 is received.
 */
export async function logBotBlockedSignal(
  tenantId: string,
  subscriberId: string,
  channel: string,
  env: Env,
): Promise<void> {
  const result: ChurnAnalysisResult = {
    subscriberId,
    tenantId,
    riskLevel: "medium",
    totalScore: 40,
    signals: [
      {
        type: "bot_blocked",
        score: 40,
        details: `Subscriber blocked the bot on ${channel}.`,
      },
    ],
    recommendedAction: "Do not retry on this channel. Attempt contact via alternative channel if available.",
  };

  await persistChurnEvent(env, result);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function scoreToRisk(score: number): RiskLevel {
  if (score >= 60) return "high";
  if (score >= 30) return "medium";
  return "low";
}

function getRecommendedAction(riskLevel: RiskLevel, signals: ChurnSignal[]): string {
  if (riskLevel === "high") {
    const hasPaymentIssues = signals.some((s) => s.type === "payment_failures");
    if (hasPaymentIssues) {
      return "Contact customer to resolve payment issues. Offer flexible payment plan or M-Pesa alternative.";
    }
    return "Immediate personal outreach by account owner. Offer retention incentive or address root concern.";
  }
  if (riskLevel === "medium") {
    return "Schedule a check-in message within 48 hours. Share product update or relevant offer.";
  }
  return "No immediate action. Continue normal engagement cadence.";
}

function generateWinBackDraft(signals: ChurnSignal[]): string {
  const hasInactivity = signals.some((s) => s.type === "inactivity");
  const hasCancel = signals.some((s) => s.type === "cancel_language");
  const hasPayment = signals.some((s) => s.type === "payment_failures");

  if (hasCancel) {
    return "Habari! Tumeona kuwa ulikuwa na wasiwasi. Tungependa kusikia zaidi ili tukusaidie vizuri. Je, tunaweza kukusaidia na kitu chochote?";
  }
  if (hasPayment) {
    return "Habari! Tuliona malipo yako hayakufanikiwa hivi karibuni. Je, kuna changamoto yoyote tunayoweza kukusaidia nayo? Tuko hapa kukusaidia.";
  }
  if (hasInactivity) {
    return "Habari! Tumekukosa! Kama kuna chochote unachohitaji, tuko tayari kukusaidia. Karibu tena!";
  }
  return "Habari! Tungependa kukuambia kuhusu maboresho mapya tuliyoyafanya. Je, tunaweza kukusaidia na kitu chochote?";
}

async function persistChurnEvent(
  env: Env,
  result: ChurnAnalysisResult,
): Promise<void> {
  try {
    const topSignal = result.signals[0];
    if (!topSignal) return;

    await env.PLATFORM_DB.prepare(
      `INSERT INTO churn_events (id, tenant_id, subscriber_id, signal_type, risk_level, score, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        generateEntityId("chrn"),
        result.tenantId,
        result.subscriberId,
        topSignal.type,
        result.riskLevel,
        result.totalScore,
        JSON.stringify({ signals: result.signals, action: result.recommendedAction }),
      )
      .run();
  } catch (err) {
    log("warn", "Failed to persist churn event", { error: String(err) });
  }
}
