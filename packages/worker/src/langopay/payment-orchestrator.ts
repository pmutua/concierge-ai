import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";
import { DarajaClient } from "./daraja-client";
import { checkKyc } from "./kyc-gate";
import { evaluateFraud } from "./fraud-engine";
import {
  emitSecurityEvent,
  SecurityEventType,
} from "../shared/security-events";

export interface PaymentOrchestratorRequest {
  tenantId: string;
  subscriberId: string;
  domainId: string;
  amount: number;
  currency: string;
  description: string;
  phone: string;
  workflowId: string;
  correlationId?: string;
}

export interface PaymentOrchestratorResult {
  ok: boolean;
  status: "initiated" | "pending" | "completed" | "failed" | "cancelled";
  intentId?: string;
  transactionId?: string;
  error?: string;
}

export class PaymentOrchestrator {
  private static readonly STK_CALLBACK_GRACE_MS = 30_000;
  private static readonly STK_QUERY_POLL_INTERVAL_MS = 15_000;
  private static readonly STK_QUERY_POLL_WINDOW_MS = 120_000;
  private static readonly STK_QUERY_MAX_ATTEMPTS = Math.max(
    1,
    Math.floor(PaymentOrchestrator.STK_QUERY_POLL_WINDOW_MS / PaymentOrchestrator.STK_QUERY_POLL_INTERVAL_MS),
  );

  private env: Env;
  private daraja = new DarajaClient();

  constructor(env: Env) {
    this.env = env;
  }

