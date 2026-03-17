// =============================================================================
// Kynes MAP — WhatsApp Channel Adapter
// =============================================================================
// Implements the ChannelAdapter interface for WhatsApp Cloud API.
// Pattern from: OpenClaw channels/whatsapp + moltworker's channel handling.
//
// Handles:
//   - Webhook verification (GET challenge)
//   - Inbound message parsing (text, interactive replies)
//   - Outbound message sending (text, buttons, lists)
//   - Signature verification (X-Hub-Signature-256)
// =============================================================================

import type {
  ChannelAdapter,
  ChannelTarget,
  Env,
  InboundMessage,
  MessageButton,
  OutboundMessage,
  SendResult,
} from "../../shared/types.js";
import { generateCorrelationId, log, normalizeE164 } from "../../shared/utils.js";

const WHATSAPP_API_BASE = "https://graph.facebook.com/v21.0";

export const whatsappAdapter: ChannelAdapter = {
  id: "whatsapp",

  async handleVerification(request: Request, env: Env): Promise<Response | null> {
    const url = new URL(request.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");

    if (mode !== "subscribe" || !token || !challenge) {
      return null;
    }

    if (token !== env.WHATSAPP_VERIFY_TOKEN) {
      log("warn", "WhatsApp verification token mismatch");
      return new Response("Forbidden", { status: 403 });
    }

    log("info", "WhatsApp webhook verified");
    return new Response(challenge, { status: 200 });
  },

  async verifyWebhook(request: Request, env: Env): Promise<boolean> {
    const signature = request.headers.get("X-Hub-Signature-256");
    if (!signature) return false;

    const body = await request.clone().text();
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.WHATSAPP_API_TOKEN),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );

    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(body),
    );

    const expected =
      "sha256=" +
      Array.from(new Uint8Array(sig))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

    // Constant-time comparison
    if (expected.length !== signature.length) return false;
    const a = new TextEncoder().encode(expected);
    const b = new TextEncoder().encode(signature);
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) {
      mismatch |= a[i] ^ b[i];
    }
    return mismatch === 0;
  },

  async parseInbound(request: Request, _env: Env): Promise<InboundMessage | null> {
    const payload = await request.json() as WhatsAppWebhookPayload;

    // WhatsApp sends various webhook types; we only process messages
    const entry = payload.entry?.[0];
    const change = entry?.changes?.[0];
    if (change?.field !== "messages") return null;

    const value = change.value;
    const message = value?.messages?.[0];
    if (!message) return null;

    const contact = value.contacts?.[0];
    const phoneNumberId = value.metadata?.phone_number_id ?? "";

    // Extract text from various message types
    let body = "";
    if (message.type === "text") {
      body = message.text?.body ?? "";
    } else if (message.type === "interactive") {
      body =
        message.interactive?.button_reply?.title ??
        message.interactive?.list_reply?.title ??
        "";
    } else if (message.type === "button") {
      body = message.button?.text ?? "";
    }

    if (!body) return null;

    const senderPhone = normalizeE164(message.from);

    return {
      correlationId: generateCorrelationId(),
      channelType: "whatsapp",
      channelId: phoneNumberId,
      tenantId: null, // Resolved by tenant-resolver middleware
      domainId: null,
      senderId: senderPhone,
      senderPhone,
      body,
      timestamp: parseInt(message.timestamp, 10) * 1000,
      isKynesInternal: false,
      metadata: {
        waMessageId: message.id,
        waProfileName: contact?.profile?.name,
        waMessageType: message.type,
        phoneNumberId,
      },
    };
  },

  async sendOutbound(
    target: ChannelTarget,
    message: OutboundMessage,
    env: Env,
  ): Promise<SendResult> {
    const phoneNumberId = target.channelId;
    const url = `${WHATSAPP_API_BASE}/${phoneNumberId}/messages`;

    let body: Record<string, unknown>;

    if (message.buttons && message.buttons.length > 0) {
      body = buildInteractiveButtons(target.recipientId, message.body, message.buttons);
    } else if (message.listItems && message.listItems.length > 0) {
      body = {
        messaging_product: "whatsapp",
        to: target.recipientId,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: message.body },
          action: {
            button: "Options",
            sections: [
              {
                title: "Choose an option",
                rows: message.listItems.map((item) => ({
                  id: item.id,
                  title: item.title,
                  description: item.description ?? "",
                })),
              },
            ],
          },
        },
      };
    } else {
      body = {
        messaging_product: "whatsapp",
        to: target.recipientId,
        type: "text",
        text: { body: message.body },
      };
    }

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        log("error", "WhatsApp send failed", { status: res.status, error: errText });
        return { ok: false, error: `HTTP ${res.status}: ${errText}` };
      }

      const result = (await res.json()) as { messages?: Array<{ id: string }> };
      return {
        ok: true,
        messageId: result.messages?.[0]?.id,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log("error", "WhatsApp send error", { error: msg });
      return { ok: false, error: msg };
    }
  },
};

// ---------------------------------------------------------------------------
// WhatsApp Interactive Message Builders
// ---------------------------------------------------------------------------

function buildInteractiveButtons(
  to: string,
  text: string,
  buttons: MessageButton[],
): Record<string, unknown> {
  return {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text },
      action: {
        buttons: buttons.slice(0, 3).map((btn) => ({
          type: "reply",
          reply: { id: btn.id, title: btn.title.slice(0, 20) },
        })),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// WhatsApp Webhook Payload Types
// ---------------------------------------------------------------------------

interface WhatsAppWebhookPayload {
  object: string;
  entry?: Array<{
    id: string;
    changes?: Array<{
      field: string;
      value: {
        messaging_product: string;
        metadata?: { phone_number_id: string; display_phone_number: string };
        contacts?: Array<{
          profile?: { name: string };
          wa_id: string;
        }>;
        messages?: Array<{
          id: string;
          from: string;
          timestamp: string;
          type: string;
          text?: { body: string };
          interactive?: {
            type: string;
            button_reply?: { id: string; title: string };
            list_reply?: { id: string; title: string; description: string };
          };
          button?: { text: string; payload: string };
        }>;
      };
    }>;
  }>;
}
