export interface Tenant {
  id: string;
  name: string;
  plan: string;
  status: string;
  domain_id: string;
  admin_email: string;
  created_at: string;
  subscriber_count?: number;
  conversation_count?: number;
  revenue_total?: number;
}

export interface PlatformStats {
  totalTenants: number;
  activeTenants: number;
  totalSubscribers: number;
  totalConversations: number;
  totalMessages: number;
  totalRevenue: number;
  tenantsByPlan: Record<string, number>;
  tenantsByDomain: Record<string, number>;
  recentSignups: Tenant[];
}

export interface AuditEntry {
  id: string;
  tenant_id: string;
  tenant_name?: string;
  actor_type: string;
  actor_id: string;
  action: string;
  resource_type: string;
  metadata: string;
  created_at: string;
}

export interface SystemHealth {
  worker: { status: string; version: string; environment: string };
  database: { status: string; tableCount?: number };
  queues: { webhooks: string; analytics: string };
}

export interface AiCallEntry {
  id: string;
  tenant_id: string;
  domain_id: string;
  call_type: string;
  model: string;
  latency_ms: number;
  success: number;
  error_message: string | null;
  created_at: string;
}

export interface AiCallSummary {
  total: number;
  succeeded: number;
  failed: number;
  avg_latency_ms: number;
  max_latency_ms: number;
}

export interface AiCallsByType {
  call_type: string;
  total: number;
  succeeded: number;
  avg_latency_ms: number;
}

export interface ErrorEntry {
  id: string;
  tenant_id: string | null;
  domain_id: string | null;
  category: string;
  severity: string;
  message: string;
  metadata: string | null;
  created_at: string;
}

export interface ErrorSummary {
  severity: string;
  category: string;
  count: number;
}

export interface AgentPerformance {
  overview: {
    totalConversations: number;
    autoResolved: number;
    escalated: number;
    resolutionRate: string;
    avgResponseMs: number;
    avgMessagesPerConvo: number;
  };
  ai: {
    totalCalls: number;
    successRate: string;
    avgLatencyMs: number;
  };
  perTenant: Array<{
    tenant_id: string;
    tenant_name: string;
    conversations: number;
    resolved: number;
    escalated: number;
    avg_response_ms: number;
  }>;
}

export interface DataSubjectRequest {
  id: string;
  subscriber_id: string;
  tenant_id: string;
  request_type: "access" | "export" | "erasure" | "rectification" | "objection";
  status: "pending" | "processing" | "completed" | "rejected";
  details: string | null;
  export_url: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface BreachRecord {
  id: string;
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  description: string;
  affected_subscribers: number;
  odpc_notified: number;
  odpc_notified_at: string | null;
  reported_at: string;
}
