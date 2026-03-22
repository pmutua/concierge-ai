import { vi } from "vitest";
import type { Env } from "../../shared/types";

export function createExecutionContext(): ExecutionContext {
  return {
    waitUntil: (_promise: Promise<unknown>) => undefined,
    passThroughOnException: () => undefined,
    props: {},
  } as ExecutionContext;
}

export function createAuthContractEnv(overrides?: {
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
