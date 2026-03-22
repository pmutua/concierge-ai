import { describe, it, expect, vi } from "vitest";
import { daraja } from "../routes/daraja";
import type { Env } from "../shared/types";

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

function buildCallbackPayload(checkoutRequestId: string, resultCode = 0) {
  return {
    Body: {
      stkCallback: {
        CheckoutRequestID: checkoutRequestId,
        ResultCode: resultCode,
        ResultDesc: resultCode === 0 ? "Success" : "Failed",
      },
    },
  };
}

describe("daraja callback route", () => {
  it("returns ok and skips DB processing when signature verification fails", async () => {
    const firstMock = vi.fn(async () => null);
    const runMock = vi.fn(async () => ({ success: true }));
    const bindMock = vi.fn(() => ({ first: firstMock, run: runMock }));
    const prepareMock = vi.fn(() => ({ bind: bindMock }));

    const env = {
      DARAJA_PASSKEY: "test-passkey",
      PLATFORM_DB: {
        prepare: prepareMock,
      },
    } as unknown as Env;

    const payload = buildCallbackPayload("chk_sig_fail");
    const response = await daraja.fetch(
      new Request("http://localhost/callback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Callback-Signature": "not-a-valid-signature",
        },
        body: JSON.stringify(payload),
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(prepareMock).not.toHaveBeenCalled();
  });

  it("returns ok without updates for idempotent terminal transaction callbacks", async () => {
    const firstMock = vi.fn(async () => ({
      id: "pay_txn_1",
      intent_id: "pay_1",
      tenant_id: "tenant_1",
      status: "completed",
    }));
    const runMock = vi.fn(async () => ({ success: true }));
    const bindMock = vi.fn(() => ({ first: firstMock, run: runMock }));
    const prepareMock = vi.fn(() => ({ bind: bindMock }));

    const env = {
      DARAJA_PASSKEY: "",
      PLATFORM_DB: {
        prepare: prepareMock,
      },
    } as unknown as Env;

    const payload = buildCallbackPayload("chk_done");
    const response = await daraja.fetch(
      new Request("http://localhost/callback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(prepareMock).toHaveBeenCalledTimes(1);
    expect(runMock).not.toHaveBeenCalled();
  });
});
