import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../ingress/middleware/a2a-auth", () => ({
  mcpBearerAuth: async (_c: unknown, next: () => Promise<void>) => next(),
}));

vi.mock("../ingress/middleware/rate-limit", () => ({
  paymentRateLimit: async (_c: unknown, next: () => Promise<void>) => next(),
}));

import { mcp } from "../routes/mcp";
import { DarajaClient } from "../langopay/daraja-client";
import { PaystackClient } from "../langopay/paystack-client";
import type { Env } from "../shared/types";

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

function createEnv(overrides?: {
  transactionRow?: Record<string, unknown> | null;
  balanceRow?: Record<string, unknown> | null;
  subscriptionRow?: Record<string, unknown> | null;
}) {
  const db = {
    prepare: vi.fn((sql: string) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => {
          if (sql.includes("FROM payment_transactions pt")) {
            return overrides?.transactionRow ?? null;
          }

          if (sql.includes("FROM payment_intents") && sql.includes("credited")) {
            return overrides?.balanceRow ?? { credited: 0, pending_loss: 0, tx_count: 0 };
          }

          if (sql.includes("FROM billing_subscriptions")) {
            return overrides?.subscriptionRow ?? null;
          }

          return null;
        }),
        run: vi.fn(async () => ({ success: true })),
      })),
    })),
  };

  const queue = {
    send: vi.fn(async () => undefined),
  };

  return {
    PLATFORM_DB: db,
    WEBHOOK_QUEUE: queue,
  } as unknown as Env;
}

describe("mcp route contracts", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns MCP tool discovery payload", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", { method: "GET" }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { tools?: Array<{ id: string }> };
    const toolIds = (body.tools ?? []).map((tool) => tool.id);
    expect(toolIds).toEqual([
      "send_mpesa",
      "pay_bill",
      "check_balance",
      "check_transaction",
      "b2c_disburse",
      "bulk_payroll",
      "reverse_transaction",
      "send_invoice",
      "schedule_payment",
      "create_subscription",
      "pause_subscription",
      "resume_subscription",
      "cancel_subscription",
    ]);
  });

  it("returns 400 for unknown tools", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "does_not_exist", args: {} }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Unknown MCP tool" });
  });

  it("returns 400 when check_transaction is missing tenantId and identifiers", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "check_transaction", args: {} }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "tenantId and transactionId or intentId are required" });
  });

  it("returns 404 when check_transaction cannot find a record", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "check_transaction",
          args: { tenantId: "tenant_1", transactionId: "missing" },
        }),
      }),
      createEnv({ transactionRow: null }),
      createExecutionContext(),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, status: "not_found", error: "Transaction not found" });
  });

  it("returns transaction contract for check_transaction success", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "check_transaction",
          args: { tenantId: "tenant_1", transactionId: "chk_1" },
        }),
      }),
      createEnv({
        transactionRow: {
          transaction_id: "pay_txn_1",
          provider_txn_id: "chk_1",
          transaction_status: "pending",
          intent_id: "pay_1",
          intent_status: "pending",
          amount: 1200,
          currency: "KES",
          mpesa_reference: "RXYZ123",
          created_at: "2026-03-22 12:00:00",
        },
      }),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      transaction: { providerTransactionId: string; amount: number; currency: string };
    };

    expect(body.ok).toBe(true);
    expect(body.status).toBe("pending");
    expect(body.transaction.providerTransactionId).toBe("chk_1");
    expect(body.transaction.amount).toBe(1200);
    expect(body.transaction.currency).toBe("KES");
  });

  it("returns provider contract for check_transaction when source=provider", async () => {
    vi.spyOn(DarajaClient.prototype, "queryTransactionStatus").mockResolvedValue({
      ok: true,
      status: "pending",
      transactionId: "orig_conv_1",
      conversationId: "conv_1",
      raw: { ResponseCode: "0" },
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "check_transaction",
          args: { tenantId: "tenant_1", transactionId: "RXYZ123", source: "provider" },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "pending",
      transaction: {
        transactionId: "orig_conv_1",
        conversationId: "conv_1",
        source: "provider",
        requestedTransactionId: "RXYZ123",
        raw: { ResponseCode: "0" },
      },
    });
  });

  it("returns 400 when check_balance is missing tenantId", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "check_balance", args: {} }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "tenantId is required" });
  });

  it("returns estimated balance contract", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "check_balance", args: { tenantId: "tenant_1" } }),
      }),
      createEnv({ balanceRow: { credited: 5000, pending_loss: 800, tx_count: 7 } }),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      balance: { available: number; transactionCount: number };
    };

    expect(body.ok).toBe(true);
    expect(body.status).toBe("estimated");
    expect(body.balance.available).toBe(4200);
    expect(body.balance.transactionCount).toBe(7);
  });

  it("returns provider contract for check_balance when source=provider", async () => {
    vi.spyOn(DarajaClient.prototype, "queryAccountBalance").mockResolvedValue({
      ok: true,
      status: "pending",
      transactionId: "bal_orig_1",
      conversationId: "bal_conv_1",
      raw: { ResponseCode: "0" },
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "check_balance", args: { tenantId: "tenant_1", source: "provider" } }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "pending",
      balance: {
        transactionId: "bal_orig_1",
        conversationId: "bal_conv_1",
        source: "provider",
        raw: { ResponseCode: "0" },
      },
    });
  });

  it("returns schedule_payment success contract", async () => {
    const env = createEnv();
    const runAt = new Date(Date.now() + 60_000).toISOString();

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "schedule_payment",
          args: {
            tenantId: "tenant_1",
            subscriberId: "sub_1",
            domainId: "domain_1",
            phone: "+254700000011",
            amount: 1999,
            runAt,
            recurringInterval: "monthly",
            occurrences: 3,
          },
        }),
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect((env.WEBHOOK_QUEUE as unknown as { send: ReturnType<typeof vi.fn> }).send).toHaveBeenCalledTimes(1);
  });

  it("creates paystack subscription contract", async () => {
    const env = createEnv();
    vi.spyOn(PaystackClient.prototype, "createSubscription").mockResolvedValue({
      ok: true,
      customerCode: "CUS_1",
      planCode: "PLN_1",
      subscriptionCode: "SUB_1",
      nextPaymentDate: "2026-04-01T00:00:00.000Z",
      status: "active",
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "create_subscription",
          args: {
            tenantId: "tenant_1",
            subscriberId: "sub_1",
            email: "user@example.com",
            amount: 1500,
            interval: "monthly",
            name: "Pro Plan",
          },
        }),
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      subscription: { id: string; providerSubscriptionId: string };
    };

    expect(body.ok).toBe(true);
    expect(body.status).toBe("active");
    expect(body.subscription.id).toMatch(/^sub_/);
    expect(body.subscription.providerSubscriptionId).toBe("SUB_1");
  });

  it("pauses paystack subscription contract", async () => {
    const env = createEnv({
      subscriptionRow: {
        id: "sub_123",
        provider_subscription_id: "SUB_1",
      },
    });

    vi.spyOn(PaystackClient.prototype, "disableSubscription").mockResolvedValue({ ok: true, status: "cancelled" });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "pause_subscription",
          args: { tenantId: "tenant_1", subscriptionId: "sub_123" },
        }),
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, status: "paused", subscriptionId: "sub_123" });
  });
});
