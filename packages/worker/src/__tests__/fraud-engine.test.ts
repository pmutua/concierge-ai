// =============================================================================
// Concierge AI — Fraud Engine Tests
// =============================================================================

import { describe, it, expect, vi } from "vitest";
import { evaluateFraud } from "../langopay/fraud-engine";
import type { Env } from "../shared/types";

// Mock D1 database
function mockEnv(overrides?: {
  recentCount?: number;
  subscriberCreatedAt?: string;
}): Env {
  const recentCount = overrides?.recentCount ?? 0;
  const subscriberCreatedAt = overrides?.subscriberCreatedAt;

  const mockedPrepare = vi.fn().mockImplementation((query: string) => {
    // velocity check
    if (query.includes("COUNT(*)")) {
      return {
        bind: () => ({
          first: () => Promise.resolve({ count: recentCount }),
        }),
      };
    }
    // subscriber age check
    if (query.includes("created_at FROM subscribers")) {
      return {
        bind: () => ({
          first: () =>
            subscriberCreatedAt
              ? Promise.resolve({ created_at: subscriberCreatedAt })
              : Promise.resolve(null),
        }),
      };
    }
    return {
      bind: () => ({ first: () => Promise.resolve(null), run: () => Promise.resolve() }),
    };
  });

  return {
    PLATFORM_DB: { prepare: mockedPrepare } as unknown as D1Database,
  } as Env;
}

describe("evaluateFraud", () => {
  it("allows low-risk transactions", async () => {
    const env = mockEnv();
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 500,
      phone: "+254712345678",
    });

    expect(result.decision).toBe("allow");
    expect(result.score).toBeLessThan(50);
  });

  it("blocks high-amount transactions (>= 200000)", async () => {
    const env = mockEnv();
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 200000,
      phone: "+254712345678",
    });

    expect(result.decision).toBe("block");
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.flags.some((f) => f.ruleId === "amount_high")).toBe(true);
  });

  it("flags medium-amount transactions for review", async () => {
    const env = mockEnv();
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 60000,
      phone: "+254712345678",
    });

    expect(result.flags.some((f) => f.ruleId === "amount_medium")).toBe(true);
  });

  it("flags velocity violations (3+ in 10 min)", async () => {
    const env = mockEnv({ recentCount: 5 });
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 500,
      phone: "+254712345678",
    });

    expect(result.flags.some((f) => f.ruleId === "velocity_10min")).toBe(true);
  });

  it("flags new subscribers with high amounts", async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const env = mockEnv({ subscriberCreatedAt: twoHoursAgo });
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 25000,
      phone: "+254712345678",
    });

    expect(result.flags.some((f) => f.ruleId === "new_subscriber")).toBe(true);
  });

  it("escalates to review when score is 50-79", async () => {
    // Velocity (30) + medium amount (40) = 70 → review
    const env = mockEnv({ recentCount: 3 });
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 55000,
      phone: "+254712345678",
    });

    expect(result.decision).toBe("review");
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.score).toBeLessThan(80);
  });

  it("returns no flags for safe transactions", async () => {
    const env = mockEnv();
    const result = await evaluateFraud(env, {
      tenantId: "ten_001",
      subscriberId: "sub_001",
      amount: 100,
      phone: "+254712345678",
    });

    expect(result.flags).toHaveLength(0);
    expect(result.decision).toBe("allow");
    expect(result.score).toBe(0);
  });
});
