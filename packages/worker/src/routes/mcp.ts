import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
import { errorResponse, log } from "../shared/utils/index";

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

mcp.post("/", async (c) => {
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
    return c.json({ ok: false, status: "not_implemented", error: "check_transaction not implemented yet" });
  }

  if (tool === "check_balance") {
    return c.json({ ok: false, status: "not_implemented", error: "check_balance not implemented yet" });
  }

  if (tool === "bulk_payroll") {
    return c.json({ ok: false, status: "not_implemented", error: "bulk_payroll not implemented yet" });
  }

  return errorResponse("Unknown MCP tool", 400);
});

export { mcp };
