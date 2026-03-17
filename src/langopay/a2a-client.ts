// =============================================================================
// Kynes MAP — LangoPay A2A Client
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

import type { Env, A2ATaskRequest, A2ATaskResponse, A2AAgentCard } from "../shared/types.js";
import { log } from "../shared/utils.js";

// ---------------------------------------------------------------------------
// LangoPay Agent Card (A2A discovery)
// ---------------------------------------------------------------------------

export const LANGOPAY_AGENT_CARD: A2AAgentCard = {
  name: "LangoPay",
  description: "Payment Intelligence Agent — M-Pesa STK Push, B2C, balance inquiries",
  url: "https://langopay.kynes.ai/.well-known/agent.json",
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
              }),
            },
          ],
        },
        metadata: {
          tenantId: params.tenantId,
          workflowId: params.workflowId,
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

    // ---------------------
    // V1 STUB: Simulate A2A response
    // In production, this would be:
    //   const res = await fetch(LANGOPAY_A2A_ENDPOINT, {
    //     method: "POST",
    //     headers: {
    //       "Content-Type": "application/json",
    //       "Authorization": `Bearer ${params.env.LANGOPAY_A2A_SECRET}`,
    //     },
    //     body: JSON.stringify(a2aRequest),
    //   });
    //   const a2aResponse = await res.json() as A2ATaskResponse;
    // ---------------------

    const a2aResponse: A2ATaskResponse = {
      jsonrpc: "2.0",
      id: taskId,
      result: {
        id: taskId,
        status: {
          state: "completed",
          message: {
            role: "agent",
            parts: [
              {
                type: "text",
                text: JSON.stringify({
                  transactionId: `MPESA_${Date.now()}`,
                  status: "initiated",
                  message: `STK Push sent to ${this.maskPhone(params.subscriberPhone)} for KES ${params.amount}`,
                }),
              },
            ],
          },
        },
      },
    };

    // Parse response
    if (a2aResponse.error) {
      log("error", "LangoPay A2A: payment failed", {
        taskId,
        error: a2aResponse.error.message,
      });
      return {
        ok: false,
        error: a2aResponse.error.message,
      };
    }

    const resultText = a2aResponse.result?.status.message?.parts[0]?.text;
    if (!resultText) {
      return { ok: false, error: "Empty response from LangoPay" };
    }

    try {
      const parsed = JSON.parse(resultText) as {
        transactionId: string;
        status: string;
        message: string;
      };

      log("info", "LangoPay A2A: payment initiated", {
        taskId,
        transactionId: parsed.transactionId,
      });

      return {
        ok: true,
        transactionId: parsed.transactionId,
        status: parsed.status,
      };
    } catch {
      return { ok: true, status: "initiated" };
    }
  }

  /**
   * Query transaction status via A2A.
   */
  async queryStatus(
    transactionId: string,
    _env: Env,
  ): Promise<{ status: string; details?: Record<string, unknown> }> {
    // V1 STUB
    log("info", "LangoPay A2A: querying transaction status", { transactionId });
    void _env;
    return { status: "completed" };
  }

  /** Mask phone number for logs (privacy). */
  private maskPhone(phone: string): string {
    if (phone.length <= 6) return "***";
    return phone.slice(0, 4) + "****" + phone.slice(-2);
  }
}

export const langoPayA2AClient = new LangoPayA2AClient();
