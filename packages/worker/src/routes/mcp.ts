import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
import { errorResponse, log } from "../shared/utils/index";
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
      { id: "bulk_payroll", name: "Bulk Payroll", description: "Batch B2C disbursement" },
    ],
  });
});

mcp.post("/", mcpBearerAuth, paymentRateLimit, async (c) => {
  const body = (await c.req.json()) as { tool?: string; args?: Record<string, unknown> };
  const tool = body.tool ?? "";
  const args = body.args ?? {};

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

    if (!tenantId || (!transactionId && !intentId)) {
      return errorResponse("tenantId and transactionId or intentId are required", 400);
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
    if (!tenantId) {
      return errorResponse("tenantId is required", 400);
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

    const orchestrator = new PaymentOrchestrator(c.env);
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

      const result = await orchestrator.initiateStkPush({
        tenantId,
        subscriberId,
        domainId,
        amount,
        currency: String(recipient.currency ?? "KES"),
        description,
        phone,
        workflowId: `${workflowId}_${index + 1}`,
      });

      results.push({
        ok: result.ok,
        index,
        subscriberId,
        intentId: result.intentId,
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

  return errorResponse("Unknown MCP tool", 400);
});

export { mcp };
