import type { Env } from "../shared/types";

export interface KycResult {
  ok: boolean;
  requiredTier: "none" | "basic" | "full";
  currentTier: "none" | "basic" | "full";
  reason?: string;
}

export async function checkKyc(
  env: Env,
  tenantId: string,
  subscriberId: string,
  amount: number,
): Promise<KycResult> {
  const row = await env.PLATFORM_DB.prepare(
    "SELECT kyc_status FROM subscribers WHERE id = ? AND tenant_id = ?",
  )
    .bind(subscriberId, tenantId)
    .first<{ kyc_status: "none" | "basic" | "full" }>();

  const currentTier = row?.kyc_status ?? "none";
  const requiredTier = amount >= 50000 ? "full" : amount >= 10000 ? "basic" : "none";

  const tierRank = { none: 0, basic: 1, full: 2 } as const;
  const ok = tierRank[currentTier] >= tierRank[requiredTier];

  return {
    ok,
    currentTier,
    requiredTier,
    reason: ok ? undefined : "KYC tier insufficient for requested amount",
  };
}
