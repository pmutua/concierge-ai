import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";
import { DarajaClient } from "./daraja-client";
import { checkKyc } from "./kyc-gate";
import { evaluateFraud } from "./fraud-engine";

export interface PaymentOrchestratorRequest {
  tenantId: string;
  subscriberId: string;
  domainId: string;
  amount: number;
  currency: string;
  description: string;
  phone: string;
  workflowId: string;
}

export interface PaymentOrchestratorResult {
  ok: boolean;
  status: "initiated" | "pending" | "completed" | "failed" | "cancelled";
  intentId?: string;
  transactionId?: string;
  error?: string;
}

export class PaymentOrchestrator {
  private env: Env;
  private daraja = new DarajaClient();
  private static readonly MAX_STK_QUERY_ATTEMPTS = 5;

  constructor(env: Env) {
    this.env = env;
  }

  async initiateStkPush(req: PaymentOrchestratorRequest): Promise<PaymentOrchestratorResult> {
    const subscriber = await this.env.PLATFORM_DB.prepare(
      `SELECT id
       FROM subscribers
       WHERE id = ? AND tenant_id = ? AND domain_id = ?
       LIMIT 1`,
    )
      .bind(req.subscriberId, req.tenantId, req.domainId)
      .first<{ id: string }>();

    if (!subscriber) {
      return {
        ok: false,
        status: "failed",
        error: "Subscriber not found for tenant/domain",
      };
    }

    const idempotencyKey = await this.computeIdempotencyKey(req);
    const existing = await this.findExistingIntent(req.tenantId, idempotencyKey);
    if (existing) {
      return {
        ok: true,
        status: existing.status,
        intentId: existing.id,
        transactionId: existing.mpesa_reference ?? undefined,
      };
    }

    const intentId = generateEntityId("pay");
    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO payment_intents
       (id, tenant_id, subscriber_id, domain_id, amount, currency, status, description, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, 'initiated', ?, ?)`
    )
      .bind(
        intentId,
        req.tenantId,
        req.subscriberId,
        req.domainId,
        req.amount,
        req.currency,
        req.description,
        idempotencyKey,
      )
      .run();

    await this.recordEvent(intentId, req.tenantId, "intent_created", "initiated", {
      workflowId: req.workflowId,
    });

    await this.saveIdempotencyKey(req.tenantId, idempotencyKey, intentId, req.workflowId);

    const fraud = await evaluateFraud(this.env, {
      tenantId: req.tenantId,
      subscriberId: req.subscriberId,
      amount: req.amount,
      phone: req.phone,
    });

    if (fraud.flags.length > 0) {
      await this.recordFraudFlags(intentId, req.tenantId, fraud.flags);
    }

    if (fraud.decision === "block") {
      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, req.tenantId, "fraud_blocked", "failed", {
        score: fraud.score,
      });
      return { ok: false, status: "failed", intentId, error: "Payment blocked by fraud engine" };
    }

    const kyc = await checkKyc(this.env, req.tenantId, req.subscriberId, req.amount);
    if (!kyc.ok) {
      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, req.tenantId, "kyc_required", "failed", {
        requiredTier: kyc.requiredTier,
        currentTier: kyc.currentTier,
      });
      return { ok: false, status: "failed", intentId, error: kyc.reason };
    }

    const useDaraja = this.daraja.isConfigured(this.env);
    if (!useDaraja) {
      const transactionId = `MPESA_STUB_${Date.now()}`;
      await this.createTransaction(intentId, req.tenantId, transactionId, "stub", {
        message: "Daraja not configured; stub transaction created",
      });
      await this.updateIntentStatus(intentId, "pending", transactionId);
      await this.recordEvent(intentId, req.tenantId, "stk_stub", "pending", {
        transactionId,
      });
      return { ok: true, status: "pending", intentId, transactionId };
    }

    const darajaResult = await this.daraja.stkPush(
      {
        tenantId: req.tenantId,
        subscriberPhone: req.phone,
        amount: req.amount,
        currency: req.currency,
        description: req.description,
      },
      this.env,
    );

    if (!darajaResult.ok || !darajaResult.transactionId) {
      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, req.tenantId, "stk_failed", "failed", {
        error: darajaResult.error,
      });
      return { ok: false, status: "failed", intentId, error: darajaResult.error ?? "Daraja failed" };
    }

    await this.createTransaction(intentId, req.tenantId, darajaResult.transactionId, "mpesa", darajaResult.raw ?? {});
    await this.updateIntentStatus(intentId, "pending", darajaResult.transactionId);
    await this.recordEvent(intentId, req.tenantId, "stk_initiated", "pending", {
      transactionId: darajaResult.transactionId,
      merchantRequestId: darajaResult.merchantRequestId,
    });

    return {
      ok: true,
      status: "pending",
      intentId,
      transactionId: darajaResult.transactionId,
    };
  }

  async queryStkStatus(
    intentId: string,
    tenantId: string,
    checkoutRequestId: string,
    attempt: number,
  ): Promise<void> {
    const transaction = await this.env.PLATFORM_DB.prepare(
      `SELECT id, status
       FROM payment_transactions
       WHERE intent_id = ? AND tenant_id = ? AND provider_txn_id = ?
       LIMIT 1`,
    )
      .bind(intentId, tenantId, checkoutRequestId)
      .first<{ id: string; status: string }>();

    if (!transaction) {
      await this.recordEvent(intentId, tenantId, "stk_query_missing_transaction", "failed", {
        checkoutRequestId,
        attempt,
      });
      return;
    }

    if (transaction.status === "completed" || transaction.status === "failed") {
      return;
    }

    if (attempt >= PaymentOrchestrator.MAX_STK_QUERY_ATTEMPTS) {
      await this.env.PLATFORM_DB.prepare(
        "UPDATE payment_transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ?",
      )
        .bind(transaction.id)
        .run();

      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, tenantId, "stk_query_timeout", "failed", {
        checkoutRequestId,
        attempt,
      });
      return;
    }

    await this.recordEvent(intentId, tenantId, "stk_query_retry_scheduled", "pending", {
      checkoutRequestId,
      attempt,
      nextAttempt: attempt + 1,
    });

    void this.env.WEBHOOK_QUEUE.send({
      type: "stk_query_fallback",
      intentId,
      tenantId,
      checkoutRequestId,
      attempt: attempt + 1,
      scheduledAt: Date.now(),
    }).catch(() => {});
  }

  private async findExistingIntent(tenantId: string, idempotencyKey: string) {
    return this.env.PLATFORM_DB.prepare(
      `SELECT id, status, mpesa_reference
       FROM payment_intents
       WHERE tenant_id = ? AND idempotency_key = ?
       LIMIT 1`,
    )
      .bind(tenantId, idempotencyKey)
      .first<{ id: string; status: "initiated" | "pending" | "completed" | "failed" | "cancelled"; mpesa_reference?: string }>();
  }

  private async updateIntentStatus(intentId: string, status: string, reference?: string): Promise<void> {
    await this.env.PLATFORM_DB.prepare(
      "UPDATE payment_intents SET status = ?, mpesa_reference = COALESCE(?, mpesa_reference), updated_at = datetime('now') WHERE id = ?",
    )
      .bind(status, reference ?? null, intentId)
      .run();
  }

  private async createTransaction(
    intentId: string,
    tenantId: string,
    providerTxnId: string,
    provider: string,
    rawPayload: Record<string, unknown>,
  ): Promise<void> {
    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO payment_transactions
       (id, intent_id, tenant_id, provider, provider_txn_id, status, raw_payload)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    )
      .bind(
        generateEntityId("pay_txn"),
        intentId,
        tenantId,
        provider,
        providerTxnId,
        JSON.stringify(rawPayload ?? {}),
      )
      .run();
  }

  private async recordEvent(
    intentId: string,
    tenantId: string,
    eventType: string,
    status: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO payment_events (id, intent_id, tenant_id, event_type, status, metadata)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        generateEntityId("pay_evt"),
        intentId,
        tenantId,
        eventType,
        status,
        JSON.stringify(metadata ?? {}),
      )
      .run();
  }

  private async recordFraudFlags(
    intentId: string,
    tenantId: string,
    flags: Array<{ ruleId: string; severity: string; reason: string; metadata?: Record<string, unknown> }>,
  ): Promise<void> {
    const statements = flags.map((flag) =>
      this.env.PLATFORM_DB.prepare(
        `INSERT INTO fraud_flags (id, intent_id, tenant_id, rule_id, severity, reason, metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          generateEntityId("fraud"),
          intentId,
          tenantId,
          flag.ruleId,
          flag.severity,
          flag.reason,
          JSON.stringify(flag.metadata ?? {}),
        )
    );

    for (const stmt of statements) {
      await stmt.run();
    }
  }

  private async saveIdempotencyKey(
    tenantId: string,
    key: string,
    intentId: string,
    workflowId: string,
  ): Promise<void> {
    await this.env.PLATFORM_DB.prepare(
      `INSERT OR IGNORE INTO idempotency_keys
       (id, tenant_id, key, scope, request_hash, response_snapshot, expires_at)
       VALUES (?, ?, ?, 'payment', ?, ?, datetime('now', '+1 day'))`,
    )
      .bind(
        generateEntityId("idemp"),
        tenantId,
        key,
        workflowId,
        JSON.stringify({ intentId }),
      )
      .run();
  }

  private async computeIdempotencyKey(req: PaymentOrchestratorRequest): Promise<string> {
    const bucket = Math.floor(Date.now() / 300000);
    const payload = `${req.tenantId}:${req.subscriberId}:${req.workflowId}:${req.amount}:${bucket}`;
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}
