// =============================================================================
// Concierge AI — LangoPay A2A Client
// =============================================================================
// Implements the A2A protocol client for delegating payment operations
// from domain sub-agents to LangoPay.
//
// Protocol: Google/Linux Foundation A2A (JSON-RPC 2.0 over HTTPS)
// Design from: docs/02-system-architecture.md, docs/03-worker-runtime-design.md
//
// LangoPay is the SOLE M-Pesa execution layer. No domain agent touches Daraja.
// Every payment is delegated here via A2A.
// =============================================================================

import type { Env, A2ATaskRequest, A2AAgentCard } from "../shared/types";
import { log } from "../shared/utils";
import { PaymentOrchestrator } from "./payment-orchestrator";

// ---------------------------------------------------------------------------
// LangoPay Agent Card (A2A discovery)
// ---------------------------------------------------------------------------

export const LANGOPAY_AGENT_CARD: A2AAgentCard = {
  name: "LangoPay",
  description: "Payment Intelligence Agent — M-Pesa STK Push, B2C, balance inquiries",
  url: "https://langopay.concierge.ai/.well-known/agent.json",
  version: "1.0.0",
  capabilities: {
    streaming: false,
    pushNotifications: true,
  },
  skills: [
    {
      id: "stk-push",
      name: "M-Pesa STK Push",
      description: "Initiate a customer-to-business payment via M-Pesa STK Push",
    },
    {
      id: "b2c",
      name: "M-Pesa B2C",
      description: "Send money from business to customer M-Pesa account",
    },
    {
      id: "reversal",
      name: "Transaction Reversal",
      description: "Reverse an erroneous M-Pesa transaction",
    },
    {
      id: "bill-manager",
      name: "Bill Manager Invoice",
      description: "Create and send an invoice using Daraja Bill Manager",
    },
    {
      id: "balance",
      name: "Balance Inquiry",
      description: "Check M-Pesa business account balance",
    },
    {
      id: "status",
      name: "Transaction Status",
      description: "Query status of a previous transaction",
    },
  ],
};

// ---------------------------------------------------------------------------
// Payment Request Types
// ---------------------------------------------------------------------------

interface PaymentRequest {
  tenantId: string;
  subscriberId: string;
  domainId: string;
  subscriberPhone: string;
  amount: number;
  currency: string;
  description: string;
  workflowId: string;
  env: Env;
}

interface PaymentResult {
  ok: boolean;
  transactionId?: string;
  error?: string;
  status?: string;
}

// ---------------------------------------------------------------------------
// Daraja STK Push Adapter
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// A2A Client
// ---------------------------------------------------------------------------

class LangoPayA2AClient {
  /**
   * Request an M-Pesa STK Push payment via A2A protocol.
   *
   * In production this calls the LangoPay A2A endpoint.
   * For MVP this is a stub that simulates the A2A flow.
   */
  async requestPayment(params: PaymentRequest): Promise<PaymentResult> {
    const taskId = `pay_${crypto.randomUUID().slice(0, 12)}`;

    // Build A2A task request (JSON-RPC 2.0) — used in production call
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const a2aRequest: A2ATaskRequest = {
      jsonrpc: "2.0",
      method: "tasks/send",
      id: taskId,
      params: {
        id: taskId,
        message: {
          role: "user",
          parts: [
            {
              type: "text",
              text: JSON.stringify({
                action: "stk-push",
                phone: params.subscriberPhone,
                amount: params.amount,
                currency: params.currency,
                description: params.description,
                tenantId: params.tenantId,
                workflowId: params.workflowId,
                subscriberId: params.subscriberId,
                domainId: params.domainId,
              }),
            },
          ],
        },
        metadata: {
          tenantId: params.tenantId,
          workflowId: params.workflowId,
          subscriberId: params.subscriberId,
          domainId: params.domainId,
        },
      },
    };

    log("info", "LangoPay A2A: requesting payment", {
      taskId,
      tenantId: params.tenantId,
      amount: params.amount,
      currency: params.currency,
      phone: this.maskPhone(params.subscriberPhone),
      a2aMethod: a2aRequest.method,
    });

    const orchestrator = new PaymentOrchestrator(params.env);
    const result = await orchestrator.initiateStkPush({
      tenantId: params.tenantId,
      subscriberId: params.subscriberId,
      domainId: params.domainId,
      amount: params.amount,
      currency: params.currency,
      description: params.description,
      phone: params.subscriberPhone,
      workflowId: params.workflowId,
    });

    if (!result.ok) {
      log("error", "LangoPay A2A: payment failed", {
        taskId,
        error: result.error,
      });
      return { ok: false, error: result.error, status: result.status };
    }

    log("info", "LangoPay A2A: payment initiated", {
      taskId,
      transactionId: result.transactionId,
    });

    return {
      ok: true,
      transactionId: result.transactionId,
      status: result.status,
    };
  }

  /**
   * Query transaction status via A2A.
   */
  async queryStatus(
    transactionId: string,
    env: Env,
    tenantId?: string,
  ): Promise<{ status: string; details?: Record<string, unknown> }> {
    log("info", "LangoPay A2A: querying transaction status", {
      transactionId,
      tenantId,
    });

    const row = await env.PLATFORM_DB.prepare(
      `SELECT
        pt.id as transaction_id,
        pt.provider_txn_id,
        pt.status as transaction_status,
        pi.id as intent_id,
        pi.tenant_id,
        pi.status as intent_status,
        pi.amount,
        pi.currency,
        pi.mpesa_reference,
        pi.created_at
       FROM payment_transactions pt
       JOIN payment_intents pi ON pi.id = pt.intent_id
       WHERE (pt.provider_txn_id = ? OR pt.id = ? OR pi.id = ?)
         AND (? IS NULL OR pi.tenant_id = ?)
       ORDER BY pt.created_at DESC
       LIMIT 1`,
    )
      .bind(transactionId, transactionId, transactionId, tenantId ?? null, tenantId ?? null)
      .first<{
        transaction_id: string;
        provider_txn_id: string;
        transaction_status: string;
        intent_id: string;
        tenant_id: string;
        intent_status: string;
        amount: number;
        currency: string;
        mpesa_reference: string | null;
        created_at: string;
      }>();

    if (!row) {
      return {
        status: "not_found",
        details: {
          transactionId,
          tenantId,
          error: "Transaction not found",
        },
      };
    }

    return {
      status: row.intent_status,
      details: {
        transactionId: row.transaction_id,
        providerTransactionId: row.provider_txn_id,
        intentId: row.intent_id,
        tenantId: row.tenant_id,
        transactionStatus: row.transaction_status,
        amount: Number(row.amount ?? 0),
        currency: row.currency ?? "KES",
        mpesaReference: row.mpesa_reference ?? undefined,
        createdAt: row.created_at,
      },
    };
  }

  /** Mask phone number for logs (privacy). */
  private maskPhone(phone: string): string {
    if (phone.length <= 6) return "***";
    return phone.slice(0, 4) + "****" + phone.slice(-2);
  }
}

export const langoPayA2AClient = new LangoPayA2AClient();
