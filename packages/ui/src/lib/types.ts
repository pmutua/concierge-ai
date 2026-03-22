// =============================================================================
// Kynes MAP UI — Type Definitions
// =============================================================================

/** Navigation item for sidebar */
export interface NavItem {
  label: string;
  path: string;
  icon: string;
  badge?: number;
}

/** Domain types available in the platform */
export type DomainId =
  | "real-estate"
  | "hospitality"
  | "healthcare"
  | "finance"
  | "retail"
  | "education"
  | "logistics"
  | "agriculture"
  | "professional-services"
  | "beauty-wellness";

/** Channel types */
export type ChannelType = "whatsapp" | "telegram" | "ussd" | "web";

/** Tenant plan tiers */
export type PlanTier = "starter" | "growth" | "professional" | "enterprise";

/** User roles for RBAC */
export type UserRole = "owner" | "manager" | "staff" | "support";

// ---------------------------------------------------------------------------
// Tenant
// ---------------------------------------------------------------------------

export interface Tenant {
  id: string;
  name: string;
  plan: PlanTier;
  status: "active" | "onboarding" | "suspended";
  domainId: DomainId;
  adminEmail: string;
  adminPhone: string;
  createdAt: string;
}

export interface TenantSettings {
  copilotApprovalCooldownSeconds: number;
}

// ---------------------------------------------------------------------------
// Agent & Sub-Agent
// ---------------------------------------------------------------------------

export interface AgentStatus {
  id: string;
  name: string;
  domainId: DomainId;
  status: "healthy" | "degraded" | "down";
  uptime: number; // percentage 0-100
  messagesTotal: number;
  messagesMonth: number;
  avgResponseTime: number; // seconds
  accuracy: number; // percentage 0-100
  lastActivity: number; // timestamp
}

export interface SubAgent {
  id: string;
  domainId: DomainId;
  name: string;
  workflowClass: "ADMIN_ONLY" | "SUBSCRIBER_FACING" | "BOTH";
  workflowType: "SINGLE_TURN" | "MULTI_TURN" | "LONG_RUNNING";
  triggerIntents: string[];
  enabled: boolean;
  source: "kynes" | "marketplace" | "custom";
}

// ---------------------------------------------------------------------------
// Subscriber
// ---------------------------------------------------------------------------

export interface Subscriber {
  id: string;
  tenantId: string;
  domainId: string;
  phone: string;
  name: string | null;
  email?: string;
  role: "subscriber" | "admin" | "operator";
  planTier: string;
  kycStatus: "none" | "basic" | "full";
  status: "active" | "onboarding" | "suspended";
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Payment / Transaction
// ---------------------------------------------------------------------------

export interface Transaction {
  id: string;
  tenantId: string;
  subscriberId: string;
  subscriberName: string;
  subscriberPhone: string;
  type: "stk-push" | "paybill" | "b2c" | "balance";
  amount: number;
  currency: string;
  status: "initiated" | "pending" | "completed" | "failed" | "cancelled";
  mpesaRef?: string;
  fee?: number;
  description: string;
  createdAt: string;
  completedAt?: string;
  timeline?: TransactionEvent[];
}

export interface TransactionEvent {
  timestamp: string;
  event: string;
  status: "success" | "pending" | "error";
  details?: string;
}

// ---------------------------------------------------------------------------
// Agent Activity Stream (Agentic UX Core Pattern)
// ---------------------------------------------------------------------------

export type ActivityEventType =
  | "payment:collected"
  | "payment:failed"
  | "subscriber:onboarded"
  | "workflow:started"
  | "workflow:completed"
  | "workflow:error"
  | "agent:decision"
  | "agent:escalation"
  | "system:alert";

export interface ActivityEvent {
  id: string;
  type: ActivityEventType;
  title: string;
  description: string;
  timestamp: number;
  metadata: Record<string, unknown>;
  subscriberId?: string;
  subscriberName?: string;
  agentId?: string;
  agentName?: string;
  channelType?: ChannelType;
}

// ---------------------------------------------------------------------------
// Workflow (Observability Pattern)
// ---------------------------------------------------------------------------

export interface Workflow {
  id: string;
  tenantId: string;
  subscriberId: string;
  subscriberName: string;
  subAgentId: string;
  subAgentName: string;
  status: "running" | "awaiting_input" | "completed" | "error" | "cancelled";
  steps: WorkflowStep[];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  duration?: number; // ms
  cost?: number; // credits
}

export interface WorkflowStep {
  id: string;
  label: string;
  status: "pending" | "running" | "completed" | "error" | "skipped";
  result?: string;
  timestamp?: number;
  duration?: number; // ms
}

// ---------------------------------------------------------------------------
// Channel Configuration
// ---------------------------------------------------------------------------

export interface ChannelConfig {
  id: string;
  channelType: ChannelType;
  identifier: string;
  status: "active" | "pending" | "suspended";
  webhookHealthy: boolean;
  messagesPerHour: number;
  lastActivity?: number;
}

// ---------------------------------------------------------------------------
// Dashboard Stats
// ---------------------------------------------------------------------------

export interface DashboardStats {
  activeSubscribers: number;
  subscriberGrowth: number; // +/- this month
  todayPaymentVolume: number;
  todayPaymentCount: number;
  monthPaymentVolume: number;
  creditUsed: number;
  creditLimit: number;
  paymentSuccessRate: number;
}

// ---------------------------------------------------------------------------
// Analytics Data Points
// ---------------------------------------------------------------------------

export interface ChartDataPoint {
  label: string;
  value: number;
}

export interface DomainAnalytics {
  domainId: DomainId;
  period: string;
  paymentSuccessRate: number;
  avgResponseTime: number;
  subscriberGrowth: number;
  totalConversations: number;
  avgSessionTurns: number;
  intentAccuracy: number;
  domainSpecific: Record<string, number>; // e.g., rentCollectionRate, occupancyRate
  copilot?: {
    approvalsRequested: number;
    approvalsGranted: number;
    approvalsRejected: number;
    successfulExecutions: number;
    approvalRate: number;
    conversionRate: number;
  };
  paymentTrend: ChartDataPoint[];
  conversationTrend: ChartDataPoint[];
  copilotExecutionTrend?: ChartDataPoint[];
}
