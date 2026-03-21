import { describe, it, expect, vi } from "vitest";
import { executeCopilotRun, parseApprovalReply } from "../routes/copilot";
import type { Env } from "../shared/types";

function createEnv(overrides?: {
  pendingApproval?: string | null;
  subscriberLookupRow?: Record<string, unknown> | null;
}) {
  const kvStore = {
    get: vi.fn(async () => overrides?.pendingApproval ?? null),
    put: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
  };

  const db = {
    prepare: vi.fn((sql: string) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => {
          if (sql.includes("FROM subscribers")) {
            return overrides?.subscriberLookupRow ?? null;
          }
          return null;
        }),
        all: vi.fn(async () => ({ results: [] })),
      })),
    })),
  };

  const env = {
    SESSION_KV: kvStore,
    PLATFORM_DB: db,
  } as unknown as Env;

  return { env, kvStore, db };
}

describe("parseApprovalReply", () => {
  it("parses approve intents", () => {
    expect(parseApprovalReply("yes, approve this")).toBe("approve");
    expect(parseApprovalReply("please proceed")).toBe("approve");
  });

  it("parses reject intents", () => {
    expect(parseApprovalReply("no, reject this")).toBe("reject");
    expect(parseApprovalReply("decline payment")).toBe("reject");
  });

  it("returns null for unrelated text", () => {
    expect(parseApprovalReply("show me analytics")).toBeNull();
  });
});

describe("executeCopilotRun", () => {
  it("emits navigate tool event for navigation prompts", async () => {
    const { env } = createEnv();

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_1",
      "Navigate to payments",
      [],
    );

    expect(result.toolEvents).toHaveLength(1);
    expect(result.toolEvents[0].name).toBe("navigateTo");
    expect(result.toolEvents[0].args).toEqual({ page: "payments" });
    expect(result.interrupt).toBeUndefined();
  });

  it("creates payment approval interrupt for high-value payment with known phone", async () => {
    const { env, kvStore } = createEnv({
      subscriberLookupRow: {
        id: "sub_123",
        phone: "+254700000001",
      },
    });

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_approval",
      "Send KES 12000 to +254700000001",
      [],
    );

    expect(result.interrupt?.type).toBe("payment_approval");
    expect(result.interrupt?.amount).toBe(12000);
    expect(kvStore.put).toHaveBeenCalledTimes(1);
  });

  it("handles reject response for pending approval without executing payment", async () => {
    const pending = JSON.stringify({
      tenantId: "ten_1",
      domainId: "real-estate",
      subscriberId: "sub_123",
      phone: "+254700000001",
      amount: 20000,
      currency: "KES",
      description: "Copilot-initiated payment",
      createdAt: Date.now(),
    });

    const { env, kvStore } = createEnv({ pendingApproval: pending });

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_reject",
      "reject this payment",
      [],
    );

    expect(kvStore.delete).toHaveBeenCalledTimes(1);
    expect(result.reply.toLowerCase()).toContain("rejected");
    expect(result.toolEvents[0].name).toBe("initiate_payment");
    expect(result.toolEvents[0].result).toMatchObject({
      ok: false,
      status: "rejected",
    });
  });

  it("executes approved pending payment via injected executor", async () => {
    const pending = JSON.stringify({
      tenantId: "ten_1",
      domainId: "real-estate",
      subscriberId: "sub_123",
      phone: "+254700000001",
      amount: 20000,
      currency: "KES",
      description: "Copilot-initiated payment",
      createdAt: Date.now(),
    });

    const { env, kvStore } = createEnv({ pendingApproval: pending });
    const initiatePayment = vi.fn(async () => ({
      ok: true,
      status: "initiated",
      intentId: "pi_123",
      transactionId: "pt_123",
    }));
    const emitEvent = vi.fn(async () => undefined);

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_approve",
      "approve this payment",
      [],
      { initiatePayment, emitEvent },
    );

    expect(kvStore.delete).toHaveBeenCalledTimes(1);
    expect(initiatePayment).toHaveBeenCalledTimes(1);
    expect(emitEvent).toHaveBeenCalledWith(
      "copilot:payment_approved",
      expect.objectContaining({ amount: 20000 }),
    );
    expect(result.reply.toLowerCase()).toContain("initiated");
    expect(result.toolEvents[0].name).toBe("initiate_payment");
    expect(result.toolEvents[0].result).toMatchObject({
      ok: true,
      status: "initiated",
      intentId: "pi_123",
    });
  });

  it("emits navigate event for navigation intents", async () => {
    const { env } = createEnv();
    const emitEvent = vi.fn(async () => undefined);

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_nav",
      "go to dashboard",
      [],
      { emitEvent },
    );

    expect(result.toolEvents[0].name).toBe("navigateTo");
    expect(emitEvent).toHaveBeenCalledWith(
      "copilot:navigate",
      expect.objectContaining({ page: "dashboard" }),
    );
  });
});
