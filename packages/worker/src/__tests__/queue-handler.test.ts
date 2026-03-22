import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleQueueBatch } from "../queue/handler";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";
import type { Env } from "../shared/types";

function createAckableMessage(body: Record<string, unknown>) {
  return {
    id: "msg_1",
    timestamp: new Date(),
    attempts: 1,
    body,
    ack: vi.fn(),
    retry: vi.fn(),
  };
}

function createEnv() {
  const db = {
    prepare: vi.fn(() => ({
      bind: vi.fn(() => ({
        run: vi.fn(async () => ({ success: true })),
      })),
    })),
  };

  return {
    PLATFORM_DB: db,
  } as unknown as Env;
}

describe("handleQueueBatch stk_query_fallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retries when fallback delay has not elapsed", async () => {
    const env = createEnv();
    const msg = createAckableMessage({
      type: "stk_query_fallback",
      scheduledAt: Date.now(),
      intentId: "pay_1",
      tenantId: "tenant_1",
      checkoutRequestId: "chk_1",
      attempt: 1,
    });

    const querySpy = vi
      .spyOn(PaymentOrchestrator.prototype, "queryStkStatus")
      .mockResolvedValue(undefined);

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect(msg.retry).toHaveBeenCalledTimes(1);
    expect(msg.ack).not.toHaveBeenCalled();
    expect(querySpy).not.toHaveBeenCalled();
  });

  it("queries stk status and acknowledges when delay has elapsed", async () => {
    const env = createEnv();
    const firstScheduledAt = Date.now() - 31_000;
    const msg = createAckableMessage({
      type: "stk_query_fallback",
      firstScheduledAt,
      scheduledAt: firstScheduledAt,
      intentId: "pay_1",
      tenantId: "tenant_1",
      checkoutRequestId: "chk_1",
      attempt: 2,
    });

    const querySpy = vi
      .spyOn(PaymentOrchestrator.prototype, "queryStkStatus")
      .mockResolvedValue(undefined);

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect(querySpy).toHaveBeenCalledWith("pay_1", "tenant_1", "chk_1", 2, firstScheduledAt);
    expect(msg.ack).toHaveBeenCalledTimes(1);
    expect(msg.retry).not.toHaveBeenCalled();
  });

  it("uses 15s retry cadence for subsequent polling attempts", async () => {
    const env = createEnv();
    const firstScheduledAt = Date.now() - 55_000;
    const msg = createAckableMessage({
      type: "stk_query_fallback",
      firstScheduledAt,
      scheduledAt: Date.now() - 10_000,
      intentId: "pay_1",
      tenantId: "tenant_1",
      checkoutRequestId: "chk_1",
      attempt: 2,
    });

    const querySpy = vi
      .spyOn(PaymentOrchestrator.prototype, "queryStkStatus")
      .mockResolvedValue(undefined);

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect(msg.retry).toHaveBeenCalledTimes(1);
    expect(msg.ack).not.toHaveBeenCalled();
    expect(querySpy).not.toHaveBeenCalled();
  });
});
