// =============================================================================
// Concierge AI — Type Definitions
// =============================================================================
// Smart Hotel Assistant + M-Pesa Payments for East African SMEs.
// =============================================================================

// ---------------------------------------------------------------------------
// Domain Type
// ---------------------------------------------------------------------------

export type DomainType = "hotel";

export const DOMAIN_OPTIONS: { id: DomainType; label: string; description: string }[] = [
  { id: "hotel", label: "Hotel & Short-Stay Rental", description: "Room bookings, availability, deposit collection" },
];

// ---------------------------------------------------------------------------
// Shared pagination
// ---------------------------------------------------------------------------

export interface PaginatedResult<T> {
  items: T[];
  cursor: string | null;   // null = no more pages
  total: number;
}

/** Navigation item for sidebar */
export interface NavItem {
  label: string;
  path: string;
  icon: string;
  badge?: number;
}

/** Channel types */
export type ChannelType = "whatsapp" | "telegram" | "sms" | "web";

/** Tenant plan tiers */
export type PlanTier = "starter" | "growth" | "business" | "enterprise";

/** User roles */
export type UserRole =
  | "platform_admin"
  | "platform_ops"
  | "platform_support"
  | "platform_compliance"
  | "tenant_owner"
  | "tenant_admin"
  | "tenant_manager"
  | "tenant_member"
  | "tenant_viewer"
  // Legacy roles (still returned by some endpoints)
  | "owner"
  | "admin";

// ---------------------------------------------------------------------------
// Tenant
// ---------------------------------------------------------------------------

export interface Tenant {
  id: string;
  name: string;
  plan: PlanTier;
  domain?: DomainType;
  status: "active" | "onboarding" | "suspended";
  adminEmail: string;
  adminPhone: string;
  createdAt: string;
}

export interface TenantSettings {
  assistantName: string;
  language: "en" | "sw" | "both";
  tone: "formal" | "friendly" | "casual";
  businessHours: string | null; // JSON or null = 24/7
  escalationThreshold: number;  // confidence 0-1
  maxAutoPayment: number;       // KES
  welcomeMessage: string;
  brandColor: string;
  // Paystack guest payment config (owner enters their own keys)
  paystackEnabled?: boolean;
  paystackSecretKey?: string;
  paystackPublicKey?: string;
}

// ---------------------------------------------------------------------------
// Customer (end-user who messages the business)
// ---------------------------------------------------------------------------

