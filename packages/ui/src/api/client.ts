// =============================================================================
// Kynes MAP UI — API Client
// =============================================================================
// Typed fetch wrapper for Kynes MAP Worker API.
// Proxied through Vite dev server → localhost:8787 (wrangler dev).
// =============================================================================

const API_BASE = "/api";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "Unknown error");
    throw new ApiError(res.status, body);
  }

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Admin API — Tenant Management
// ---------------------------------------------------------------------------

import type {
  Tenant,
  Subscriber,
  Transaction,
  AgentStatus,
  DashboardStats,
  ActivityEvent,
  Workflow,
  ChannelConfig,
  SubAgent,
  DomainAnalytics,
  TenantSettings,
} from "@/lib/types";

export const api = {
  // Onboarding
  createTenant: (payload: unknown) =>
    request<{ ok: boolean; tenantId: string }>("/onboarding/tenants", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Tenants
  listTenants: () =>
    request<{ tenants: Tenant[] }>("/admin/tenants"),

  getTenant: (tenantId: string) =>
    request<Tenant>(`/admin/tenants/${encodeURIComponent(tenantId)}`),

  getTenantSettings: (tenantId: string) =>
    request<TenantSettings>(`/admin/tenants/${encodeURIComponent(tenantId)}/settings`),

  updateTenantSettings: (tenantId: string, payload: TenantSettings) =>
    request<{ ok: boolean; copilotApprovalCooldownSeconds: number }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/settings`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    ),

  // Subscribers
  listSubscribers: (tenantId: string) =>
    request<{ subscribers: Subscriber[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/subscribers`,
    ),

  // Domains & Sub-Agents
  listDomains: () =>
    request<{ domains: Array<{ id: string; name: string; description: string }> }>(
      "/admin/domains",
    ),

  listSubAgents: (domainId: string) =>
    request<{ subAgents: SubAgent[] }>(
      `/admin/domains/${encodeURIComponent(domainId)}/sub-agents`,
    ),

  // Dashboard (aggregated — to be built on Worker)
  getDashboardStats: (tenantId: string) =>
    request<DashboardStats>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/dashboard`,
    ),

  // Agent Activity Stream
  getActivityStream: (tenantId: string, limit = 50) =>
    request<{ events: ActivityEvent[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/activity?limit=${limit}`,
    ),

  // Agent Status
  getAgentStatuses: (tenantId: string) =>
    request<{ agents: AgentStatus[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/agents`,
    ),

  // Payments
  listTransactions: (tenantId: string, params?: { status?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ transactions: Transaction[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/payments${query}`,
    );
  },

  // Workflows
  listWorkflows: (tenantId: string) =>
    request<{ workflows: Workflow[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/workflows`,
    ),

  // Channels
  listChannels: (tenantId: string) =>
    request<{ channels: ChannelConfig[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/channels`,
    ),

  // Analytics
  getAnalytics: (tenantId: string, domainId: string, period = "30d") =>
    request<DomainAnalytics>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/analytics?domain=${encodeURIComponent(domainId)}&period=${encodeURIComponent(period)}`,
    ),

  // Team
  listTeam: (tenantId: string) =>
    request<{ team: Array<{ id: string; name: string; email: string; role: string; status: string }> }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/team`,
    ),

  // Marketplace
  listMarketplaceAgents: (domainId?: string) =>
    request<{ agents: Array<{ id: string; name: string; description: string; domain: string; author: string; rating: number; installs: number; tags: string[] }> }>(
      `/admin/marketplace/agents${domainId ? `?domain=${encodeURIComponent(domainId)}` : ""}`,
    ),
};
