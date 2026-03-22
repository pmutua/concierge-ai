import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../ingress/middleware/a2a-auth", () => ({
  mcpBearerAuth: async (_c: unknown, next: () => Promise<void>) => next(),
}));

vi.mock("../ingress/middleware/rate-limit", () => ({
  paymentRateLimit: async (_c: unknown, next: () => Promise<void>) => next(),
}));

import { mcp } from "../routes/mcp";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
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
      })),
    })),
  };

  return {
    PLATFORM_DB: db,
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
      "bulk_payroll",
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

  it("returns partial summary for bulk_payroll with mixed recipient validity", async () => {
    const initiateSpy = vi
      .spyOn(PaymentOrchestrator.prototype, "initiateStkPush")
      .mockResolvedValue({ ok: true, status: "pending", intentId: "pay_1", transactionId: "chk_1" });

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
    expect(initiateSpy).toHaveBeenCalledTimes(1);
  });
});
