import { describe, it, expect, vi } from "vitest";
import { copilot } from "../routes/copilot";
import type { Env } from "../shared/types";

function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

function createEnv(overrides?: {
  cfAccessTeamDomain?: string;
  cfAccessAud?: string;
}): Env {
  return {
    SESSION_KV: {
      get: vi.fn(async () => null),
      put: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
    PLATFORM_DB: {
      prepare: vi.fn(() => ({
        bind: vi.fn(() => ({
          first: vi.fn(async () => null),
          all: vi.fn(async () => ({ results: [] })),
          run: vi.fn(async () => ({ success: true })),
        })),
      })),
    },
    WEBHOOK_QUEUE: {
      send: vi.fn(async () => undefined),
    },
    CF_ACCESS_TEAM_DOMAIN: overrides?.cfAccessTeamDomain ?? "",
    CF_ACCESS_AUD: overrides?.cfAccessAud ?? "",
  } as unknown as Env;
}

describe("copilot auth contract", () => {
  it("returns 401 when auth token is missing", async () => {
    const env = createEnv({
      cfAccessTeamDomain: "team.example.com",
      cfAccessAud: "aud_1",
    });

    const response = await copilot.fetch(
      new Request("http://localhost/info", { method: "GET" }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Missing authentication token",
    });
  });

  it("returns 500 when CF Access is not configured", async () => {
    const env = createEnv({
      cfAccessTeamDomain: "",
      cfAccessAud: "",
    });

    const response = await copilot.fetch(
      new Request("http://localhost/info", {
        method: "GET",
        headers: {
          Authorization: "Bearer token.with.parts",
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Authentication not configured",
    });
  });

  it("returns 401 when token is malformed", async () => {
    const env = createEnv({
      cfAccessTeamDomain: "team.example.com",
      cfAccessAud: "aud_1",
    });

    const response = await copilot.fetch(
      new Request("http://localhost/info", {
        method: "GET",
        headers: {
          Authorization: "Bearer malformed.token",
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Invalid or expired token",
    });
  });
});
