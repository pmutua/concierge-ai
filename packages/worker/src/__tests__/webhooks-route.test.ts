import { describe, expect, it, vi } from "vitest";
import { webhooks } from "../routes/webhooks";
import type { Env } from "../shared/types";

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

function createEnv() {
  const db = {
    prepare: vi.fn((sql: string) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => {
          if (sql.includes("FROM billing_events")) {
            return null;
          }
          if (sql.includes("FROM billing_subscriptions")) {
            return { id: "sub_1", tenant_id: "tenant_1" };
          }
          return null;
        }),
        run: vi.fn(async () => ({ success: true })),
      })),
    })),
  };

  return {
    PLATFORM_DB: db,
    PAYSTACK_WEBHOOK_SECRET: "whsec_test_123",
  } as unknown as Env;
}

async function signPayload(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

describe("webhooks paystack route", () => {
  it("returns 401 for invalid signature", async () => {
    const body = JSON.stringify({ event: "subscription.create", data: { subscription_code: "SUB_1" } });

    const response = await webhooks.fetch(
      new Request("http://localhost/paystack", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-paystack-signature": "bad_signature",
        },
        body,
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Invalid webhook signature" });
  });

  it("accepts valid signature and records billing event", async () => {
    const env = createEnv();
    const body = JSON.stringify({
      event: "subscription.create",
      data: {
        subscription_code: "SUB_1",
        next_payment_date: "2026-05-01T00:00:00.000Z",
      },
    });
    const signature = await signPayload(env.PAYSTACK_WEBHOOK_SECRET!, body);

    const response = await webhooks.fetch(
      new Request("http://localhost/paystack", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-paystack-signature": signature,
        },
        body,
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});
