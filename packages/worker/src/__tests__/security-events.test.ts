// =============================================================================
// Concierge AI — Security Events Tests
// =============================================================================

import { describe, it, expect } from "vitest";
import {
  SecurityEventType,
  hashPii,
} from "../shared/security-events";

describe("SecurityEventType", () => {
  it("defines all required event types", () => {
    expect(SecurityEventType.PIN_DISCLOSURE_ATTEMPT).toBe("PIN_DISCLOSURE_ATTEMPT");
    expect(SecurityEventType.PAYMENT_POLICY_DENIED).toBe("PAYMENT_POLICY_DENIED");
    expect(SecurityEventType.PAYMENT_RISK_ESCALATED).toBe("PAYMENT_RISK_ESCALATED");
    expect(SecurityEventType.PAYMENT_CALLBACK_DELAY).toBe("PAYMENT_CALLBACK_DELAY");
    expect(SecurityEventType.A2A_AUTH_FAILURE).toBe("A2A_AUTH_FAILURE");
    expect(SecurityEventType.MCP_SCOPE_DENIED).toBe("MCP_SCOPE_DENIED");
    expect(SecurityEventType.TENANT_AUTHZ_DENIED).toBe("TENANT_AUTHZ_DENIED");
    expect(SecurityEventType.ADMIN_PERMISSION_DENIED).toBe("ADMIN_PERMISSION_DENIED");
    expect(SecurityEventType.TEAM_MEMBER_INVITED).toBe("TEAM_MEMBER_INVITED");
    expect(SecurityEventType.TEAM_MEMBER_SUSPENDED).toBe("TEAM_MEMBER_SUSPENDED");
    expect(SecurityEventType.TEAM_ROLE_CHANGED).toBe("TEAM_ROLE_CHANGED");
    expect(SecurityEventType.BILLING_PLAN_CHANGED).toBe("BILLING_PLAN_CHANGED");
    expect(SecurityEventType.CHANNEL_CONFIGURED).toBe("CHANNEL_CONFIGURED");
    expect(SecurityEventType.PAYMENT_RETRIED).toBe("PAYMENT_RETRIED");
    expect(SecurityEventType.TENANT_SETTINGS_CHANGED).toBe("TENANT_SETTINGS_CHANGED");
  });

  it("has exactly 17 event types", () => {
    expect(Object.keys(SecurityEventType)).toHaveLength(17);
  });
});

describe("hashPii", () => {
  it("returns a 64-character hex string (SHA-256)", async () => {
    const result = await hashPii("test@example.com");
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[a-f0-9]{64}$/);
  });

  it("produces consistent hashes for same input", async () => {
    const a = await hashPii("subscriber_001");
    const b = await hashPii("subscriber_001");
    expect(a).toBe(b);
  });

  it("produces different hashes for different inputs", async () => {
    const a = await hashPii("subscriber_001");
    const b = await hashPii("subscriber_002");
    expect(a).not.toBe(b);
  });

  it("handles empty string", async () => {
    const result = await hashPii("");
    expect(result).toHaveLength(64);
  });

  it("handles phone numbers", async () => {
    const result = await hashPii("+254712345678");
    expect(result).toHaveLength(64);
    expect(result).not.toContain("+254");
  });
});
