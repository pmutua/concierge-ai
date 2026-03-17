// =============================================================================
// Tenant, Domain, Subscriber Types
// =============================================================================

import type { ChannelType } from "./channel.js";

// ---------------------------------------------------------------------------
// Tenant & Domain Config
// ---------------------------------------------------------------------------

export interface TenantChannelConfig {
  id: string;
  tenantId: string;
  channelType: ChannelType;
  channelIdentifier: string;
  domainId: string;
  status: "active" | "pending" | "suspended";
  webhookSecret: string;
}

export interface KynesInternalChannelConfig {
  id: string;
  channelType: ChannelType;
  channelIdentifier: string;
  targetAgent: string;
  status: "active" | "suspended";
}

export interface DomainRegistryEntry {
  id: string;
  name: string;
  description: string;
  status: "active" | "beta" | "deprecated";
  skillPacks: string[];
  defaultSubAgents: string[];
  minPlan: string;
}

export interface SubAgentRegistryEntry {
  id: string;
  domainId: string;
  name: string;
  workflowClass: "ADMIN_ONLY" | "SUBSCRIBER_FACING" | "BOTH";
  workflowType: "SINGLE_TURN" | "MULTI_TURN" | "LONG_RUNNING";
  triggerIntents: string[];
  skillPacks: string[];
  tools: string[];
  langoPayCalls: string[];
  accessRoles: string[];
  source: "kynes" | "marketplace" | "custom";
}

// ---------------------------------------------------------------------------
// Subscriber
// ---------------------------------------------------------------------------

export interface SubscriberProfile {
  subscriberId: string;
  tenantId: string;
  domainId: string;
  phone: string;
  name: string | null;
  role: "subscriber" | "admin" | "operator";
  planTier: string;
  kycStatus: "none" | "basic" | "full";
  status: "active" | "onboarding" | "suspended";
  createdAt: string;
}
