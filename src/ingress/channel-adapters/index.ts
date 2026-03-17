// =============================================================================
// Kynes MAP — Channel Adapter Interface & Registry
// =============================================================================
// Re-exports the ChannelAdapter interface from shared types and provides
// the channel adapter registry for looking up adapters by channel type.
// Pattern from: OpenClaw channels/registry.ts
// =============================================================================

import type { ChannelAdapter, ChannelType } from "../../shared/types.js";
import { whatsappAdapter } from "./whatsapp.js";

const adapters: Map<ChannelType, ChannelAdapter> = new Map([
  ["whatsapp", whatsappAdapter],
  // ["telegram", telegramAdapter],  // TODO: Phase 2
  // ["ussd", ussdAdapter],          // TODO: Phase 2
  // ["web", webAdapter],            // TODO: Phase 2
]);

export function getChannelAdapter(channelType: ChannelType): ChannelAdapter | undefined {
  return adapters.get(channelType);
}

export function listChannelAdapters(): ChannelType[] {
  return [...adapters.keys()];
}

export type { ChannelAdapter } from "../../shared/types.js";