export interface Customer {
  id: string;
  tenantId: string;
  phone: string;
  name: string | null;
  channel: ChannelType;
  conversationCount: number;
  totalPaid: number;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Conversation
// ---------------------------------------------------------------------------

export interface Conversation {
  id: string;
  tenantId: string;
  customerId: string;
  customerName: string | null;
  customerPhone: string;
  channel: ChannelType;
  status: "active" | "resolved" | "escalated";
  lastMessage: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: "customer" | "assistant" | "owner";
  content: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Knowledge Base
// ---------------------------------------------------------------------------

export type KBDocumentCategory =
  | "reference"     // general docs — policies, guides, terms
  | "inventory"     // structured lists — rooms, products, vehicles
  | "catalog"       // menus, price lists, service catalogs
  | "faq_source"    // bulk FAQ import from spreadsheet
  | "other";

export interface KBDocument {
  id: string;
  tenantId: string;
  filename: string;
  mimeType: string;
  category: KBDocumentCategory;
  rowCount: number | null;       // for structured files (CSV/Excel)
  status: "processing" | "indexed" | "failed";
  chunkCount: number;
  createdAt: string;
}

export interface FAQEntry {
  id: string;
  tenantId: string;
  question: string;
  answer: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// KB Connectors
// ---------------------------------------------------------------------------

export type ConnectorProvider = "google_docs" | "google_drive" | "notion" | "dropbox" | "http" | "custom";
export type ConnectorStatus = "pending" | "active" | "syncing" | "error" | "disabled";
export type SyncFrequency = "manual" | "hourly" | "daily" | "weekly";

export interface KBConnector {
  id: string;
  tenantId: string;
  provider: ConnectorProvider;
  name: string;
  config: Record<string, unknown>;
  status: ConnectorStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  documentCount: number;
  syncFrequency: SyncFrequency;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectorConfigField {
  key: string;
  label: string;
  type: "text" | "textarea" | "password" | "url" | "select";
  placeholder?: string;
  required?: boolean;
  helpText?: string;
  options?: { value: string; label: string }[];
}

export interface ProviderMeta {
  label: string;
  description: string;
  configFields: ConnectorConfigField[];
}

export interface SyncResult {
  added: number;
  updated: number;
  removed: number;
  errors: string[];
}

// ---------------------------------------------------------------------------
// Payment / Transaction
// ---------------------------------------------------------------------------

export interface Transaction {
  id: string;
  tenantId: string;
  conversationId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  type: "stk_push" | "paybill" | "buy_goods" | "b2c";
  amount: number;
  status: "pending" | "completed" | "failed" | "cancelled" | "timeout";
  mpesaReceipt?: string;
  accountReference: string;
  description: string;
  initiatedAt: string;
  completedAt?: string;
  reconciliationStatus?: "pending" | "matched" | "disputed";
  reconciledBookingId?: string;
}

// ---------------------------------------------------------------------------
// Reconciliation
// ---------------------------------------------------------------------------

export interface ReconciliationSummary {
  stats: { reconciliation_status: string; count: number }[];
  openDisputes: number;
}

export interface ReconciliationDispute {
  id: string;
  transaction_id: string;
  dispute_type: string;
  amount: number;
  currency: string;
  status: "open" | "resolved" | "escalated";
  created_at: string;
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
  totalCustomers: number;
  customerGrowth: number;
  totalConversations: number;
  autoHandledPct: number;
  escalatedCount: number;
  todayPaymentVolume: number;
  todayPaymentCount: number;
  monthPaymentVolume: number;
  paymentSuccessRate: number;
  avgResponseTime: number;
  conversionRate: number;
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export interface ChartDataPoint {
  label: string;
  value: number;
}

export interface Analytics {
  period: string;
  paymentSuccessRate: number;
  avgResponseTime: number | null;
  autoResolutionRate: number | null;
  customerGrowth: number;
  totalConversations: number;
  conversionRate: number;
  topQuestions: Array<{ intent: string; count: number }>;
  paymentTrend: ChartDataPoint[];
  conversationTrend: ChartDataPoint[];
  revenueInfluenced: number;
}

// ---------------------------------------------------------------------------
// Lead Pipeline
// ---------------------------------------------------------------------------

export type LeadStage = "new" | "qualified" | "contacted" | "converted" | "lost";

export interface Lead {
  id: string;
  name: string | null;
  phone: string;
  stage: LeadStage;
  score: number;
  channel: ChannelType | string;
  createdAt: string;
}

export interface LeadPipeline {
  total: number;
  byStage: Record<LeadStage, number>;
  recentLeads: Lead[];
  conversionRate: number;
}

// ---------------------------------------------------------------------------
// Workflows
// ---------------------------------------------------------------------------

export interface WorkflowItem {
  id: string;
  tenantId: string;
  subscriberId: string;
  subscriberName: string;
  subAgentId: string;
  subAgentName: string;
  status: "active" | "completed" | "failed" | "waiting_approval";
  steps: WorkflowStepItem[];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface WorkflowStepItem {
  id: string;
  label: string;
  status: "pending" | "active" | "completed" | "failed" | "waiting_approval";
  detail?: string;
  timestamp?: number;
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

export interface ApprovalItem {
  id: string;
  tenantId: string;
  type: "payment" | "refund" | "escalation" | "override";
  title: string;
  description: string;
  guestName: string;
  guestPhone: string;
  amount?: number;
  riskLevel: "low" | "medium" | "high";
  status: "pending" | "approved" | "rejected";
  aiRecommendation?: string;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface ApprovalStats {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  avgResponseTime: string;
}