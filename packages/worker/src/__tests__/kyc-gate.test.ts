// =============================================================================
// Concierge AI — KYC Gate Tests
// =============================================================================

import { describe, it, expect, vi } from "vitest";
import { checkKyc } from "../langopay/kyc-gate";
import type { Env } from "../shared/types";

function mockEnv(kycStatus: "none" | "basic" | "full" | null): Env {
  const mockedPrepare = vi.fn().mockReturnValue({
    bind: () => ({
      first: () =>
        kycStatus !== null
          ? Promise.resolve({ kyc_status: kycStatus })
          : Promise.resolve(null),
    }),
  });

  return {
    PLATFORM_DB: { prepare: mockedPrepare } as unknown as D1Database,
  } as Env;
}

describe("checkKyc", () => {
  it("allows small amounts with no KYC", async () => {
    const env = mockEnv("none");
    const result = await checkKyc(env, "ten_001", "sub_001", 5000);
    expect(result.ok).toBe(true);
    expect(result.requiredTier).toBe("none");
  });

  it("requires basic KYC for amounts >= 10000", async () => {
    const env = mockEnv("none");
    const result = await checkKyc(env, "ten_001", "sub_001", 15000);
    expect(result.ok).toBe(false);
    expect(result.requiredTier).toBe("basic");
    expect(result.currentTier).toBe("none");
  });

  it("allows amounts >= 10000 with basic KYC", async () => {
    const env = mockEnv("basic");
    const result = await checkKyc(env, "ten_001", "sub_001", 15000);
    expect(result.ok).toBe(true);
  });

  it("requires full KYC for amounts >= 50000", async () => {
    const env = mockEnv("basic");
    const result = await checkKyc(env, "ten_001", "sub_001", 75000);
    expect(result.ok).toBe(false);
    expect(result.requiredTier).toBe("full");
    expect(result.currentTier).toBe("basic");
  });

  it("allows amounts >= 50000 with full KYC", async () => {
    const env = mockEnv("full");
    const result = await checkKyc(env, "ten_001", "sub_001", 100000);
    expect(result.ok).toBe(true);
  });

  it("defaults to 'none' tier for unknown subscriber", async () => {
    const env = mockEnv(null);
    const result = await checkKyc(env, "ten_001", "sub_unknown", 5000);
    expect(result.ok).toBe(true);
    expect(result.currentTier).toBe("none");
  });

  it("provides a reason when KYC is insufficient", async () => {
    const env = mockEnv("none");
    const result = await checkKyc(env, "ten_001", "sub_001", 50000);
    expect(result.ok).toBe(false);
    expect(result.reason).toBeDefined();
    expect(result.reason).toContain("insufficient");
  });
});
