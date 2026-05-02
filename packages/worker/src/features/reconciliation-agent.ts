// Autonomous reconciliation agent — matches payments to bookings/orders
import type { Env } from "../shared/types/index";
import { log, generateEntityId } from "../shared/utils/index";

/** Time window (ms) to match a payment to an order: ±10 minutes */
const MATCH_WINDOW_MS = 10 * 60 * 1000;

interface UnreconciledPayment {
  id: string;
  intent_id: string;
  tenant_id: string;
  amount: number;
  created_at: string;
  provider_ref: string | null;
}

interface MatchCandidate {
  id: string;
  total_amount: number;
  created_at: string;
}

export interface ReconciliationSummary {
  matched: number;
  unmatched: number;
  disputes_created: number;
  total_processed: number;
}

/** Runs autonomous payment reconciliation for all tenants */
export async function runReconciliation(env: Env): Promise<ReconciliationSummary> {
  const summary: ReconciliationSummary = { matched: 0, unmatched: 0, disputes_created: 0, total_processed: 0 };

  try {
    const payments = await fetchUnreconciledPayments(env);
    summary.total_processed = payments.length;

    for (const payment of payments) {
      try {
        const matched = await matchPaymentToOrder(env, payment);
        if (matched) {
          summary.matched++;
        } else {
          await createDispute(env, payment);
          summary.unmatched++;
          summary.disputes_created++;
        }
      } catch (err) {
        log("error", "Reconciliation failed for payment", {
          paymentId: payment.id,
          tenantId: payment.tenant_id,
          error: err instanceof Error ? err.message : String(err),
        });
        summary.unmatched++;
      }
    }
  } catch (err) {
    log("error", "Reconciliation run failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  log("info", "Reconciliation run complete", summary as unknown as Record<string, unknown>);
  return summary;
}

/** Fetches completed payments not yet reconciled (max 100 per run) */
async function fetchUnreconciledPayments(env: Env): Promise<UnreconciledPayment[]> {
  const result = await env.PLATFORM_DB.prepare(
    `SELECT id, intent_id, tenant_id, fee_amount AS amount, created_at, provider_ref
     FROM payment_transactions
     WHERE status = 'completed' AND reconciliation_status = 'pending'
     ORDER BY created_at ASC
     LIMIT 100`,
  ).all<UnreconciledPayment>();

  return result.results ?? [];
}

/** Matches a payment to an order by tenant + amount + time window */
async function matchPaymentToOrder(env: Env, payment: UnreconciledPayment): Promise<boolean> {
  // Get the actual amount from payment_intents (fee_amount on transactions is the fee)
  const intent = await env.PLATFORM_DB.prepare(
    "SELECT amount FROM payment_intents WHERE id = ? AND tenant_id = ?",
  )
    .bind(payment.intent_id, payment.tenant_id)
    .first<{ amount: number }>();

  const amount = intent?.amount ?? payment.amount;
  const paymentTime = new Date(payment.created_at).getTime();
  const windowStart = new Date(paymentTime - MATCH_WINDOW_MS).toISOString();
  const windowEnd = new Date(paymentTime + MATCH_WINDOW_MS).toISOString();

  const order = await env.PLATFORM_DB.prepare(
    `SELECT id, total_amount, created_at FROM orders
     WHERE tenant_id = ? AND total_amount = ? AND created_at BETWEEN ? AND ?
     AND status IN ('pending_payment', 'confirmed')
     LIMIT 1`,
  )
    .bind(payment.tenant_id, amount, windowStart, windowEnd)
    .first<MatchCandidate>();

  if (!order) return false;

  // Mark payment as reconciled
  await env.PLATFORM_DB.prepare(
    `UPDATE payment_transactions
     SET reconciliation_status = 'matched', reconciled_booking_id = ?, reconciled_at = datetime('now')
     WHERE id = ?`,
  )
    .bind(order.id, payment.id)
    .run();

  // Update order status to paid
  await env.PLATFORM_DB.prepare(
    "UPDATE orders SET status = 'paid', updated_at = datetime('now') WHERE id = ?",
  )
    .bind(order.id)
    .run();

  return true;
}

/** Creates a reconciliation dispute for unmatched payments */
async function createDispute(env: Env, payment: UnreconciledPayment): Promise<void> {
  const intent = await env.PLATFORM_DB.prepare(
    "SELECT amount FROM payment_intents WHERE id = ? AND tenant_id = ?",
  )
    .bind(payment.intent_id, payment.tenant_id)
    .first<{ amount: number }>();

  await env.PLATFORM_DB.prepare(
    `INSERT INTO reconciliation_disputes (id, tenant_id, transaction_id, dispute_type, amount, currency, status)
     VALUES (?, ?, ?, 'unmatched_payment', ?, 'KES', 'open')`,
  )
    .bind(
      generateEntityId("disp"),
      payment.tenant_id,
      payment.id,
      intent?.amount ?? 0,
    )
    .run();

  // Mark payment as disputed
  await env.PLATFORM_DB.prepare(
    "UPDATE payment_transactions SET reconciliation_status = 'disputed' WHERE id = ?",
  )
    .bind(payment.id)
    .run();
}
