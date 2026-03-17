// =============================================================================
// Kynes MAP — KynesInternalAgentDO
// =============================================================================
// Durable Object for Kynes-internal agents (LangoPay direct, Ops, CEO Agent).
// Placeholder for V1 — routes to simple AI responder.
// =============================================================================

import type { Env, InboundMessage } from "../shared/types.js";
import { log, jsonResponse, errorResponse } from "../shared/utils.js";

export class KynesInternalAgentDO implements DurableObject {
  constructor(
    private state: DurableObjectState,
    private env: Env,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/message") {
      return this.handleMessage(request);
    }

    return errorResponse("Not found", 404);
  }

  private async handleMessage(request: Request): Promise<Response> {
    const { message } = (await request.json()) as { message: InboundMessage };

    log("info", "Kynes internal agent received message", {
      correlationId: message.correlationId,
      senderId: message.senderId,
    });

    // V1: Simple acknowledgment. Full internal agent logic comes in Phase 2.
    // Will use this.state and this.env in Phase 2 for conversation storage and AI.
    void this.state;
    void this.env;
    return jsonResponse({
      ok: true,
      reply: {
        to: message.senderId,
        body: "Thanks for your message. A Kynes team member will follow up shortly.",
      },
    });
  }
}
