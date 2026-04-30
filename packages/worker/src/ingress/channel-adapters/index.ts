// =============================================================================
// Concierge AI — Channel Adapter Interface & Registry
// =============================================================================
// Re-exports the ChannelAdapter interface from shared types and provides
// the channel adapter registry for looking up adapters by channel type.
// Pattern from: OpenClaw channels/registry.ts
// =============================================================================

import type { ChannelAdapter, ChannelType } from "../../shared/types";
import { whatsappAdapter } from "./whatsapp";
import { telegramAdapter } from "./telegram";
import { webAdapter } from "./web";

const adapters: Map<ChannelType, ChannelAdapter> = new Map([
  ["whatsapp", whatsappAdapter],
  ["telegram", telegramAdapter],
  ["web", webAdapter],
  // ["sms", smsAdapter],             // TODO: Phase 2 (Africa's Talking)
]);

export function getChannelAdapter(channelType: ChannelType): ChannelAdapter | undefined {
  return adapters.get(channelType);
}

export function listChannelAdapters(): ChannelType[] {
  return [...adapters.keys()];
}

export type { ChannelAdapter } from "../../shared/types";
