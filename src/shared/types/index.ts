// =============================================================================
// Kynes MAP — Shared Types (Barrel Export)
// =============================================================================
// Re-exports all types from domain-bounded modules.
// Existing imports from "../shared/types.js" continue to work unchanged.
// =============================================================================

export type { Env } from "./env.js";

export type {
  ChannelType,
  InboundMessage,
  OutboundMessage,
  MessageButton,
  MessageListItem,
  ChannelTarget,
  SendResult,
  ChannelAdapter,
} from "./channel.js";

export type {
  TenantChannelConfig,
  KynesInternalChannelConfig,
  DomainRegistryEntry,
  SubAgentRegistryEntry,
  SubscriberProfile,
} from "./tenant.js";

export type { SessionKey } from "./session.js";
export { buildSessionKey, parseSessionKey } from "./session.js";

export type {
  OrchestratorRequest,
  OrchestratorResponse,
  SubAgentRequest,
  SubAgentResponse,
  ResolvedRoute,
  HookEventType,
  HookEvent,
} from "./agent.js";

export type {
  A2ATaskRequest,
  A2ATaskResponse,
  A2APart,
  A2AArtifact,
  A2AAgentCard,
} from "./a2a.js";
