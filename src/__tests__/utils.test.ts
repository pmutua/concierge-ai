// =============================================================================
// Kynes MAP — Shared Utilities Tests
// =============================================================================

import { describe, it, expect } from "vitest";
import {
  generateCorrelationId,
  normalizeE164,
  safeJsonParse,
  secureCompare,
} from "../shared/utils.js";
import { buildSessionKey, parseSessionKey } from "../shared/types.js";

describe("generateCorrelationId", () => {
  it("returns a string with expected format", () => {
    const id = generateCorrelationId();
    expect(id).toMatch(/^kynes_\d+_[a-f0-9]+$/);
    expect(id.length).toBeGreaterThan(10);
  });

  it("generates unique IDs", () => {
    const a = generateCorrelationId();
    const b = generateCorrelationId();
    expect(a).not.toBe(b);
  });
});

describe("normalizeE164", () => {
  it("normalizes Kenyan number with 0 prefix", () => {
    expect(normalizeE164("0712345678")).toBe("+254712345678");
  });

  it("normalizes Kenyan number with 254 prefix", () => {
    expect(normalizeE164("254712345678")).toBe("+254712345678");
  });

  it("keeps already-E164 number", () => {
    expect(normalizeE164("+254712345678")).toBe("+254712345678");
  });

  it("handles number with spaces", () => {
    expect(normalizeE164("0712 345 678")).toBe("+254712345678");
  });
});

describe("safeJsonParse", () => {
  it("parses valid JSON", () => {
    expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
  });

  it("returns null for invalid JSON", () => {
    expect(safeJsonParse("not json")).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(safeJsonParse("")).toBeNull();
  });
});

describe("secureCompare", () => {
  it("returns true for equal strings", () => {
    expect(secureCompare("abc123", "abc123")).toBe(true);
  });

  it("returns false for different strings", () => {
    expect(secureCompare("abc123", "abc456")).toBe(false);
  });

  it("returns false for different lengths", () => {
    expect(secureCompare("short", "much-longer-string")).toBe(false);
  });
});

describe("buildSessionKey / parseSessionKey", () => {
  it("round-trips correctly", () => {
    const parts = {
      tenantId: "t_001",
      domainId: "real-estate",
      channelType: "whatsapp" as const,
      subscriberId: "+254712345678",
    };

    const key = buildSessionKey(parts);
    expect(key).toBe("t_001:real-estate:whatsapp:+254712345678");

    const parsed = parseSessionKey(key);
    expect(parsed).toEqual(parts);
  });

  it("returns null for invalid key", () => {
    expect(parseSessionKey("too:few")).toBeNull();
    expect(parseSessionKey("")).toBeNull();
  });
});
