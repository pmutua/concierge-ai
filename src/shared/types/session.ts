// =============================================================================
// Session Types (from OpenClaw routing/session-key.ts pattern)
// =============================================================================

import type { ChannelType } from "./channel.js";

export interface SessionKey {
  tenantId: string;
  domainId: string;
  channelType: ChannelType;
  subscriberId: string;
}

export function buildSessionKey(parts: SessionKey): string {
  return `${parts.tenantId}:${parts.domainId}:${parts.channelType}:${parts.subscriberId}`;
}

export function parseSessionKey(key: string): SessionKey | null {
  const parts = key.split(":");
  if (parts.length !== 4) return null;
  return {
    tenantId: parts[0],
    domainId: parts[1],
    channelType: parts[2] as ChannelType,
    subscriberId: parts[3],
  };
}
