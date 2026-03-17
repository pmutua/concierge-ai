// =============================================================================
// Channel Types
// =============================================================================

import type { Env } from "./env.js";

export type ChannelType = "whatsapp" | "telegram" | "ussd" | "web";

export interface InboundMessage {
  correlationId: string;
  channelType: ChannelType;
  channelId: string;
  tenantId: string | null;
  domainId: string | null;
  senderId: string;
  senderPhone: string | null;
  body: string;
  timestamp: number;
  isKynesInternal: boolean;
  metadata: Record<string, unknown>;
}

export interface OutboundMessage {
  to: string;
  body: string;
  mediaUrl?: string;
  buttons?: MessageButton[];
  listItems?: MessageListItem[];
}

export interface MessageButton {
  id: string;
  title: string;
}

export interface MessageListItem {
  id: string;
  title: string;
  description?: string;
}

export interface ChannelTarget {
  channelType: ChannelType;
  channelId: string;
  recipientId: string;
}

export interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Channel Adapter Interface (from OpenClaw ChannelPlugin pattern)
// ---------------------------------------------------------------------------

export interface ChannelAdapter {
  readonly id: ChannelType;

  /** Parse a raw platform webhook into a normalized message. */
  parseInbound(request: Request, env: Env): Promise<InboundMessage | null>;

  /** Send a message back through the channel. */
  sendOutbound(
    target: ChannelTarget,
    message: OutboundMessage,
    env: Env,
  ): Promise<SendResult>;

  /** Verify webhook signature authenticity. */
  verifyWebhook(request: Request, env: Env): Promise<boolean>;

  /** Handle the GET verification challenge (WhatsApp, Telegram). */
  handleVerification?(request: Request, env: Env): Promise<Response | null>;
}
