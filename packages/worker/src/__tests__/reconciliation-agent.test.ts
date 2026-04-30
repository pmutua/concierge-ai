import { describe, it, expect, vi, beforeEach } from "vitest";
import { runReconciliation } from "../features/reconciliation-agent";
import type { Env } from "../shared/types";

function createMockEnv(opts: {
  unreconciledPayments?: unknown[];
  matchingOrder?: unknown;
  intentAmount?: number;
}) {
  const { unreconciledPayments = [], matchingOrder = null, intentAmount = 5000 } = opts;

  const db = {
    prepare: vi.fn((sql: string) => ({
      bind: vi.fn(() => ({
        all: vi.fn(async () => {
          if (sql.includes("reconciliation_status = 'pending'")) {
            return { results: unreconciledPayments };
          }
          return { results: [] };
        }),
        first: vi.fn(async () => {
          if (sql.includes("FROM payment_intents")) return { amount: intentAmount };
          if (sql.includes("FROM orders")) return matchingOrder;
          return null;
        }),
        run: vi.fn(async () => ({ success: true })),
      })),
      all: vi.fn(async () => {
        if (sql.includes("reconciliation_status = 'pending'")) {
          return { results: unreconciledPayments };
        }
        return { results: [] };
      }),
      first: vi.fn(async () => null),
      run: vi.fn(async () => ({ success: true })),
    })),
  };

  return { PLATFORM_DB: db } as unknown as Env;
}

describe("reconciliation-agent", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("returns zero summary when no unreconciled payments", async () => {
    const env = createMockEnv({});
    const result = await runReconciliation(env);

    expect(result.total_processed).toBe(0);
    expect(result.matched).toBe(0);
    expect(result.disputes_created).toBe(0);
  });

  it("matches payment to order within time window", async () => {
    const now = new Date().toISOString();
    const env = createMockEnv({
      unreconciledPayments: [
        { id: "tx_1", intent_id: "int_1", tenant_id: "ten_hotel_01", amount: 0, created_at: now, provider_ref: "REF1" },
      ],
      matchingOrder: { id: "ord_1", total_amount: 5000, created_at: now },
      intentAmount: 5000,
    });

    const result = await runReconciliation(env);
    expect(result.matched).toBe(1);
    expect(result.disputes_created).toBe(0);
  });

  it("creates dispute when no matching order found", async () => {
    const now = new Date().toISOString();
    const env = createMockEnv({
      unreconciledPayments: [
        { id: "tx_2", intent_id: "int_2", tenant_id: "ten_hotel_01", amount: 0, created_at: now, provider_ref: null },
      ],
      matchingOrder: null,
      intentAmount: 3000,
    });

    const result = await runReconciliation(env);
    expect(result.matched).toBe(0);
    expect(result.disputes_created).toBe(1);
    expect(result.unmatched).toBe(1);
  });
});
