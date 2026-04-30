import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
import { DarajaClient } from "../langopay/daraja-client";
import { PaystackClient } from "../langopay/paystack-client";
import { errorResponse, generateEntityId, log } from "../shared/utils/index";
import { mcpBearerAuth } from "../ingress/middleware/a2a-auth";
import { paymentRateLimit } from "../ingress/middleware/rate-limit";

const mcp = new Hono<{ Bindings: Env }>();

mcp.get("/", (c) => {
  return c.json({
    tools: [
      { id: "send_mpesa", name: "Send M-Pesa", description: "Initiate a customer STK push" },
      { id: "pay_bill", name: "Pay Bill", description: "Pay a bill via M-Pesa" },
      { id: "check_balance", name: "Check Balance", description: "Query M-Pesa balance" },
      { id: "check_transaction", name: "Check Transaction", description: "Query M-Pesa transaction status" },
      { id: "b2c_disburse", name: "B2C Disburse", description: "Send funds from business wallet to subscriber" },
      { id: "bulk_payroll", name: "Bulk Payroll", description: "Batch B2C disbursement" },
      { id: "reverse_transaction", name: "Reverse Transaction", description: "Request reversal for an M-Pesa transaction" },
      { id: "send_invoice", name: "Send Invoice", description: "Create and deliver a Bill Manager invoice" },
      { id: "schedule_payment", name: "Schedule Payment", description: "Schedule one-time or recurring payment execution" },
      { id: "create_subscription", name: "Create Subscription", description: "Create Paystack card subscription billing" },
      { id: "pause_subscription", name: "Pause Subscription", description: "Pause Paystack subscription billing" },
      { id: "resume_subscription", name: "Resume Subscription", description: "Resume Paystack subscription billing" },
      { id: "cancel_subscription", name: "Cancel Subscription", description: "Cancel Paystack subscription billing" },
    ],
  });
});

