// =============================================================================
// Concierge AI — Web Chat Channel Adapter
// =============================================================================
// Handles the embeddable web chat widget for landing pages.
// Unlike Telegram/WhatsApp, web chat is HTTP request-response (not webhook).
//
// Flow:
//   1. Frontend POSTs to /api/chat/{tenantSlug}
//   2. Adapter creates InboundMessage
//   3. Orchestrator DO processes + returns reply synchronously
//   4. Reply returned as JSON response
//
// Session management via SESSION_KV: web:{sessionId} → tenant context
// =============================================================================

import type {
  ChannelAdapter,
  ChannelTarget,
  Env,
  InboundMessage,
  OutboundMessage,
  SendResult,
} from "../../shared/types";
import { log } from "../../shared/utils";

// Web chat doesn't use the standard webhook adapter pattern for inbound
// (it's synchronous HTTP), but we implement the interface for outbound replies
// and for consistency in the adapter registry.

export const webAdapter: ChannelAdapter = {
  id: "web",

  async handleVerification(_request: Request, _env: Env): Promise<Response | null> {
    return null; // No verification needed for web
  },

  async verifyWebhook(_request: Request, _env: Env): Promise<boolean> {
    return true; // Web chat is authenticated via session, not webhook signature
  },

  async parseInbound(_request: Request, _env: Env): Promise<InboundMessage | null> {
    // Web chat uses the /api/chat route directly, not the webhook pipeline
    return null;
  },

  async sendOutbound(
    target: ChannelTarget,
    _message: OutboundMessage,
    _env: Env,
  ): Promise<SendResult> {
    // Web chat replies are returned synchronously in the HTTP response.
    // This method exists for the orchestrator's sendReply() fallback.
    // Store in KV for polling-based clients if needed.
    log("info", "Web chat outbound (noop — returned in HTTP response)", {
      recipientId: target.recipientId,
    });
    return { ok: true, messageId: `web_${Date.now()}` };
  },
};
