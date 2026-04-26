// =============================================================================
// Stub: Kynes GatewayBrowserClient
//
// The original WebSocket-based browser client has been removed.
// This stub satisfies type imports so the rest of the codebase compiles.
// The Kynes runtime uses SSE via KynesRuntimeProvider instead.
// =============================================================================

import type { EventFrame, GatewayGapInfo } from "../GatewayClient";

export type GatewayHelloOk = {
  serverVersion?: string;
  sessionId?: string;
  clientId?: string;
  adapterType?: string;
  snapshot?: unknown;
};

export type GatewayBrowserClientOptions = {
  url: string;
  token?: string;
  authScopeKey?: string;
  clientName?: string;
  disableDeviceAuth?: boolean;
  onHello?: (hello: GatewayHelloOk) => void;
  onEvent?: (event: EventFrame) => void;
  onClose?: (info: { code: number; reason: string }) => void;
  onGap?: (info: GatewayGapInfo) => void;
};

/** Stub — throws at runtime if anyone tries to use it. */
export class GatewayBrowserClient {
  connected = false;
  constructor(_options: GatewayBrowserClientOptions) {}
  start(): void {
    throw new Error(
      "GatewayBrowserClient is disabled — use KynesRuntimeProvider (SSE)."
    );
  }
  stop(): void {}
  async request<T>(_method: string, _params: unknown): Promise<T> {
    throw new Error(
      "GatewayBrowserClient is disabled — use KynesRuntimeProvider (SSE)."
    );
  }
}

/** No-op — session storage clearing is not needed without WebSocket gateway. */
export function clearGatewayBrowserSessionStorage(): void {}
