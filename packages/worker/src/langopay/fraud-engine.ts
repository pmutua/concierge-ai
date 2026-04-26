import type { Env } from "../shared/types";

export interface FraudFlag {
  ruleId: string;
  severity: "low" | "medium" | "high";
  reason: string;
  metadata?: Record<string, unknown>;
}

export interface FraudEvaluation {
  decision: "allow" | "review" | "block";
  score: number;
  flags: FraudFlag[];
}

interface FraudInput {
  tenantId: string;
  subscriberId: string;
  amount: number;
  phone: string;
}

export async function evaluateFraud(env: Env, input: FraudInput): Promise<FraudEvaluation> {
  const flags: FraudFlag[] = [];
  let score = 0;

  if (input.amount >= 200000) {
    score += 80;
    flags.push({
      ruleId: "amount_high",
      severity: "high",
      reason: "Amount exceeds high-risk threshold",
      metadata: { amount: input.amount },
    });
  } else if (input.amount >= 50000) {
    score += 40;
    flags.push({
      ruleId: "amount_medium",
      severity: "medium",
      reason: "Amount exceeds medium-risk threshold",
      metadata: { amount: input.amount },
    });
  }

  const recentCount = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as count
     FROM payment_intents
     WHERE tenant_id = ? AND subscriber_id = ? AND created_at >= datetime('now', '-10 minutes')`,
  )
    .bind(input.tenantId, input.subscriberId)
    .first<{ count: number }>();

  if ((recentCount?.count ?? 0) >= 3) {
    score += 30;
    flags.push({
      ruleId: "velocity_10min",
      severity: "medium",
      reason: "Multiple payment attempts in a short window",
      metadata: { attempts: recentCount?.count ?? 0 },
    });
  }

  const subscriber = await env.PLATFORM_DB.prepare(
    "SELECT created_at FROM subscribers WHERE id = ? AND tenant_id = ?",
  )
    .bind(input.subscriberId, input.tenantId)
    .first<{ created_at: string }>();

  if (subscriber?.created_at) {
    const createdAt = new Date(subscriber.created_at).getTime();
    const ageHours = (Date.now() - createdAt) / 36e5;
    if (ageHours < 24 && input.amount >= 20000) {
      score += 30;
      flags.push({
        ruleId: "new_subscriber",
        severity: "medium",
        reason: "High amount for a new subscriber",
        metadata: { ageHours: Math.round(ageHours) },
      });
    }
  }

  const decision = score >= 80 ? "block" : score >= 50 ? "review" : "allow";

  // KDPA Section 35: Log automated fraud decision for transparency & appeals
  if (decision !== "allow") {
    void env.PLATFORM_DB.prepare(
      `INSERT INTO automated_decisions (id, subscriber_id, tenant_id, decision_type, decision_result, confidence, explanation, appealable)
       VALUES (?, ?, ?, 'fraud_block', ?, ?, ?, 1)`,
    )
      .bind(
        `ad_${crypto.randomUUID().slice(0, 12)}`,
        input.subscriberId,
        input.tenantId,
        decision,
        score / 100,
        `Fraud score ${score}/100 → "${decision}". Flags: ${flags.map(f => f.reason).join("; ")}`,
      )
      .run()
      .catch(() => {});
  }

  return { decision, score, flags };
}
