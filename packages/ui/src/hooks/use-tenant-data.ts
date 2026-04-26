import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useApiWithStore } from "./use-api";
import { api } from "@/api/client";

/**
 * Hook: load dashboard stats for the active tenant.
 */
export function useDashboardData() {
  const tenant = useAuthStore((s) => s.tenant);
  const setStats = useTenantStore((s) => s.setStats);

  const stats = useApiWithStore(
    tenant ? () => api.getDashboardStats(tenant.id) : null,
    setStats,
    [tenant?.id],
  );

  return {
    loading: stats.status === "loading",
    error: stats.error,
    refetch: stats.refetch,
  };
}

/**
 * Hook: load customers for the active tenant.
 */
export function useCustomers() {
  const tenant = useAuthStore((s) => s.tenant);
  const setCustomers = useTenantStore((s) => s.setCustomers);

  return useApiWithStore(
    tenant ? () => api.listCustomers(tenant.id).then((r) => r.items) : null,
    setCustomers,
    [tenant?.id],
  );
}

/**
 * Hook: load transactions for the active tenant.
 */
export function useTransactions() {
  const tenant = useAuthStore((s) => s.tenant);
  const setTransactions = useTenantStore((s) => s.setTransactions);

  return useApiWithStore(
    tenant ? () => api.listTransactions(tenant.id).then((r) => r.items) : null,
    setTransactions,
    [tenant?.id],
  );
}

/**
 * Hook: load conversations for the active tenant.
 */
export function useConversations(statusFilter?: string) {
  const tenant = useAuthStore((s) => s.tenant);
  const setConversations = useTenantStore((s) => s.setConversations);

  return useApiWithStore(
    tenant ? () => api.listConversations(tenant.id, statusFilter ? { status: statusFilter } : undefined).then((r) => r.items) : null,
    setConversations,
    [tenant?.id, statusFilter],
  );
}

/**
 * Hook: load KB documents for the active tenant.
 */
export function useKBDocuments() {
  const tenant = useAuthStore((s) => s.tenant);
  const setKBDocuments = useTenantStore((s) => s.setKBDocuments);

  return useApiWithStore(
    tenant ? () => api.listKBDocuments(tenant.id).then((r) => r.items) : null,
    setKBDocuments,
    [tenant?.id],
  );
}

/**
 * Hook: load FAQ entries for the active tenant.
 */
export function useFAQEntries() {
  const tenant = useAuthStore((s) => s.tenant);
  const setFAQEntries = useTenantStore((s) => s.setFAQEntries);

  return useApiWithStore(
    tenant ? () => api.listFAQs(tenant.id).then((r) => r.items) : null,
    setFAQEntries,
    [tenant?.id],
  );
}

/**
 * Hook: load channel configs for the active tenant.
 */
export function useChannels() {
  const tenant = useAuthStore((s) => s.tenant);
  const setChannels = useTenantStore((s) => s.setChannels);

  return useApiWithStore(
    tenant ? () => api.listChannels(tenant.id).then((r) => r.channels) : null,
    setChannels,
    [tenant?.id],
  );
}

/**
 * Hook: load analytics for the active tenant.
 */
export function useAnalytics(period = "30d") {
  const tenant = useAuthStore((s) => s.tenant);
  const setAnalytics = useTenantStore((s) => s.setAnalytics);

  return useApiWithStore(
    tenant ? () => api.getAnalytics(tenant.id, period) : null,
    setAnalytics,
    [tenant?.id, period],
  );
}