mcp.post("/", mcpBearerAuth, paymentRateLimit, async (c) => {
  const body = (await c.req.json()) as { tool?: string; args?: Record<string, unknown> };
  const tool = body.tool ?? "";
  const args = body.args ?? {};
  const daraja = new DarajaClient();
  const paystack = new PaystackClient();

  if (tool === "send_mpesa" || tool === "pay_bill") {
    const tenantId = String(args.tenantId ?? "");
    const subscriberId = String(args.subscriberId ?? "");
    const domainId = String(args.domainId ?? "");
    const amount = Number(args.amount ?? 0);
    const phone = String(args.phone ?? "");
    const description = String(args.description ?? "M-Pesa payment");
    const workflowId = String(args.workflowId ?? `mcp_${crypto.randomUUID().slice(0, 8)}`);

    if (!tenantId || !subscriberId || !domainId || !phone || !Number.isFinite(amount) || amount <= 0) {
      return errorResponse("Missing required MCP payment fields", 400);
    }

    try {
      const orchestrator = new PaymentOrchestrator(c.env);
      const result = await orchestrator.initiateStkPush({
        tenantId,
        subscriberId,
        domainId,
        amount,
        currency: String(args.currency ?? "KES"),
        description,
        phone,
        workflowId,
      });

      return c.json({ ok: result.ok, status: result.status, intentId: result.intentId, transactionId: result.transactionId, error: result.error });
    } catch (err) {
      log("error", "MCP payment execution failed", {
        tenantId,
        subscriberId,
        domainId,
        error: err instanceof Error ? err.message : String(err),
      });
      return c.json({ ok: false, status: "failed", error: "Payment execution failed" }, 500);
    }
  }

  if (tool === "check_transaction") {
    const tenantId = String(args.tenantId ?? "");
    const transactionId = String(args.transactionId ?? "");
    const intentId = String(args.intentId ?? "");
    const source = String(args.source ?? "db").toLowerCase();

    if (!tenantId || (!transactionId && !intentId)) {
      return errorResponse("tenantId and transactionId or intentId are required", 400);
    }

    if (source === "provider") {
      const providerTxnId = transactionId || intentId;
      const providerResult = await daraja.queryTransactionStatus(
        {
          tenantId,
          transactionId: providerTxnId,
          partyA: String(args.partyA ?? "").trim() || undefined,
          identifierType: String(args.identifierType ?? "").trim() || undefined,
          remarks: String(args.remarks ?? "").trim() || undefined,
          occasion: String(args.occasion ?? "").trim() || undefined,
        },
        c.env,
      );

      if (!providerResult.ok) {
        return c.json({ ok: false, status: "failed", error: providerResult.error, raw: providerResult.raw }, 502);
      }

      return c.json({
        ok: true,
        status: providerResult.status ?? "pending",
        transaction: {
          transactionId: providerResult.transactionId,
          conversationId: providerResult.conversationId,
          source: "provider",
          requestedTransactionId: providerTxnId,
          raw: providerResult.raw,
        },
      });
    }

    const row = await c.env.PLATFORM_DB.prepare(
      `SELECT pt.id as transaction_id, pt.provider_txn_id, pt.status as transaction_status,
        pi.id as intent_id, pi.status as intent_status, pi.amount, pi.currency, pi.mpesa_reference,
        pi.created_at
       FROM payment_transactions pt
       JOIN payment_intents pi ON pi.id = pt.intent_id
       WHERE pi.tenant_id = ?
         AND (pt.provider_txn_id = ? OR pt.id = ? OR pi.id = ?)
       ORDER BY pt.created_at DESC
       LIMIT 1`,
    )
      .bind(tenantId, transactionId, transactionId, intentId)
      .first<{
        transaction_id: string;
        provider_txn_id: string;
        transaction_status: string;
        intent_id: string;
        intent_status: string;
        amount: number;
        currency: string;
        mpesa_reference: string | null;
        created_at: string;
      }>();

    if (!row) {
      return c.json({ ok: false, status: "not_found", error: "Transaction not found" }, 404);
    }

    return c.json({
      ok: true,
      status: row.intent_status,
      transaction: {
        transactionId: row.transaction_id,
        providerTransactionId: row.provider_txn_id,
        intentId: row.intent_id,
        amount: Number(row.amount ?? 0),
        currency: row.currency ?? "KES",
        mpesaRef: row.mpesa_reference ?? undefined,
        createdAt: row.created_at,
        transactionStatus: row.transaction_status,
      },
    });
  }

  if (tool === "check_balance") {
    const tenantId = String(args.tenantId ?? "");
    const source = String(args.source ?? "db").toLowerCase();
    if (!tenantId) {
      return errorResponse("tenantId is required", 400);
    }

    if (source === "provider") {
      const providerResult = await daraja.queryAccountBalance(
        {
          tenantId,
          partyA: String(args.partyA ?? "").trim() || undefined,
          remarks: String(args.remarks ?? "").trim() || undefined,
        },
        c.env,
      );

      if (!providerResult.ok) {
        return c.json({ ok: false, status: "failed", error: providerResult.error, raw: providerResult.raw }, 502);
      }

      return c.json({
        ok: true,
        status: providerResult.status ?? "pending",
        balance: {
          transactionId: providerResult.transactionId,
          conversationId: providerResult.conversationId,
          source: "provider",
          raw: providerResult.raw,
        },
      });
    }

    const month = await c.env.PLATFORM_DB.prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) as credited,
        COALESCE(SUM(CASE WHEN status IN ('failed', 'cancelled') THEN amount ELSE 0 END), 0) as pending_loss,
        COUNT(*) as tx_count
       FROM payment_intents
       WHERE tenant_id = ?
         AND created_at >= date('now', 'start of month')`,
    )
      .bind(tenantId)
      .first<{ credited: number; pending_loss: number; tx_count: number }>();

    const estimatedAvailable = Number((month?.credited ?? 0) - (month?.pending_loss ?? 0));

    return c.json({
      ok: true,
      status: "estimated",
      balance: {
        currency: "KES",
        available: estimatedAvailable,
        creditedThisMonth: Number(month?.credited ?? 0),
        pendingRiskAmount: Number(month?.pending_loss ?? 0),
        transactionCount: month?.tx_count ?? 0,
      },
      note: "Estimated tenant balance from recorded payment intents. Daraja account balance query can be added when provider endpoint is enabled.",
    });
  }

  if (tool === "bulk_payroll") {
    const tenantId = String(args.tenantId ?? "");
    const domainId = String(args.domainId ?? "");
    const workflowId = String(args.workflowId ?? `bulk_${crypto.randomUUID().slice(0, 8)}`);
    const recipients = (args.recipients as Array<Record<string, unknown>> | undefined) ?? [];

    if (!tenantId || !domainId || recipients.length === 0) {
      return errorResponse("tenantId, domainId and recipients[] are required", 400);
    }

    const results: Array<Record<string, unknown>> = [];

    for (const [index, recipient] of recipients.entries()) {
      const subscriberId = String(recipient.subscriberId ?? "");
      const phone = String(recipient.phone ?? "");
      const amount = Number(recipient.amount ?? 0);
      const description = String(recipient.description ?? `Bulk payroll payout #${index + 1}`);

      if (!subscriberId || !phone || !Number.isFinite(amount) || amount <= 0) {
        results.push({
          ok: false,
          index,
          subscriberId,
          error: "Invalid recipient payload",
        });
        continue;
      }

      const result = await daraja.b2cDisburse(
        {
          tenantId,
          subscriberPhone: phone,
          amount,
          description,
          reference: `${workflowId}_${index + 1}`,
          commandId: String(recipient.commandId ?? "BusinessPayment"),
          occasion: String(recipient.occasion ?? "bulk-payroll"),
        },
        c.env,
      );

      results.push({
        ok: result.ok,
        index,
        subscriberId,
        transactionId: result.transactionId,
        status: result.status,
        error: result.error,
      });
    }

    const okCount = results.filter((r) => r.ok === true).length;
    return c.json({
      ok: okCount === results.length,
      status: okCount === results.length ? "completed" : "partial",
      summary: {
        totalRecipients: results.length,
        successful: okCount,
        failed: results.length - okCount,
      },
      results,
    });
  }

  if (tool === "b2c_disburse") {
    const tenantId = String(args.tenantId ?? "");
    const phone = String(args.phone ?? args.subscriberPhone ?? "");
    const amount = Number(args.amount ?? 0);
    const description = String(args.description ?? "B2C disbursement");

    if (!tenantId || !phone || !Number.isFinite(amount) || amount <= 0) {
      return errorResponse("tenantId, phone and amount are required", 400);
    }

    const result = await daraja.b2cDisburse(
      {
        tenantId,
        subscriberPhone: phone,
        amount,
        description,
        reference: String(args.reference ?? `b2c_${crypto.randomUUID().slice(0, 8)}`),
        commandId: String(args.commandId ?? "BusinessPayment"),
        occasion: String(args.occasion ?? description),
      },
      c.env,
    );

    if (!result.ok) {
      return c.json({ ok: false, status: "failed", error: result.error, raw: result.raw }, 502);
    }

    return c.json({
      ok: true,
      status: result.status ?? "pending",
      transactionId: result.transactionId,
      conversationId: result.conversationId,
    });
  }

  if (tool === "reverse_transaction") {
    const tenantId = String(args.tenantId ?? "");
    const transactionId = String(args.transactionId ?? "");
    const receiverParty = String(args.receiverParty ?? "").trim();

    if (!tenantId || !transactionId) {
      return errorResponse("tenantId and transactionId are required", 400);
    }

    const result = await daraja.reverseTransaction(
      {
        tenantId,
        transactionId,
        amount: Number(args.amount ?? 0),
        remarks: String(args.remarks ?? "MCP reversal request"),
        occasion: String(args.occasion ?? "reversal"),
        receiverParty: receiverParty.length > 0 ? receiverParty : undefined,
      },
      c.env,
    );

    if (!result.ok) {
      return c.json({ ok: false, status: "failed", error: result.error, raw: result.raw }, 502);
    }

    return c.json({
      ok: true,
      status: result.status ?? "pending",
      reversalId: result.reversalId,
      conversationId: result.conversationId,
    });
  }

  if (tool === "send_invoice") {
    const tenantId = String(args.tenantId ?? "");
    const customerName = String(args.customerName ?? "");
    const customerPhone = String(args.customerPhone ?? args.phone ?? "");
    const customerEmail = String(args.customerEmail ?? "").trim();
    const dueDate = String(args.dueDate ?? "").trim();
    const amount = Number(args.amount ?? 0);
    const description = String(args.description ?? "M-Pesa invoice");
    const externalReference = String(args.externalReference ?? `inv_${crypto.randomUUID().slice(0, 8)}`);

    if (!tenantId || !customerName || !customerPhone || !Number.isFinite(amount) || amount <= 0) {
      return errorResponse("tenantId, customerName, customerPhone and amount are required", 400);
    }

    const result = await daraja.createInvoice(
      {
        tenantId,
        externalReference,
        customerName,
        customerPhone,
        amount,
        description,
        dueDate: dueDate.length > 0 ? dueDate : undefined,
        customerEmail: customerEmail.length > 0 ? customerEmail : undefined,
        sendSms: Boolean(args.sendSms ?? true),
        sendEmail: Boolean(args.sendEmail ?? customerEmail.length > 0),
      },
      c.env,
    );

    if (!result.ok) {
      return c.json({ ok: false, status: "failed", error: result.error, raw: result.raw }, 502);
    }

    return c.json({
      ok: true,
      status: result.status ?? "queued",
      invoiceId: result.invoiceId,
    });
  }

  if (tool === "schedule_payment") {
    const tenantId = String(args.tenantId ?? "");
    const subscriberId = String(args.subscriberId ?? "");
    const domainId = String(args.domainId ?? "");
    const phone = String(args.phone ?? args.subscriberPhone ?? "");
    const amount = Number(args.amount ?? 0);
    const currency = String(args.currency ?? "KES");
    const description = String(args.description ?? "Scheduled payment");
    const runAt = String(args.runAt ?? "");
    const recurringInterval = String(args.recurringInterval ?? "").toLowerCase();
    const occurrences = Number(args.occurrences ?? 0);

    if (!tenantId || !subscriberId || !domainId || !phone || !Number.isFinite(amount) || amount <= 0 || !runAt) {
      return errorResponse("tenantId, subscriberId, domainId, phone, amount and runAt are required", 400);
    }

    const scheduledFor = new Date(runAt);
    if (Number.isNaN(scheduledFor.getTime())) {
      return errorResponse("runAt must be a valid ISO datetime", 400);
    }

    const supportedIntervals = ["", "daily", "weekly", "monthly"];
    if (!supportedIntervals.includes(recurringInterval)) {
      return errorResponse("recurringInterval must be one of: daily, weekly, monthly", 400);
    }

    const scheduleType = recurringInterval ? "recurring" : "one_time";
    const scheduleId = generateEntityId("sched");
    const remainingRuns = scheduleType === "recurring" && Number.isFinite(occurrences) && occurrences > 0
      ? Math.floor(occurrences)
      : null;

    await c.env.PLATFORM_DB.prepare(
      `INSERT INTO scheduled_payments
       (id, tenant_id, subscriber_id, domain_id, subscriber_phone, amount, currency, description,
        schedule_type, recurrence_interval, next_run_at, remaining_runs, status, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    )
      .bind(
        scheduleId,
        tenantId,
        subscriberId,
        domainId,
        phone,
        amount,
        currency,
        description,
        scheduleType,
        recurringInterval || null,
        scheduledFor.toISOString(),
        remainingRuns,
        JSON.stringify({ createdBy: "mcp", requestedAt: new Date().toISOString() }),
      )
      .run();

    await c.env.WEBHOOK_QUEUE.send({
      type: "scheduled_payment_execute",
      scheduleId,
      tenantId,
      dueAt: scheduledFor.getTime(),
      attempt: 1,
      scheduledAt: Date.now(),
    });

    return c.json({
      ok: true,
      status: "scheduled",
      schedule: {
        scheduleId,
        tenantId,
        subscriberId,
        domainId,
        amount,
        currency,
        runAt: scheduledFor.toISOString(),
        scheduleType,
        recurringInterval: recurringInterval || undefined,
        remainingRuns: remainingRuns ?? undefined,
      },
    });
  }

  if (tool === "create_subscription") {
    const tenantId = String(args.tenantId ?? "");
    const subscriberId = String(args.subscriberId ?? "");
    const email = String(args.email ?? "");
    const amount = Number(args.amount ?? 0);
    const interval = String(args.interval ?? "monthly").toLowerCase() as "daily" | "weekly" | "monthly" | "annually";
    const name = String(args.name ?? "Concierge Plan");
    const currency = String(args.currency ?? "KES");

    if (!tenantId || !subscriberId || !email || !Number.isFinite(amount) || amount <= 0) {
      return errorResponse("tenantId, subscriberId, email and amount are required", 400);
    }

    if (!["daily", "weekly", "monthly", "annually"].includes(interval)) {
      return errorResponse("interval must be one of: daily, weekly, monthly, annually", 400);
    }

    const providerResult = await paystack.createSubscription(
      {
        tenantId,
        subscriberId,
        email,
        amount,
        interval,
        name,
        currency,
      },
      c.env,
    );

    if (!providerResult.ok || !providerResult.subscriptionCode) {
      return c.json({ ok: false, status: "failed", error: providerResult.error, raw: providerResult.raw }, 502);
    }

    const subscriptionId = generateEntityId("sub");
    await c.env.PLATFORM_DB.prepare(
      `INSERT INTO billing_subscriptions
       (id, tenant_id, subscriber_id, email, amount, currency, interval, status,
        provider_customer_code, provider_plan_code, provider_subscription_id, next_payment_at, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        subscriptionId,
        tenantId,
        subscriberId,
        email,
        amount,
        currency,
        interval,
        providerResult.status ?? "active",
        providerResult.customerCode ?? null,
        providerResult.planCode ?? null,
        providerResult.subscriptionCode,
        providerResult.nextPaymentDate ?? null,
        JSON.stringify({ name, raw: providerResult.raw ?? {} }),
      )
      .run();

    return c.json({
      ok: true,
      status: providerResult.status ?? "active",
      subscription: {
        id: subscriptionId,
        provider: "paystack",
        providerSubscriptionId: providerResult.subscriptionCode,
        customerCode: providerResult.customerCode,
        planCode: providerResult.planCode,
        nextPaymentDate: providerResult.nextPaymentDate,
      },
    });
  }

  if (tool === "pause_subscription" || tool === "cancel_subscription" || tool === "resume_subscription") {
    const tenantId = String(args.tenantId ?? "");
    const subscriptionId = String(args.subscriptionId ?? "");

    if (!tenantId || !subscriptionId) {
      return errorResponse("tenantId and subscriptionId are required", 400);
    }

    const subscription = await c.env.PLATFORM_DB.prepare(
      `SELECT id, provider_subscription_id
       FROM billing_subscriptions
       WHERE id = ? AND tenant_id = ?
       LIMIT 1`,
    )
      .bind(subscriptionId, tenantId)
      .first<{ id: string; provider_subscription_id: string | null }>();

    if (!subscription?.provider_subscription_id) {
      return c.json({ ok: false, status: "not_found", error: "Subscription not found" }, 404);
    }

    let providerAction;
    let nextStatus = "active";
    if (tool === "resume_subscription") {
      providerAction = await paystack.enableSubscription(subscription.provider_subscription_id, c.env);
      nextStatus = "active";
    } else {
      providerAction = await paystack.disableSubscription(subscription.provider_subscription_id, c.env);
      nextStatus = tool === "pause_subscription" ? "paused" : "cancelled";
    }

    if (!providerAction.ok) {
      return c.json({ ok: false, status: "failed", error: providerAction.error, raw: providerAction.raw }, 502);
    }

    await c.env.PLATFORM_DB.prepare(
      "UPDATE billing_subscriptions SET status = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
    )
      .bind(nextStatus, subscriptionId, tenantId)
      .run();

    return c.json({ ok: true, status: nextStatus, subscriptionId });
  }

  return errorResponse("Unknown MCP tool", 400);
});

export { mcp };
