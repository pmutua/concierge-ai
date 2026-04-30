// =============================================================================
// Concierge AI — Shared Types (Barrel Export)
// =============================================================================
// Re-exports all types from domain-bounded modules.
// Existing imports from "../shared/types" continue to work unchanged.
// =============================================================================

export type { Env } from "./env";

export type {
  ChannelType,
  InboundMessage,
  OutboundMessage,
  MessageButton,
  MessageListItem,
  ChannelTarget,
  SendResult,
  ChannelAdapter,
} from "./channel";

export type {
  TenantChannelConfig,
  InternalChannelConfig,
  DomainRegistryEntry,
  SubAgentRegistryEntry,
  SubscriberProfile,
} from "./tenant";

export type { SessionKey } from "./session";
export { buildSessionKey, parseSessionKey } from "./session";

export type {
  Permission,
  PlatformRole,
  TenantRole,
  Role,
} from "./permissions";

export {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  mapLegacyRole,
} from "./permissions";

export type {
  OrchestratorRequest,
  OrchestratorResponse,
  SubAgentRequest,
  SubAgentResponse,
  ResolvedRoute,
  HookEventType,
  HookEvent,
} from "./agent";

export type {
  A2ATaskRequest,
  A2ATaskResponse,
  A2APart,
  A2AArtifact,
  A2AAgentCard,
} from "./a2a";
