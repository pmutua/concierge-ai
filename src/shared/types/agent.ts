// =============================================================================
// Orchestrator ↔ Sub-Agent Communication Types
// =============================================================================

import type { InboundMessage, OutboundMessage } from "./channel.js";
import type {
  TenantChannelConfig,
  KynesInternalChannelConfig,
  SubscriberProfile,
} from "./tenant.js";

// ---------------------------------------------------------------------------
// Orchestrator Request / Response
// ---------------------------------------------------------------------------

export interface OrchestratorRequest {
  type: "message" | "admin" | "status";
  message?: InboundMessage;
  subscriberProfile?: SubscriberProfile;
}

export interface OrchestratorResponse {
  type: "reply" | "delegate" | "error";
  reply?: OutboundMessage;
  delegateTo?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Sub-Agent Request / Response
// ---------------------------------------------------------------------------

export interface SubAgentRequest {
  type: "execute" | "resume" | "cancel";
  workflowId: string;
  instruction: string;
  subscriberProfile: SubscriberProfile;
  context: Record<string, unknown>;
}

export interface SubAgentResponse {
  type: "completed" | "awaiting_input" | "error";
  workflowId: string;
  result?: string;
  reply?: OutboundMessage;
  error?: string;
}

// ---------------------------------------------------------------------------
// Resolved Route (from OpenClaw routing/resolve-route.ts)
// ---------------------------------------------------------------------------

export interface ResolvedRoute {
  type: "tenant" | "kynes-internal";
  tenantId: string | null;
  domainId: string | null;
  targetAgent: string | null;
  channelConfig: TenantChannelConfig | KynesInternalChannelConfig;
  sessionKey: string;
}

// ---------------------------------------------------------------------------
// Webhook / Hook Event Types
// ---------------------------------------------------------------------------

export type HookEventType =
  | "subscriber:onboard"
  | "subscriber:message"
  | "payment:initiated"
  | "payment:completed"
  | "payment:failed"
  | "workflow:started"
  | "workflow:completed"
  | "agent:escalation"
  | "tenant:config:changed";

export interface HookEvent {
  id: string;
  type: HookEventType;
  tenantId: string;
  timestamp: number;
  payload: Record<string, unknown>;
}
