import { describe, it, expect, vi } from "vitest";
import { langoPayA2AClient } from "../langopay/a2a-client";
import type { Env } from "../shared/types";

function createEnv(row: Record<string, unknown> | null) {
  const firstMock = vi.fn(async () => row);
  const bindMock = vi.fn(() => ({ first: firstMock }));
  const prepareMock = vi.fn(() => ({ bind: bindMock }));

  return {
    env: {
      PLATFORM_DB: {
        prepare: prepareMock,
      },
    } as unknown as Env,
    prepareMock,
    bindMock,
    firstMock,
  };
}

describe("langoPayA2AClient.queryStatus", () => {
  it("returns normalized status and details when transaction exists", async () => {
    const { env } = createEnv({
      transaction_id: "pay_txn_1",
      provider_txn_id: "chk_1",
      transaction_status: "pending",
      intent_id: "pay_1",
      tenant_id: "tenant_1",
      intent_status: "pending",
      amount: 3500,
      currency: "KES",
      mpesa_reference: "ABCD1234",
      created_at: "2026-03-22 12:00:00",
    });

    const result = await langoPayA2AClient.queryStatus("chk_1", env, "tenant_1");

    expect(result.status).toBe("pending");
    expect(result.details).toMatchObject({
      transactionId: "pay_txn_1",
      providerTransactionId: "chk_1",
      intentId: "pay_1",
      tenantId: "tenant_1",
      transactionStatus: "pending",
      amount: 3500,
      currency: "KES",
      mpesaReference: "ABCD1234",
    });
  });

  it("returns not_found when no matching transaction exists", async () => {
    const { env } = createEnv(null);

    const result = await langoPayA2AClient.queryStatus("missing_txn", env, "tenant_1");

    expect(result.status).toBe("not_found");
    expect(result.details).toMatchObject({
      transactionId: "missing_txn",
      tenantId: "tenant_1",
      error: "Transaction not found",
    });
  });

  it("queries without tenant filter when tenant is not provided", async () => {
    const { env, bindMock } = createEnv(null);

    await langoPayA2AClient.queryStatus("tx_any", env);

    expect(bindMock).toHaveBeenCalledWith("tx_any", "tx_any", "tx_any", null, null);
  });
});