  async initiateStkPush(req: PaymentOrchestratorRequest): Promise<PaymentOrchestratorResult> {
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
      correlationId: req.correlationId,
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
        correlationId: req.correlationId,
      });
      await emitSecurityEvent(this.env, {
        type: SecurityEventType.FRAUD_BLOCK_TRIGGERED,
        tenantId: req.tenantId,
        actorType: "system",
        actorId: req.subscriberId,
        correlationId: req.correlationId,
        metadata: { intentId, amount: req.amount, score: fraud.score, flags: fraud.flags.map(f => f.ruleId) },
        timestamp: Date.now(),
      });
      return { ok: false, status: "failed", intentId, error: "Payment blocked by fraud engine" };
    }

    // Fraud score 50–79 = review required — emit escalation event
    if (fraud.decision === "review") {
      await emitSecurityEvent(this.env, {
        type: SecurityEventType.PAYMENT_RISK_ESCALATED,
        tenantId: req.tenantId,
        actorType: "system",
        actorId: req.subscriberId,
        correlationId: req.correlationId,
        metadata: {
          intentId,
          amount: req.amount,
          score: fraud.score,
          flags: fraud.flags.map((f) => f.ruleId),
        },
        timestamp: Date.now(),
      });
    }

    const kyc = await checkKyc(this.env, req.tenantId, req.subscriberId, req.amount);
    if (!kyc.ok) {
      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, req.tenantId, "kyc_required", "failed", {
        requiredTier: kyc.requiredTier,
        currentTier: kyc.currentTier,
        correlationId: req.correlationId,
      });
      await emitSecurityEvent(this.env, {
        type: SecurityEventType.PAYMENT_POLICY_DENIED,
        tenantId: req.tenantId,
        actorType: "system",
        actorId: req.subscriberId,
        correlationId: req.correlationId,
        metadata: { intentId, amount: req.amount, reason: "kyc_insufficient", requiredTier: kyc.requiredTier, currentTier: kyc.currentTier },
        timestamp: Date.now(),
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
      correlationId: req.correlationId,
    });

    // Schedule STK Query fallback: if no callback in 30s, query Daraja
    this.scheduleStkQueryFallback(intentId, req.tenantId, darajaResult.transactionId!);

    return {
      ok: true,
      status: "pending",
      intentId,
      transactionId: darajaResult.transactionId,
    };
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

  // ---------------------------------------------------------------------------
  // STK Query Fallback (30s timeout)
  // ---------------------------------------------------------------------------

  private scheduleStkQueryFallback(
    intentId: string,
    tenantId: string,
    checkoutRequestId: string,
  ): void {
    const firstScheduledAt = Date.now();

    // Use a delayed queue message as a timer. After 30s, the queue handler
    // checks if the transaction is still pending and queries Daraja.
    void this.env.WEBHOOK_QUEUE.send({
      type: "stk_query_fallback",
      intentId,
      tenantId,
      checkoutRequestId,
      firstScheduledAt,
      scheduledAt: firstScheduledAt,
      requiredDelayMs: PaymentOrchestrator.STK_CALLBACK_GRACE_MS,
      attempt: 1,
    }).catch(() => {});
  }

  /**
   * Query Daraja for STK Push status and update records.
   * Called by the queue handler after the 30s delay.
   */
  async queryStkStatus(
    intentId: string,
    tenantId: string,
    checkoutRequestId: string,
    attempt: number,
    firstScheduledAt: number,
  ): Promise<void> {
    // Check if already resolved
    const intent = await this.env.PLATFORM_DB.prepare(
      "SELECT status FROM payment_intents WHERE id = ? AND tenant_id = ?",
    )
      .bind(intentId, tenantId)
      .first<{ status: string }>();

    if (!intent || intent.status !== "pending") return;

    const result = await this.daraja.stkQuery(checkoutRequestId, this.env);

    if (result.resolved) {
      const status = result.resultCode === 0 ? "completed" : "failed";

      await this.env.PLATFORM_DB.prepare(
        "UPDATE payment_transactions SET status = ?, updated_at = datetime('now') WHERE intent_id = ? AND tenant_id = ?",
      )
        .bind(status, intentId, tenantId)
        .run();

      await this.updateIntentStatus(intentId, status);
      await this.recordEvent(intentId, tenantId, "stk_query_resolved", status, {
        attempt,
        resultCode: result.resultCode,
        resultDesc: result.resultDesc,
      });
    } else if (attempt < PaymentOrchestrator.STK_QUERY_MAX_ATTEMPTS) {
      // Retry: re-queue with incremented attempt
      void this.env.WEBHOOK_QUEUE.send({
        type: "stk_query_fallback",
        intentId,
        tenantId,
        checkoutRequestId,
        firstScheduledAt,
        scheduledAt: Date.now(),
        requiredDelayMs: PaymentOrchestrator.STK_QUERY_POLL_INTERVAL_MS,
        attempt: attempt + 1,
      }).catch(() => {});
    } else {
      // Max retries exceeded: emit callback delay security event
      await emitSecurityEvent(this.env, {
        type: SecurityEventType.PAYMENT_CALLBACK_DELAY,
        tenantId,
        actorType: "system",
        actorId: "stk-query-fallback",
        metadata: {
          intentId,
          checkoutRequestId,
          attempts: attempt,
          elapsedMs: Math.max(0, Date.now() - firstScheduledAt),
        },
        timestamp: Date.now(),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Paystack guest payment (alternative to M-Pesa STK push)
  // ---------------------------------------------------------------------------

  async initiatePaystackPayment(req: PaymentOrchestratorRequest & {
    email?: string;
    callbackUrl?: string;
    paystackSecretKey: string;
  }): Promise<PaymentOrchestratorResult & { authorizationUrl?: string; accessCode?: string; reference?: string }> {
    const idempotencyKey = await this.computeIdempotencyKey(req);
    const existing = await this.findExistingIntent(req.tenantId, idempotencyKey);
    if (existing) {
      return { ok: true, status: existing.status, intentId: existing.id };
    }

    const intentId = generateEntityId("pay");
    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO payment_intents
       (id, tenant_id, subscriber_id, domain_id, amount, currency, status, description, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, 'initiated', ?, ?)`,
    )
      .bind(intentId, req.tenantId, req.subscriberId, req.domainId, req.amount, req.currency, req.description, idempotencyKey)
      .run();

    await this.recordEvent(intentId, req.tenantId, "paystack_init", "initiated", {
      workflowId: req.workflowId,
      correlationId: req.correlationId,
    });

    const reference = `ps_${intentId.slice(0, 12)}_${Date.now()}`;
    const baseUrl = this.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
    const resp = await fetch(`${baseUrl}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${req.paystackSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: req.email ?? `${req.subscriberId}@guest.concierge-ai.co`,
        amount: req.amount * 100,
        reference,
        currency: req.currency,
        metadata: {
          tenantId: req.tenantId,
          subscriberId: req.subscriberId,
          intentId,
          workflowId: req.workflowId,
          type: "guest_room_payment",
        },
        callback_url: req.callbackUrl,
      }),
    });

    const data = await resp.json() as { status: boolean; data?: { access_code: string; authorization_url: string; reference: string } };
    if (!data.status || !data.data) {
      await this.updateIntentStatus(intentId, "failed");
      await this.recordEvent(intentId, req.tenantId, "paystack_failed", "failed", { error: "initialization_failed" });
      return { ok: false, status: "failed", intentId, error: "Paystack initialization failed" };
    }

    await this.createTransaction(intentId, req.tenantId, data.data.reference, "paystack", { accessCode: data.data.access_code });
    await this.updateIntentStatus(intentId, "pending", data.data.reference);
    await this.recordEvent(intentId, req.tenantId, "paystack_pending", "pending", { reference: data.data.reference });

    return {
      ok: true,
      status: "pending",
      intentId,
      accessCode: data.data.access_code,
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference,
    };
  }
}
