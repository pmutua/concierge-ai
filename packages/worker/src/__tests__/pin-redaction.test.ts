// =============================================================================
// Concierge AI — PIN Redaction Tests
// =============================================================================

import { describe, it, expect } from "vitest";
import { detectAndRedactPin } from "../shared/utils/pin-redaction";

describe("detectAndRedactPin", () => {
  it("detects PIN with explicit context", () => {
    const result = detectAndRedactPin("my pin is 1234");
    expect(result.detected).toBe(true);
    expect(result.redacted).not.toContain("1234");
    expect(result.redacted).toContain("****");
  });

  it("detects M-Pesa PIN context", () => {
    const result = detectAndRedactPin("mpesa pin 4567");
    expect(result.detected).toBe(true);
    expect(result.redacted).not.toContain("4567");
  });

  it("detects hyphenated M-Pesa PIN context", () => {
    const result = detectAndRedactPin("my m-pesa pin is 123456");
    expect(result.detected).toBe(true);
    expect(result.redacted).not.toContain("123456");
  });

  it("does not flag normal numbers without PIN context", () => {
    const result = detectAndRedactPin("I want to pay 5000 KES");
    expect(result.detected).toBe(false);
    expect(result.redacted).toBe("I want to pay 5000 KES");
  });

  it("does not flag short transaction references", () => {
    const result = detectAndRedactPin("My order is 42");
    expect(result.detected).toBe(false);
  });

  it("is case insensitive", () => {
    const result = detectAndRedactPin("MY PIN IS 9876");
    expect(result.detected).toBe(true);
  });

  it("returns original message when no PIN detected", () => {
    const message = "Hello, I need help with my account";
    const result = detectAndRedactPin(message);
    expect(result.detected).toBe(false);
    expect(result.redacted).toBe(message);
    expect(result.matches).toHaveLength(0);
  });

  it("handles 5-digit PINs", () => {
    const result = detectAndRedactPin("pin 12345");
    expect(result.detected).toBe(true);
  });

  it("handles 6-digit PINs", () => {
    const result = detectAndRedactPin("pin 123456");
    expect(result.detected).toBe(true);
  });
});
