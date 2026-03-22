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
    prepare: vi.fn((sql: string) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => {
          if (sql.includes("FROM scheduled_payments")) {
            return {
              id: "sched_1",
              tenant_id: "tenant_1",
              subscriber_id: "sub_1",
              domain_id: "domain_1",
              subscriber_phone: "+254700000001",
              amount: 1200,
              currency: "KES",
              description: "Scheduled rent",
              schedule_type: "one_time",
              recurrence_interval: null,
              remaining_runs: null,
              status: "active",
            };
          }

          return null;
        }),
        run: vi.fn(async () => ({ success: true })),
      })),
    })),
  };

  const queue = {
    send: vi.fn(async () => undefined),
  };

  return {
    PLATFORM_DB: db,
    WEBHOOK_QUEUE: queue,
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

describe("handleQueueBatch scheduled_payment_execute", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retries when scheduled payment is not due yet", async () => {
    const env = createEnv();
    const msg = createAckableMessage({
      type: "scheduled_payment_execute",
      scheduleId: "sched_1",
      tenantId: "tenant_1",
      dueAt: Date.now() + 30_000,
    });

    const executeSpy = vi
      .spyOn(PaymentOrchestrator.prototype, "initiateStkPush")
      .mockResolvedValue({ ok: true, status: "pending" });

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect(msg.retry).toHaveBeenCalledTimes(1);
    expect(msg.ack).not.toHaveBeenCalled();
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it("executes one-time scheduled payment and marks it completed", async () => {
    const env = createEnv();
    const msg = createAckableMessage({
      type: "scheduled_payment_execute",
      scheduleId: "sched_1",
      tenantId: "tenant_1",
      dueAt: Date.now() - 5_000,
    });

    const executeSpy = vi
      .spyOn(PaymentOrchestrator.prototype, "initiateStkPush")
      .mockResolvedValue({ ok: true, status: "pending", intentId: "pay_1" });

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(msg.ack).toHaveBeenCalledTimes(1);
    expect(msg.retry).not.toHaveBeenCalled();
  });

  it("reschedules recurring payment after successful execution", async () => {
    const env = createEnv();
    const dbPrepare = env.PLATFORM_DB.prepare as unknown as ReturnType<typeof vi.fn>;
    dbPrepare.mockImplementation((sql: string) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => {
          if (sql.includes("FROM scheduled_payments")) {
            return {
              id: "sched_1",
              tenant_id: "tenant_1",
              subscriber_id: "sub_1",
              domain_id: "domain_1",
              subscriber_phone: "+254700000001",
              amount: 1200,
              currency: "KES",
              description: "Recurring rent",
              schedule_type: "recurring",
              recurrence_interval: "monthly",
              remaining_runs: 3,
              status: "active",
            };
          }
          return null;
        }),
        run: vi.fn(async () => ({ success: true })),
      })),
    }));

    const msg = createAckableMessage({
      type: "scheduled_payment_execute",
      scheduleId: "sched_1",
      tenantId: "tenant_1",
      dueAt: Date.now() - 5_000,
      attempt: 1,
    });

    vi.spyOn(PaymentOrchestrator.prototype, "initiateStkPush").mockResolvedValue({
      ok: true,
      status: "pending",
      intentId: "pay_2",
    });

    await handleQueueBatch(
      {
        queue: "webhook-queue",
        messages: [msg],
      } as unknown as MessageBatch,
      env,
    );

    expect((env.WEBHOOK_QUEUE as unknown as { send: ReturnType<typeof vi.fn> }).send).toHaveBeenCalledTimes(1);
    expect(msg.ack).toHaveBeenCalledTimes(1);
    expect(msg.retry).not.toHaveBeenCalled();
  });
});
