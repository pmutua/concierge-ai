// =============================================================================
// Concierge AI — A2A Protocol Routes
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { log } from "../shared/utils/index";
import { LANGOPAY_AGENT_CARD, langoPayA2AClient } from "../langopay/a2a-client";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
import { DarajaClient } from "../langopay/daraja-client";
import {
  a2aBearerAuth,
  checkOperationScope,
  emitMcpScopeDenied,
  type A2AJwtClaims,
} from "../ingress/middleware/a2a-auth";

const a2a = new Hono<{ Bindings: Env }>();

// Agent card discovery (public — no auth required)
a2a.get("/.well-known/agent.json", (c) => {
  return c.json({
    ...LANGOPAY_AGENT_CARD,
    url: new URL("/a2a", c.req.url).toString(),
  });
});

// A2A task handler (inbound A2A requests FROM other agents)
a2a.post("/a2a", a2aBearerAuth, async (c) => {
  const claims = c.get("a2aClaims" as never) as A2AJwtClaims;
  const body = await c.req.json();
  log("info", "A2A task received", { method: body.method, id: body.id, tenantId: claims.tenant_id });

  // Extract skill from A2A message metadata or text
  const params = body.params as Record<string, unknown> | undefined;
  const metadata = params?.metadata as Record<string, unknown> | undefined;
  let skill = String(metadata?.skill ?? "");

  // Fallback: try to parse skill from message text
  if (!skill) {
    const message = params?.message as { parts?: Array<{ text?: string }> } | undefined;
    const textPart = message?.parts?.[0]?.text;
    if (textPart) {
      try {
        const parsed = JSON.parse(textPart) as Record<string, unknown>;
        skill = String(parsed.action ?? parsed.skill ?? "stk-push");
      } catch {
        skill = "stk-push";
      }
    }
  }

  // Scope enforcement
  const scopeCheck = checkOperationScope(claims, skill);
  if (!scopeCheck.allowed) {
    await emitMcpScopeDenied(c, "scope_denied", scopeCheck.requiredScope, scopeCheck.grantedScopes);
    return c.json(
      {
        jsonrpc: "2.0",
        id: body.id,
        error: { code: -32600, message: `Scope '${scopeCheck.requiredScope}' required` },
      },
      403,
    );
  }

  // Parse payment request from A2A message
  const message = (params?.message as { parts?: Array<{ text?: string }> });
  const textPart = message?.parts?.[0]?.text;
  let paymentArgs: Record<string, unknown> = {};
  if (textPart) {
    try {
      paymentArgs = JSON.parse(textPart) as Record<string, unknown>;
    } catch {
      // non-JSON text, leave empty
    }
  }

  // Enforce tenant_id from JWT — never trust request body
  const tenantId = claims.tenant_id;
  const daraja = new DarajaClient();

  if (skill === "status" || skill === "check_transaction") {
    const transactionId = String(
      paymentArgs.transactionId ?? paymentArgs.intentId ?? paymentArgs.checkoutRequestId ?? "",
    );

    if (!transactionId) {
      return c.json(
        {
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32602, message: "Missing transactionId or intentId" },
        },
        400,
      );
    }

    const statusResult = await langoPayA2AClient.queryStatus(transactionId, c.env, tenantId);
    const state =
      statusResult.status === "not_found"
        ? "failed"
        : statusResult.status === "pending" || statusResult.status === "initiated"
          ? "working"
          : "completed";

    return c.json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        id: params?.id ?? body.id,
        status: {
          state,
          message: {
            role: "agent",
            parts: [
              {
                type: "text",
                text: JSON.stringify({
                  ok: statusResult.status !== "not_found",
                  status: statusResult.status,
                  details: statusResult.details,
                }),
              },
            ],
          },
        },
      },
    });
  }

  if (skill === "b2c") {
    const phone = String(paymentArgs.phone ?? paymentArgs.subscriberPhone ?? "");
    const amount = Number(paymentArgs.amount ?? 0);
    const description = String(paymentArgs.description ?? "A2A B2C disbursement");

    if (!phone || !Number.isFinite(amount) || amount <= 0) {
      return c.json(
        {
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32602, message: "Missing required B2C parameters" },
        },
        400,
      );
    }

    const result = await daraja.b2cDisburse(
      {
        tenantId,
        subscriberPhone: phone,
        amount,
        description,
        commandId: String(paymentArgs.commandId ?? "BusinessPayment"),
        occasion: String(paymentArgs.occasion ?? description),
        reference: String(paymentArgs.reference ?? `a2a_b2c_${crypto.randomUUID().slice(0, 8)}`),
      },
      c.env,
    );

    return c.json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        id: params?.id ?? body.id,
        status: {
          state: result.ok ? "working" : "failed",
          message: {
            role: "agent",
            parts: [
              {
                type: "text",
                text: JSON.stringify({
                  ok: result.ok,
                  status: result.status ?? (result.ok ? "pending" : "failed"),
                  transactionId: result.transactionId,
                  conversationId: result.conversationId,
                  error: result.error,
                }),
              },
            ],
          },
        },
      },
    });
  }

  if (skill === "reversal") {
    const transactionId = String(paymentArgs.transactionId ?? paymentArgs.checkoutRequestId ?? "");
    if (!transactionId) {
      return c.json(
        {
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32602, message: "Missing transactionId for reversal" },
        },
        400,
      );
    }

    const receiverParty = String(paymentArgs.receiverParty ?? "").trim();
    const result = await daraja.reverseTransaction(
      {
        tenantId,
        transactionId,
        amount: Number(paymentArgs.amount ?? 0),
        remarks: String(paymentArgs.remarks ?? "A2A reversal request"),
        occasion: String(paymentArgs.occasion ?? "reversal"),
        receiverParty: receiverParty.length > 0 ? receiverParty : undefined,
      },
      c.env,
    );

    return c.json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        id: params?.id ?? body.id,
        status: {
          state: result.ok ? "working" : "failed",
          message: {
            role: "agent",
            parts: [
              {
                type: "text",
                text: JSON.stringify({
                  ok: result.ok,
                  status: result.status ?? (result.ok ? "pending" : "failed"),
                  reversalId: result.reversalId,
                  conversationId: result.conversationId,
                  error: result.error,
                }),
              },
            ],
          },
        },
      },
    });
  }

  if (skill === "bill-manager" || skill === "bill_manager") {
    const customerName = String(paymentArgs.customerName ?? "");
    const customerPhone = String(paymentArgs.customerPhone ?? paymentArgs.phone ?? "");
    const customerEmail = String(paymentArgs.customerEmail ?? "").trim();
    const dueDate = String(paymentArgs.dueDate ?? "").trim();
    const amount = Number(paymentArgs.amount ?? 0);
    const description = String(paymentArgs.description ?? "A2A invoice");

    if (!customerName || !customerPhone || !Number.isFinite(amount) || amount <= 0) {
      return c.json(
        {
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32602, message: "Missing invoice parameters" },
        },
        400,
      );
    }

    const result = await daraja.createInvoice(
      {
        tenantId,
        externalReference: String(paymentArgs.externalReference ?? `inv_${crypto.randomUUID().slice(0, 8)}`),
        customerName,
        customerPhone,
        amount,
        description,
        dueDate: dueDate.length > 0 ? dueDate : undefined,
        customerEmail: customerEmail.length > 0 ? customerEmail : undefined,
        sendSms: Boolean(paymentArgs.sendSms ?? true),
        sendEmail: Boolean(paymentArgs.sendEmail ?? customerEmail.length > 0),
      },
      c.env,
    );

    return c.json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        id: params?.id ?? body.id,
        status: {
          state: result.ok ? "working" : "failed",
          message: {
            role: "agent",
            parts: [
              {
                type: "text",
                text: JSON.stringify({
                  ok: result.ok,
                  status: result.status ?? (result.ok ? "queued" : "failed"),
                  invoiceId: result.invoiceId,
                  error: result.error,
                }),
              },
            ],
          },
        },
      },
    });
  }

  const subscriberId = String(paymentArgs.subscriberId ?? "");
  const domainId = String(paymentArgs.domainId ?? "");
  const amount = Number(paymentArgs.amount ?? 0);
  const phone = String(paymentArgs.phone ?? paymentArgs.subscriberPhone ?? "");
  const description = String(paymentArgs.description ?? "A2A payment");
  const workflowId = String(paymentArgs.workflowId ?? `a2a_${crypto.randomUUID().slice(0, 8)}`);

  if (!subscriberId || !phone || !Number.isFinite(amount) || amount <= 0) {
    return c.json(
      {
        jsonrpc: "2.0",
        id: body.id,
        error: { code: -32602, message: "Missing required payment parameters" },
      },
      400,
    );
  }

  const orchestrator = new PaymentOrchestrator(c.env);
  const result = await orchestrator.initiateStkPush({
    tenantId,
    subscriberId,
    domainId,
    amount,
    currency: String(paymentArgs.currency ?? "KES"),
    description,
    phone,
    workflowId,
  });

  const state = result.ok ? "completed" : "failed";
  return c.json({
    jsonrpc: "2.0",
    id: body.id,
    result: {
      id: params?.id ?? body.id,
      status: {
        state,
        message: {
          role: "agent",
          parts: [
            {
              type: "text",
              text: JSON.stringify({
                ok: result.ok,
                status: result.status,
                intentId: result.intentId,
                transactionId: result.transactionId,
                error: result.error,
              }),
            },
          ],
        },
      },
    },
  });
});

export { a2a };
