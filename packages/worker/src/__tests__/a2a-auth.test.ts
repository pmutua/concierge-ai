// =============================================================================
// Concierge AI — A2A Auth Middleware Tests
// =============================================================================

import { describe, it, expect } from "vitest";
import { checkOperationScope } from "../ingress/middleware/a2a-auth";
import type { A2AJwtClaims } from "../ingress/middleware/a2a-auth";

describe("checkOperationScope", () => {
  const baseClaims: A2AJwtClaims = {
    sub: "client-123",
    aud: "langopay",
    tenant_id: "ten_001",
    scope: "payment:read",
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
  };

  it("allows read operations with payment:read scope", () => {
    const result = checkOperationScope(baseClaims, "check_balance");
    expect(result.allowed).toBe(true);
    expect(result.requiredScope).toBe("payment:read");
  });

  it("allows status operations with payment:read scope", () => {
    const result = checkOperationScope(baseClaims, "check_transaction");
    expect(result.allowed).toBe(true);
  });

  it("denies write operations with only payment:read scope", () => {
    const result = checkOperationScope(baseClaims, "send_mpesa");
    expect(result.allowed).toBe(false);
    expect(result.requiredScope).toBe("payment:write");
  });

  it("denies stk-push with only payment:read scope", () => {
    const result = checkOperationScope(baseClaims, "stk-push");
    expect(result.allowed).toBe(false);
  });

  it("allows write operations with payment:write scope", () => {
    const claims = { ...baseClaims, scope: "payment:write" };
    const result = checkOperationScope(claims, "send_mpesa");
    expect(result.allowed).toBe(true);
  });

  it("allows all operations with wildcard scope", () => {
    const claims = { ...baseClaims, scope: "*" };
    expect(checkOperationScope(claims, "send_mpesa").allowed).toBe(true);
    expect(checkOperationScope(claims, "check_balance").allowed).toBe(true);
    expect(checkOperationScope(claims, "bulk_payroll").allowed).toBe(true);
  });

  it("handles comma-separated scopes", () => {
    const claims = { ...baseClaims, scope: "payment:read,payment:write" };
    expect(checkOperationScope(claims, "send_mpesa").allowed).toBe(true);
    expect(checkOperationScope(claims, "check_balance").allowed).toBe(true);
  });

  it("defaults to payment:write for unknown operations", () => {
    const result = checkOperationScope(baseClaims, "unknown_operation");
    expect(result.allowed).toBe(false);
    expect(result.requiredScope).toBe("payment:write");
  });

  it("returns granted scopes in result", () => {
    const claims = { ...baseClaims, scope: "payment:read,payment:write" };
    const result = checkOperationScope(claims, "send_mpesa");
    expect(result.grantedScopes).toBe("payment:read,payment:write");
  });
});
