import { describe, it, expect, vi } from "vitest";

vi.mock("../ingress/middleware/auth", () => ({
  cfAccessAuth: async (_c: unknown, next: () => Promise<void>) => next(),
}));

import {
  buildAgUiExecutionEvents,
  buildSseEventSequence,
  copilot,
  executeCopilotRun,
  formatSseEventPayload,
  parseApprovalReply,
} from "../routes/copilot";
import type { Env } from "../shared/types";

function createEnv(overrides?: {
  pendingApproval?: string | null;
  subscriberLookupRow?: Record<string, unknown> | null;
  subscriberLookupRows?: Record<string, unknown>[];
  kvGetImpl?: (key: string) => Promise<string | null>;
  tenantConfig?: Record<string, unknown> | null;
}) {
  const kvStore = {
    get: vi.fn(async (key: string) => {
      if (overrides?.kvGetImpl) {
        return overrides.kvGetImpl(key);
      }
      if (key.includes("copilot:approval:") && !key.includes(":processed") && !key.includes(":cooldown")) {
        return overrides?.pendingApproval ?? null;
      }
      return null;
    }),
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

  db.prepare = vi.fn((sql: string) => ({
    bind: vi.fn(() => ({
      first: vi.fn(async () => {
        if (sql.includes("SELECT config FROM tenants")) {
          return overrides?.tenantConfig
            ? { config: JSON.stringify(overrides.tenantConfig) }
            : { config: null };
        }
        if (sql.includes("FROM subscribers")) {
          return overrides?.subscriberLookupRow ?? null;
        }
        return null;
      }),
      all: vi.fn(async () => {
        if (sql.includes("FROM subscribers") && overrides?.subscriberLookupRows) {
          return { results: overrides.subscriberLookupRows };
        }
        return { results: [] };
      }),
    })),
  }));

  const env = {
    SESSION_KV: kvStore,
    PLATFORM_DB: db,
  } as unknown as Env;

  return { env, kvStore, db };
}

function createRouteEnv(overrides?: {
  subscriberLookupRow?: Record<string, unknown> | null;
  subscriberLookupRows?: Record<string, unknown>[];
  pendingApproval?: string | null;
}) {
  const { env, kvStore, db } = createEnv({
    subscriberLookupRow: overrides?.subscriberLookupRow,
    subscriberLookupRows: overrides?.subscriberLookupRows,
    pendingApproval: overrides?.pendingApproval,
  });

  const queue = {
    send: vi.fn(async () => undefined),
  };

  const routeEnv = {
    ...env,
    WEBHOOK_QUEUE: queue,
    CF_ACCESS_TEAM_DOMAIN: "team.example.com",
    CF_ACCESS_AUD: "aud_1",
  } as unknown as Env;

  return { env: routeEnv, kvStore, db, queue };
}

function parseSseEvents(payload: string): Array<Record<string, unknown>> {
  return payload
    .trim()
    .split("\n\n")
    .filter((chunk) => chunk.startsWith("data: "))
    .map((chunk) => JSON.parse(chunk.slice("data: ".length)) as Record<string, unknown>);
}

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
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

describe("formatSseEventPayload", () => {
  it("serializes event payload in SSE data format", () => {
    const payload = formatSseEventPayload("RUN_STARTED", { runId: "run_1" });
    expect(payload.startsWith("data: ")).toBe(true);
    expect(payload.endsWith("\n\n")).toBe(true);

    const json = payload.slice("data: ".length, -2);
    expect(JSON.parse(json)).toEqual({ type: "RUN_STARTED", runId: "run_1" });
  });
});

describe("copilot route SSE contract", () => {
  it("returns agent discovery payload from GET /", async () => {
    const { env } = createRouteEnv();

    const response = await copilot.fetch(
      new Request("http://localhost/", { method: "GET" }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");

    const body = await response.json() as {
      agents?: Array<{ id?: string; name?: string; description?: string }>;
    };

    expect(Array.isArray(body.agents)).toBe(true);
    expect(body.agents?.length).toBeGreaterThan(0);
    expect(body.agents?.[0]).toMatchObject({
      id: "orchestrator",
      name: "Kynes AI Orchestrator",
    });
    expect(typeof body.agents?.[0]?.description).toBe("string");
    expect((body.agents?.[0]?.description ?? "").length).toBeGreaterThan(0);
  });

  it("returns the same discovery payload from GET /info", async () => {
    const { env } = createRouteEnv();

    const rootResponse = await copilot.fetch(
      new Request("http://localhost/", { method: "GET" }),
      env,
      createExecutionContext(),
    );
    const infoResponse = await copilot.fetch(
      new Request("http://localhost/info", { method: "GET" }),
      env,
      createExecutionContext(),
    );

    expect(rootResponse.status).toBe(200);
    expect(infoResponse.status).toBe(200);

    const rootPayload = await rootResponse.json();
    const infoPayload = await infoResponse.json();

    expect(infoPayload).toEqual(rootPayload);
  });

  it("returns 400 JSON error for requests without a user message", async () => {
    const { env } = createRouteEnv();

    const request = new Request("http://localhost/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "assistant", content: "hello" }],
        threadId: "thread_route_bad_request",
        runId: "run_route_bad_request",
      }),
    });

    const response = await copilot.fetch(request, env, createExecutionContext());
    expect(response.status).toBe(400);
    expect(response.headers.get("Content-Type")).toContain("application/json");

    const body = await response.json();
    expect(body).toEqual({ error: "No user message found in request" });
  });

  it("returns 400 JSON error when latest user message has no text content", async () => {
    const { env } = createRouteEnv();

    const request = new Request("http://localhost/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: [{ text: "   " }] }],
        threadId: "thread_route_empty_text",
        runId: "run_route_empty_text",
      }),
    });

    const response = await copilot.fetch(request, env, createExecutionContext());
    expect(response.status).toBe(400);
    expect(response.headers.get("Content-Type")).toContain("application/json");

    const body = await response.json();
    expect(body).toEqual({ error: "Latest user message has no text content" });
  });

  it("streams ordered AG-UI events for a navigation prompt", async () => {
    const { env } = createRouteEnv();

    const request = new Request("http://localhost/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "go to dashboard" }],
        threadId: "thread_route_nav",
        runId: "run_route_nav",
        state: {
          tenant: { id: "ten_1", domainId: "real-estate" },
        },
      }),
    });

    const response = await copilot.fetch(request, env, createExecutionContext());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");

    const streamText = await response.text();
    const events = parseSseEvents(streamText);
    const eventTypes = events.map((event) => String(event.type));

    expect(eventTypes[0]).toBe("RUN_STARTED");
    expect(eventTypes[1]).toBe("STEP_STARTED");
    expect(eventTypes).toContain("TOOL_CALL_START");
    expect(eventTypes).toContain("TOOL_CALL_END");
    expect(eventTypes).toContain("TEXT_MESSAGE_START");
    expect(eventTypes).toContain("TEXT_MESSAGE_CONTENT");
    expect(eventTypes).toContain("TEXT_MESSAGE_END");
    expect(eventTypes.at(-2)).toBe("STEP_FINISHED");
    expect(eventTypes.at(-1)).toBe("RUN_FINISHED");

    const runStarted = events.find((event) => event.type === "RUN_STARTED");
    expect(runStarted).toMatchObject({ runId: "run_route_nav" });

    const toolStart = events.find((event) => event.type === "TOOL_CALL_START");
    expect(toolStart).toMatchObject({ toolCallName: "navigateTo" });

    const textContent = events.find((event) => event.type === "TEXT_MESSAGE_CONTENT");
    expect(textContent).toBeDefined();
  });

  it("streams interrupt before text message for high-risk payment intent", async () => {
    const { env } = createRouteEnv({
      subscriberLookupRow: {
        id: "sub_1",
        phone: "+254700000001",
      },
    });

    const request = new Request("http://localhost/run", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "send KES 12000 to +254700000001" }],
        threadId: "thread_route_interrupt",
        runId: "run_route_interrupt",
        state: {
          tenant: { id: "ten_1", domainId: "real-estate" },
        },
      }),
    });

    const response = await copilot.fetch(request, env, createExecutionContext());

    expect(response.status).toBe(200);
    const streamText = await response.text();
    const events = parseSseEvents(streamText);

    const interruptIndex = events.findIndex((event) => event.type === "INTERRUPT");
    const textStartIndex = events.findIndex((event) => event.type === "TEXT_MESSAGE_START");

    expect(interruptIndex).toBeGreaterThan(1);
    expect(textStartIndex).toBeGreaterThan(interruptIndex);

    const interrupt = events[interruptIndex];
    expect(interrupt).toMatchObject({
      type: "INTERRUPT",
      value: {
        type: "payment_approval",
        amount: 12000,
      },
    });

    const snapshot = events.find((event) => event.type === "STATE_SNAPSHOT");
    const snapshotPayload = snapshot?.snapshot as { toolsInvoked?: unknown; pendingInterrupt?: unknown } | undefined;
    expect(Array.isArray(snapshotPayload?.toolsInvoked)).toBe(true);
    expect(snapshotPayload?.pendingInterrupt).toBe(true);
  });

  it("streams RUN_ERROR event when execution throws", async () => {
    const { env } = createRouteEnv();
    env.PLATFORM_DB.prepare = vi.fn(() => {
      throw new Error("db unavailable");
    }) as unknown as typeof env.PLATFORM_DB.prepare;

    const request = new Request("http://localhost/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "go to dashboard" }],
        threadId: "thread_route_error",
        runId: "run_route_error",
        state: {
          tenant: { id: "ten_1", domainId: "real-estate" },
        },
      }),
    });

    const response = await copilot.fetch(request, env, createExecutionContext());

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");

    const streamText = await response.text();
    const events = parseSseEvents(streamText);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "RUN_ERROR",
      runId: "run_route_error",
      threadId: "thread_route_error",
    });
    expect(String(events[0].error)).toContain("db unavailable");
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
    const approveCalls = initiatePayment.mock.calls as unknown[][];
    expect(approveCalls[0]?.[0]).toMatchObject({
      workflowId: "copilot_approval_thread_approve",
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

  it("creates bulk payroll interrupt and executes it after approval", async () => {
    const { env, kvStore } = createEnv({
      subscriberLookupRows: [
        { id: "sub_1", phone: "+254700000001" },
        { id: "sub_2", phone: "+254700000002" },
      ],
    });

    const emitEvent = vi.fn(async () => undefined);
    const initiatePayment = vi.fn(async () => ({
      ok: true,
      status: "initiated",
      intentId: "pi_bulk",
      transactionId: "pt_bulk",
    }));

    const initial = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_bulk",
      "bulk payroll KES 15000 to +254700000001 and +254700000002",
      [],
      { emitEvent, initiatePayment },
    );

    expect(initial.interrupt?.type).toBe("bulk_operation");
    expect(kvStore.put).toHaveBeenCalledTimes(1);

    const putCalls = kvStore.put.mock.calls as unknown[][];
    const storedCandidate = putCalls[0]?.[1];
    const stored = typeof storedCandidate === "string" ? storedCandidate : "{}";
    const { env: envApprove } = createEnv({ pendingApproval: stored });

    const approved = await executeCopilotRun(
      envApprove,
      "ten_1",
      "real-estate",
      "admin",
      "thread_bulk",
      "approve",
      [],
      { emitEvent, initiatePayment },
    );

    expect(initiatePayment).toHaveBeenCalledTimes(2);
    expect(approved.reply.toLowerCase()).toContain("bulk payroll processed");
    expect(approved.toolEvents[0].name).toBe("bulk_payroll");
  });

  it("builds AG-UI tool and interrupt events with expected shape", () => {
    const events = buildAgUiExecutionEvents({
      reply: "ok",
      toolEvents: [
        {
          id: "tool_1",
          name: "navigateTo",
          args: { page: "payments" },
          result: { ok: true },
        },
      ],
      interrupt: {
        type: "payment_approval",
        title: "Approval",
        description: "Approve",
        amount: 20000,
        risk: "high",
      },
    });

    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      type: "TOOL_CALL_START",
      toolCallId: "tool_1",
      toolCallName: "navigateTo",
    });
    expect(events[1]).toMatchObject({
      type: "TOOL_CALL_END",
      toolCallName: "navigateTo",
    });
    expect(events[2]).toMatchObject({
      type: "INTERRUPT",
      value: { type: "payment_approval" },
    });
  });

  it("builds SSE event sequence in stable order", () => {
    const sequence = buildSseEventSequence({
      runId: "run_1",
      threadId: "thread_1",
      stepId: "step_1",
      messageId: "msg_1",
      execution: {
        reply: "done",
        toolEvents: [
          {
            id: "tool_1",
            name: "navigateTo",
            args: { page: "dashboard" },
            result: { ok: true },
          },
        ],
      },
      snapshot: { tenantId: "ten_1" },
    });

    expect(sequence[0]).toMatchObject({ type: "RUN_STARTED", runId: "run_1" });
    expect(sequence[1]).toMatchObject({ type: "STEP_STARTED", stepId: "step_1" });
    expect(sequence[2]).toMatchObject({ type: "TOOL_CALL_START", toolCallId: "tool_1" });
    expect(sequence[3]).toMatchObject({ type: "TOOL_CALL_END", toolCallId: "tool_1" });
    expect(sequence[4]).toMatchObject({ type: "TEXT_MESSAGE_START", messageId: "msg_1" });
    expect(sequence.at(-3)).toMatchObject({ type: "STATE_SNAPSHOT" });
    expect(sequence.at(-2)).toMatchObject({ type: "STEP_FINISHED", stepId: "step_1" });
    expect(sequence.at(-1)).toMatchObject({ type: "RUN_FINISHED", runId: "run_1", threadId: "thread_1" });
  });

  it("includes interrupt event in SSE sequence when present", () => {
    const sequence = buildSseEventSequence({
      runId: "run_2",
      threadId: "thread_2",
      stepId: "step_2",
      messageId: "msg_2",
      execution: {
        reply: "approval needed",
        toolEvents: [],
        interrupt: {
          type: "payment_approval",
          title: "Approve",
          description: "Approve payment",
          amount: 30000,
          risk: "high",
        },
      },
      snapshot: { tenantId: "ten_2" },
    });

    const interruptIndex = sequence.findIndex((event) => event.type === "INTERRUPT");
    const textStartIndex = sequence.findIndex((event) => event.type === "TEXT_MESSAGE_START");
    expect(interruptIndex).toBeGreaterThan(0);
    expect(textStartIndex).toBeGreaterThan(interruptIndex);
  });

  it("returns idempotent message when approval follow-up is replayed", async () => {
    const { env } = createEnv({
      kvGetImpl: async (key: string) => {
        if (key.includes("copilot:approval:processed")) {
          return JSON.stringify({ processedAt: Date.now(), decision: "approve" });
        }
        return null;
      },
    });

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_replay",
      "approve",
      [],
    );

    expect(result.reply.toLowerCase()).toContain("already processed");
    expect(result.toolEvents).toHaveLength(0);
  });

  it("returns cooldown message when approval command is spammed", async () => {
    const { env } = createEnv({
      kvGetImpl: async (key: string) => {
        if (key.includes("copilot:approval:cooldown")) {
          return "1";
        }
        return null;
      },
    });

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_cooldown",
      "approve",
      [],
    );

    expect(result.reply.toLowerCase()).toContain("already being processed");
    expect(result.toolEvents).toHaveLength(0);
  });

  it("returns no-pending message when approval is sent without pending state", async () => {
    const { env } = createEnv({
      kvGetImpl: async () => null,
    });

    const result = await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_none",
      "approve",
      [],
    );

    expect(result.reply.toLowerCase()).toContain("no pending approval");
    expect(result.toolEvents).toHaveLength(0);
  });

  it("uses configurable approval cooldown ttl from env", async () => {
    const { env, kvStore } = createEnv({
      kvGetImpl: async () => null,
    });
    (env as unknown as { COPILOT_APPROVAL_COOLDOWN_SECONDS?: string }).COPILOT_APPROVAL_COOLDOWN_SECONDS = "9";

    await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_ttl",
      "approve",
      [],
    );

    const putCalls = kvStore.put.mock.calls as unknown[][];
    const cooldownCall = putCalls.find((call) => String(call[0]).includes("copilot:approval:cooldown"));
    expect(cooldownCall).toBeDefined();
    expect(cooldownCall?.[2]).toMatchObject({ expirationTtl: 9 });
  });

  it("uses tenant config cooldown over env fallback", async () => {
    const { env, kvStore } = createEnv({
      kvGetImpl: async () => null,
      tenantConfig: { copilotApprovalCooldownSeconds: 11 },
    });
    (env as unknown as { COPILOT_APPROVAL_COOLDOWN_SECONDS?: string }).COPILOT_APPROVAL_COOLDOWN_SECONDS = "5";

    await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_tenant_ttl",
      "approve",
      [],
    );

    const putCalls = kvStore.put.mock.calls as unknown[][];
    const cooldownCall = putCalls.find((call) => String(call[0]).includes("copilot:approval:cooldown"));
    expect(cooldownCall).toBeDefined();
    expect(cooldownCall?.[2]).toMatchObject({ expirationTtl: 11 });
  });

  it("uses full phone value for single payment lookups", async () => {
    const { env } = createEnv({
      subscriberLookupRow: { id: "sub_1", phone: "+254700000001" },
    });
    const initiatePayment = vi.fn(async () => ({
      ok: true,
      status: "initiated",
      intentId: "pi_single",
      transactionId: "pt_single",
    }));

    await executeCopilotRun(
      env,
      "ten_1",
      "real-estate",
      "admin",
      "thread_single",
      "send KES 5000 to +254700000001",
      [],
      { initiatePayment, emitEvent: vi.fn(async () => undefined) },
    );

    expect(initiatePayment).toHaveBeenCalledTimes(1);
    const singleCalls = initiatePayment.mock.calls as unknown[][];
    expect(singleCalls[0]?.[0]).toMatchObject({
      phone: "+254700000001",
    });
  });
});
