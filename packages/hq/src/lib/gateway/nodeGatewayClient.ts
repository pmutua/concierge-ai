// Stub: Node.js gateway client (original WebSocket client removed)
// This satisfies type imports from API routes.

import type { EventFrame, GatewayGapInfo } from "./GatewayClient";

export type NodeGatewayClientOptions = {
  url: string;
  token?: string;
  clientName?: string;
};

/** Stub — the Node.js WebSocket gateway client is disabled. */
export class NodeGatewayClient {
  connected = false;
  constructor(_options: NodeGatewayClientOptions) {}
  async connect(): Promise<void> {
    throw new Error("NodeGatewayClient is disabled — use KynesRuntimeProvider (SSE).");
  }
  disconnect(): void {}
  async call<T>(_method: string, _params: unknown): Promise<T> {
    throw new Error("NodeGatewayClient is disabled.");
  }
  onStatus(_handler: (status: string) => void): () => void { return () => {}; }
  onEvent(_handler: (event: EventFrame) => void): () => void { return () => {}; }
  onGap(_handler: (info: GatewayGapInfo) => void): () => void { return () => {}; }
}

export function createNodeGatewayClient(_options: NodeGatewayClientOptions): NodeGatewayClient {
  return new NodeGatewayClient(_options);
}
