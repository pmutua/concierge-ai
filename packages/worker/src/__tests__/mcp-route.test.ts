import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../ingress/middleware/a2a-auth", () => ({
  mcpBearerAuth: async (_c: unknown, next: () => Promise<void>) => next(),
}));

vi.mock("../ingress/middleware/rate-limit", () => ({
  paymentRateLimit: async (_c: unknown, next: () => Promise<void>) => next(),
}));

import { mcp } from "../routes/mcp";
import { DarajaClient } from "../langopay/daraja-client";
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
        body: JSON.stringify({
          tool: "check_balance",
          args: { tenantId: "tenant_1" },
        }),
      }),
      createEnv({
        balanceRow: {
          credited: 5000,
          pending_loss: 800,
          tx_count: 7,
        },
      }),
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
        body: JSON.stringify({
          tool: "check_balance",
          args: { tenantId: "tenant_1", source: "provider" },
        }),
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

  it("returns partial summary for bulk_payroll with mixed recipient validity", async () => {
    const b2cSpy = vi.spyOn(DarajaClient.prototype, "b2cDisburse").mockResolvedValue({
      ok: true,
      status: "pending",
      transactionId: "b2c_ref_1",
      conversationId: "conv_1",
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "bulk_payroll",
          args: {
            tenantId: "tenant_1",
            domainId: "domain_1",
            recipients: [
              { subscriberId: "", phone: "+254700000001", amount: 3000 },
              { subscriberId: "sub_2", phone: "+254700000002", amount: 2500 },
            ],
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      summary: { totalRecipients: number; successful: number; failed: number };
    };

    expect(body.ok).toBe(false);
    expect(body.status).toBe("partial");
    expect(body.summary).toEqual({ totalRecipients: 2, successful: 1, failed: 1 });
    expect(b2cSpy).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for b2c_disburse with missing required fields", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "b2c_disburse", args: { tenantId: "tenant_1" } }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "tenantId, phone and amount are required" });
  });

  it("returns b2c_disburse success contract", async () => {
    vi.spyOn(DarajaClient.prototype, "b2cDisburse").mockResolvedValue({
      ok: true,
      status: "pending",
      transactionId: "b2c_ref_123",
      conversationId: "conv_123",
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "b2c_disburse",
          args: {
            tenantId: "tenant_1",
            phone: "+254700000001",
            amount: 1500,
            description: "Payroll payout",
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "pending",
      transactionId: "b2c_ref_123",
      conversationId: "conv_123",
    });
  });

  it("returns reverse_transaction success contract", async () => {
    vi.spyOn(DarajaClient.prototype, "reverseTransaction").mockResolvedValue({
      ok: true,
      status: "pending",
      reversalId: "rev_001",
      conversationId: "conv_777",
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "reverse_transaction",
          args: {
            tenantId: "tenant_1",
            transactionId: "RXYZ123",
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "pending",
      reversalId: "rev_001",
      conversationId: "conv_777",
    });
  });

  it("returns send_invoice success contract", async () => {
    vi.spyOn(DarajaClient.prototype, "createInvoice").mockResolvedValue({
      ok: true,
      status: "queued",
      invoiceId: "INV_12345",
    });

    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: "send_invoice",
          args: {
            tenantId: "tenant_1",
            customerName: "Jane Doe",
            customerPhone: "+254700000002",
            amount: 2400,
            description: "Invoice for rent",
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "queued",
      invoiceId: "INV_12345",
    });
  });

  it("returns 400 for schedule_payment with missing required fields", async () => {
    const response = await mcp.fetch(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: "schedule_payment", args: { tenantId: "tenant_1" } }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "tenantId, subscriberId, domainId, phone, amount and runAt are required",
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
            description: "Rent payment",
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
    const body = (await response.json()) as {
      ok: boolean;
      status: string;
      schedule: { scheduleId: string; scheduleType: string; recurringInterval?: string; remainingRuns?: number };
    };

    expect(body.ok).toBe(true);
    expect(body.status).toBe("scheduled");
    expect(body.schedule.scheduleId).toMatch(/^sched_/);
    expect(body.schedule.scheduleType).toBe("recurring");
    expect(body.schedule.recurringInterval).toBe("monthly");
    expect(body.schedule.remainingRuns).toBe(3);

    expect((env.WEBHOOK_QUEUE as unknown as { send: ReturnType<typeof vi.fn> }).send).toHaveBeenCalledTimes(1);
  });
});
