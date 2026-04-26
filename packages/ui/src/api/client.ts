// =============================================================================
// Kynes — API Client
// =============================================================================
// Typed fetch wrapper for Kynes Worker API.
// Proxied through Vite dev server → localhost:8787 (wrangler dev).
// =============================================================================

import { useAuthStore } from "@/stores/auth";

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : "/api";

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
  const token = useAuthStore.getState().token;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
// Types
// ---------------------------------------------------------------------------

import type {
  Tenant,
  Customer,
  Transaction,
  DashboardStats,
  ChannelConfig,
  Analytics,
  TenantSettings,
  Conversation,
  Message,
  KBDocument,
  KBDocumentCategory,
  FAQEntry,
  PaginatedResult,
  LeadPipeline,
  LeadStage,
  Property,
  PropertyType,
  ListingType,
  PropertyAvailability,
  PropertyViewing,
  ViewingStatus,
  TenantUnit,
  UnitStatus,
  MaintenanceTicket,
  TicketStatus,
  KBConnector,
  ConnectorProvider,
  SyncFrequency,
  ProviderMeta,
  SyncResult,
} from "@/lib/types";

/** Shared helper to build query-string from optional params */
function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export const api = {
  // --- Onboarding ---
  createTenant: (payload: unknown) =>
    request<{ ok: boolean; tenantId: string }>("/onboarding/tenants", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Tenants ---
  listTenants: () =>
    request<{ tenants: Tenant[] }>("/admin/tenants"),

  getTenant: (tenantId: string) =>
    request<Tenant>(`/admin/tenants/${encodeURIComponent(tenantId)}`),

  updateTenant: (tenantId: string, payload: { name?: string; adminEmail?: string; adminPhone?: string }) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  upgradePlan: (tenantId: string, plan: string) =>
    request<{ ok: boolean; plan: string }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/plan`,
      { method: "PUT", body: JSON.stringify({ plan }) },
    ),

  // --- Tenant Settings (assistant config) ---
  getTenantSettings: (tenantId: string) =>
    request<TenantSettings>(`/admin/tenants/${encodeURIComponent(tenantId)}/settings`),

  updateTenantSettings: (tenantId: string, payload: Partial<TenantSettings>) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/settings`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  // --- Dashboard ---
  getDashboardStats: (tenantId: string) =>
    request<DashboardStats>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/dashboard`,
    ),

  // --- Customers ---
  listCustomers: (tenantId: string, params?: { search?: string; cursor?: string; limit?: number }) =>
    request<PaginatedResult<Customer>>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/customers${qs({ search: params?.search, cursor: params?.cursor, limit: params?.limit })}`,
    ),

  // --- Conversations ---
  listConversations: (tenantId: string, params?: { status?: string; search?: string; cursor?: string; limit?: number }) =>
    request<PaginatedResult<Conversation>>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/conversations${qs({ status: params?.status, search: params?.search, cursor: params?.cursor, limit: params?.limit })}`,
    ),

  getConversation: (tenantId: string, conversationId: string) =>
    request<{ conversation: Conversation; messages: Message[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/conversations/${encodeURIComponent(conversationId)}`,
    ),

  // --- Knowledge Base ---
  listKBDocuments: (tenantId: string, params?: { category?: KBDocumentCategory; search?: string; cursor?: string; limit?: number }) =>
    request<PaginatedResult<KBDocument>>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb${qs({ category: params?.category, search: params?.search, cursor: params?.cursor, limit: params?.limit })}`,
    ),

  deleteKBDocument: (tenantId: string, docId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/${encodeURIComponent(docId)}`,
      { method: "DELETE" },
    ),

  uploadKBDocument: async (tenantId: string, file: File, category: string): Promise<{ ok: boolean }> => {
    const url = `${API_BASE}/admin/tenants/${encodeURIComponent(tenantId)}/kb`;
    const token = useAuthStore.getState().token;
    const form = new FormData();
    form.append("file", file);
    form.append("category", category);
    const res = await fetch(url, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => "Upload failed"));
    return res.json();
  },

  listFAQs: (tenantId: string, params?: { search?: string; cursor?: string; limit?: number }) =>
    request<PaginatedResult<FAQEntry>>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/faqs${qs({ search: params?.search, cursor: params?.cursor, limit: params?.limit })}`,
    ),

  createFAQ: (tenantId: string, payload: { question: string; answer: string }) =>
    request<{ ok: boolean; faq: FAQEntry }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/faqs`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  updateFAQ: (tenantId: string, faqId: string, payload: { question: string; answer: string }) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/faqs/${encodeURIComponent(faqId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  deleteFAQ: (tenantId: string, faqId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/faqs/${encodeURIComponent(faqId)}`,
      { method: "DELETE" },
    ),

  // --- KB Connectors ---
  listConnectors: (tenantId: string) =>
    request<{ connectors: KBConnector[]; providers: Record<ConnectorProvider, ProviderMeta> }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/connectors`,
    ),

  createConnector: (tenantId: string, payload: { provider: ConnectorProvider; name: string; config: Record<string, unknown>; syncFrequency?: SyncFrequency }) =>
    request<{ ok: boolean; connector: KBConnector }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/connectors`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  updateConnector: (tenantId: string, connectorId: string, payload: { name?: string; config?: Record<string, unknown>; syncFrequency?: SyncFrequency; status?: string }) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/connectors/${encodeURIComponent(connectorId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  deleteConnector: (tenantId: string, connectorId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/connectors/${encodeURIComponent(connectorId)}`,
      { method: "DELETE" },
    ),

  syncConnector: (tenantId: string, connectorId: string) =>
    request<{ ok: boolean; result: SyncResult }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/kb/connectors/${encodeURIComponent(connectorId)}/sync`,
      { method: "POST" },
    ),

  // --- Payments ---
  listTransactions: (tenantId: string, params?: { status?: string; from?: string; to?: string; cursor?: string; limit?: number }) =>
    request<PaginatedResult<Transaction>>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/payments${qs({ status: params?.status, from: params?.from, to: params?.to, cursor: params?.cursor, limit: params?.limit })}`,
    ),

  // --- Channels ---
  listChannels: (tenantId: string) =>
    request<{ channels: ChannelConfig[]; tenantSlug: string }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/channels`,
    ),

  createChannel: (tenantId: string, payload: { channelType: string; identifier: string }) =>
    request<{ ok: boolean; channel: { id: string } }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/channels`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  updateChannel: (tenantId: string, channelId: string, payload: { status?: string }) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/channels/${encodeURIComponent(channelId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  // --- Analytics ---
  getAnalytics: (tenantId: string, period = "30d") =>
    request<Analytics>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/analytics?period=${encodeURIComponent(period)}`,
    ),

  // --- Lead Pipeline ---
  getLeadPipeline: (tenantId: string) =>
    request<LeadPipeline>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/leads`,
    ),

  updateLeadStage: (tenantId: string, leadId: string, stage: LeadStage) =>
    request<{ ok: boolean; leadId: string; stage: string }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/leads/${encodeURIComponent(leadId)}/stage`,
      { method: "PUT", body: JSON.stringify({ stage }) },
    ),

  // --- Properties (Real Estate) ---
  listProperties: (tenantId: string, params?: { type?: PropertyType; listing?: ListingType; area?: string; availability?: PropertyAvailability; search?: string }) =>
    request<{ items: Property[]; total: number }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/properties${qs(params ?? {})}`,
    ),

  getProperty: (tenantId: string, propertyId: string) =>
    request<Property>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/properties/${encodeURIComponent(propertyId)}`,
    ),

  createProperty: (tenantId: string, payload: Partial<Property>) =>
    request<Property>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/properties`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  updateProperty: (tenantId: string, propertyId: string, payload: Partial<Property>) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/properties/${encodeURIComponent(propertyId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  deleteProperty: (tenantId: string, propertyId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/properties/${encodeURIComponent(propertyId)}`,
      { method: "DELETE" },
    ),

  // --- Viewings (Real Estate) ---
  listViewings: (tenantId: string, params?: { status?: ViewingStatus }) =>
    request<{ items: PropertyViewing[]; total: number }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/viewings${qs(params ?? {})}`,
    ),

  getUpcomingViewings: (tenantId: string, propertyId?: string) =>
    request<{ viewings: PropertyViewing[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/viewings/upcoming${qs({ propertyId })}`,
    ),

  confirmViewing: (tenantId: string, viewingId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/viewings/${encodeURIComponent(viewingId)}/confirm`,
      { method: "PUT" },
    ),

  cancelViewing: (tenantId: string, viewingId: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/viewings/${encodeURIComponent(viewingId)}/cancel`,
      { method: "PUT" },
    ),

  completeViewing: (tenantId: string, viewingId: string, notes?: string) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/viewings/${encodeURIComponent(viewingId)}/complete`,
      { method: "PUT", body: JSON.stringify({ notes }) },
    ),

  // --- Units (Landlord) ---
  listUnits: (tenantId: string, status?: UnitStatus) =>
    request<{ units: TenantUnit[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/units${qs({ status })}`,
    ),

  getUnit: (tenantId: string, unitId: string) =>
    request<TenantUnit>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/units/${encodeURIComponent(unitId)}`,
    ),

  createUnit: (tenantId: string, payload: { unitNumber: string; monthlyRent: number; securityDeposit?: number }) =>
    request<TenantUnit>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/units`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  updateUnit: (tenantId: string, unitId: string, payload: Partial<TenantUnit>) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/units/${encodeURIComponent(unitId)}`,
      { method: "PUT", body: JSON.stringify(payload) },
    ),

  getUnitBalance: (tenantId: string, unitId: string) =>
    request<{ unit: TenantUnit; totalOwed: number; monthsOwed: string[]; monthsPaid: string[] }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/units/${encodeURIComponent(unitId)}/balance`,
    ),

  // --- Maintenance (Landlord) ---
  listMaintenanceTickets: (tenantId: string, params?: { unitId?: string; status?: TicketStatus }) =>
    request<{ items: MaintenanceTicket[]; total: number }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/maintenance${qs(params ?? {})}`,
    ),

  updateTicketStatus: (tenantId: string, ticketId: string, status: TicketStatus) =>
    request<{ ok: boolean }>(
      `/admin/tenants/${encodeURIComponent(tenantId)}/maintenance/${encodeURIComponent(ticketId)}/status`,
      { method: "PUT", body: JSON.stringify({ status }) },
    ),
};
