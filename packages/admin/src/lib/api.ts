import type {
  Tenant,
  PlatformStats,
  AuditEntry,
  SystemHealth,
  AiCallEntry,
  AiCallSummary,
  AiCallsByType,
  ErrorEntry,
  ErrorSummary,
  AgentPerformance,
  DataSubjectRequest,
  BreachRecord,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://concierge-ai.pmutua.workers.dev/api";

const TOKEN = process.env.NEXT_PUBLIC_ADMIN_TOKEN || "dev-token";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json();
}

export const api = {
  // Platform-level
  listTenants: () => request<{ tenants: Tenant[] }>("/admin/tenants"),

  getTenant: (id: string) => request<{ tenant: Tenant }>(`/admin/tenants/${encodeURIComponent(id)}`),

  updateTenant: (id: string, data: Partial<Tenant>) =>
    request<{ tenant: Tenant }>(`/admin/tenants/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  getPlatformStats: () =>
    request<{ stats: PlatformStats }>("/admin/platform/stats"),

  getAuditLog: (params?: { tenantId?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.tenantId) qs.set("tenantId", params.tenantId);
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return request<{ entries: AuditEntry[] }>(
      `/admin/platform/audit${q ? `?${q}` : ""}`
    );
  },

  getSystemHealth: () =>
    request<SystemHealth>("/admin/platform/health"),

  suspendTenant: (id: string) =>
    request<{ ok: boolean }>(`/admin/tenants/${encodeURIComponent(id)}/suspend`, {
      method: "POST",
    }),

  activateTenant: (id: string) =>
    request<{ ok: boolean }>(`/admin/tenants/${encodeURIComponent(id)}/activate`, {
      method: "POST",
    }),

  // Per-tenant drill-down
  getTenantDashboard: (id: string) =>
    request<Record<string, unknown>>(
      `/admin/tenants/${encodeURIComponent(id)}/dashboard`
    ),

  getTenantChannels: (id: string) =>
    request<{ channels: unknown[] }>(
      `/admin/tenants/${encodeURIComponent(id)}/channels`
    ),

  // Monitoring
  getAiCalls: (hours = 24) =>
    request<{ summary: AiCallSummary; byType: AiCallsByType[]; recent: AiCallEntry[] }>(
      `/admin/platform/ai-calls?hours=${hours}`
    ),

  getTenantAiCalls: (id: string, hours = 24) =>
    request<{ byType: AiCallsByType[]; recent: AiCallEntry[] }>(
      `/admin/tenants/${encodeURIComponent(id)}/ai-calls?hours=${hours}`
    ),

  getErrors: (hours = 24, severity?: string) => {
    const qs = new URLSearchParams({ hours: String(hours) });
    if (severity) qs.set("severity", severity);
    return request<{ summary: ErrorSummary[]; recent: ErrorEntry[] }>(
      `/admin/platform/errors?${qs}`
    );
  },

  getAgentPerformance: (hours = 24) =>
    request<AgentPerformance>(
      `/admin/platform/agent-performance?hours=${hours}`
    ),

  // KDPA Compliance
  getPlatformDSARs: () =>
    request<{ pendingCount: number; requests: DataSubjectRequest[] }>(
      `/admin/platform/dsar`
    ),

  getTenantDSARs: (tenantId: string, status?: string) => {
    const qs = status ? `?status=${status}` : "";
    return request<{ requests: DataSubjectRequest[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/dsar${qs}`
    );
  },

  processDSAR: (tenantId: string, requestId: string, action: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/dsar/${encodeURIComponent(requestId)}/process`,
      { method: "POST", body: JSON.stringify({ action }) }
    ),

  getBreaches: () =>
    request<{ breaches: BreachRecord[] }>(`/admin/platform/breaches`),

  getRetentionSchedule: () =>
    request<{ schedule: Array<{ data_type: string; retention_days: number; description: string }> }>(
      `/admin/platform/retention`
    ),
};
