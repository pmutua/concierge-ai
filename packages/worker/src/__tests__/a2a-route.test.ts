import { describe, it, expect, vi } from "vitest";

vi.mock("../ingress/middleware/a2a-auth", () => ({
  a2aBearerAuth: async (c: { set: (key: string, value: unknown) => void }, next: () => Promise<void>) => {
    c.set("a2aClaims", {
      sub: "client_1",
      aud: "langopay",
      tenant_id: "tenant_1",
      scope: "*",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 600,
    });
    return next();
  },
  checkOperationScope: vi.fn(() => ({
    allowed: true,
    requiredScope: "payment:read",
    grantedScopes: "*",
  })),
  emitMcpScopeDenied: vi.fn(async () => undefined),
}));

import { a2a } from "../routes/a2a";
import { langoPayA2AClient } from "../langopay/a2a-client";
import { DarajaClient } from "../langopay/daraja-client";
import * as authMiddleware from "../ingress/middleware/a2a-auth";
import type { Env } from "../shared/types";

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

function createEnv() {
  return {
    PLATFORM_DB: {
      prepare: vi.fn(),
    },
  } as unknown as Env;
}

describe("a2a route contracts", () => {
  it("returns dynamic agent card URL from discovery endpoint", async () => {
    const response = await a2a.fetch(
      new Request("https://api.example.com/.well-known/agent.json", { method: "GET" }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { url?: string; name?: string };
    expect(body.name).toBe("LangoPay");
    expect(body.url).toBe("https://api.example.com/a2a");
  });

  it("handles status skill by querying transaction status", async () => {
    const querySpy = vi
      .spyOn(langoPayA2AClient, "queryStatus")
      .mockResolvedValue({
        status: "pending",
        details: {
          transactionId: "pay_txn_1",
          providerTransactionId: "chk_1",
        },
      });

    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_1",
          params: {
            id: "task_1",
            metadata: { skill: "status" },
            message: {
              parts: [
                {
                  text: JSON.stringify({ transactionId: "chk_1" }),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(querySpy).toHaveBeenCalledWith("chk_1", expect.any(Object), "tenant_1");

    const body = (await response.json()) as {
      result?: {
        status?: {
          state?: string;
          message?: { parts?: Array<{ text?: string }> };
        };
      };
    };

    expect(body.result?.status?.state).toBe("working");
    const payload = JSON.parse(body.result?.status?.message?.parts?.[0]?.text ?? "{}");
    expect(payload).toMatchObject({ ok: true, status: "pending" });
  });

  it("supports check_transaction skill alias and returns not_found payload", async () => {
    const querySpy = vi
      .spyOn(langoPayA2AClient, "queryStatus")
      .mockResolvedValue({
        status: "not_found",
        details: {
          transactionId: "missing_txn",
          error: "Transaction not found",
        },
      });

    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_4",
          params: {
            id: "task_4",
            metadata: { skill: "check_transaction" },
            message: {
              parts: [
                {
                  text: JSON.stringify({ transactionId: "missing_txn" }),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    expect(querySpy).toHaveBeenCalledWith("missing_txn", expect.any(Object), "tenant_1");

    const body = (await response.json()) as {
      result?: {
        status?: {
          state?: string;
          message?: { parts?: Array<{ text?: string }> };
        };
      };
    };

    expect(body.result?.status?.state).toBe("failed");
    const payload = JSON.parse(body.result?.status?.message?.parts?.[0]?.text ?? "{}");
    expect(payload).toMatchObject({ ok: false, status: "not_found" });
  });

  it("returns JSON-RPC validation error when status query identifier is missing", async () => {
    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_2",
          params: {
            id: "task_2",
            metadata: { skill: "status" },
            message: {
              parts: [
                {
                  text: JSON.stringify({}),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      jsonrpc: "2.0",
      id: "req_2",
      error: { code: -32602, message: "Missing transactionId or intentId" },
    });
  });

  it("returns 403 JSON-RPC error when scope check fails", async () => {
    vi.mocked(authMiddleware.checkOperationScope).mockReturnValueOnce({
      allowed: false,
      requiredScope: "payment:read",
      grantedScopes: "payment:write",
    });

    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_3",
          params: {
            id: "task_3",
            metadata: { skill: "status" },
            message: {
              parts: [
                {
                  text: JSON.stringify({ transactionId: "chk_1" }),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      jsonrpc: "2.0",
      id: "req_3",
      error: { code: -32600, message: "Scope 'payment:read' required" },
    });
  });

  it("handles b2c skill and returns pending contract", async () => {
    vi.spyOn(DarajaClient.prototype, "b2cDisburse").mockResolvedValue({
      ok: true,
      status: "pending",
      transactionId: "b2c_ref_7",
      conversationId: "conv_7",
    });

    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_b2c",
          params: {
            id: "task_b2c",
            metadata: { skill: "b2c" },
            message: {
              parts: [
                {
                  text: JSON.stringify({ phone: "+254700000010", amount: 3200, description: "Payout" }),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      result?: { status?: { state?: string; message?: { parts?: Array<{ text?: string }> } } };
    };
    expect(body.result?.status?.state).toBe("working");
    const payload = JSON.parse(body.result?.status?.message?.parts?.[0]?.text ?? "{}");
    expect(payload).toMatchObject({ ok: true, status: "pending", transactionId: "b2c_ref_7" });
  });

  it("handles reversal skill with validation", async () => {
    const badResponse = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_rev_bad",
          params: {
            id: "task_rev_bad",
            metadata: { skill: "reversal" },
            message: {
              parts: [{ text: JSON.stringify({}) }],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(badResponse.status).toBe(400);
    expect(await badResponse.json()).toEqual({
      jsonrpc: "2.0",
      id: "req_rev_bad",
      error: { code: -32602, message: "Missing transactionId for reversal" },
    });
  });

  it("handles bill-manager skill and returns queued contract", async () => {
    vi.spyOn(DarajaClient.prototype, "createInvoice").mockResolvedValue({
      ok: true,
      status: "queued",
      invoiceId: "INV_008",
    });

    const response = await a2a.fetch(
      new Request("https://api.example.com/a2a", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "req_inv",
          params: {
            id: "task_inv",
            metadata: { skill: "bill-manager" },
            message: {
              parts: [
                {
                  text: JSON.stringify({
                    customerName: "John Kariuki",
                    customerPhone: "+254700000020",
                    amount: 6400,
                    description: "Rent invoice",
                  }),
                },
              ],
            },
          },
        }),
      }),
      createEnv(),
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      result?: { status?: { state?: string; message?: { parts?: Array<{ text?: string }> } } };
    };
    expect(body.result?.status?.state).toBe("working");
    const payload = JSON.parse(body.result?.status?.message?.parts?.[0]?.text ?? "{}");
    expect(payload).toMatchObject({ ok: true, status: "queued", invoiceId: "INV_008" });
  });
});
