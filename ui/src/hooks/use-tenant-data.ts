import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useAgentStore } from "@/stores/agents";
import { useApiWithStore } from "./use-api";
import { api } from "@/api/client";

/**
 * Hook: load dashboard stats for the active tenant.
 */
export function useDashboardData() {
  const tenant = useAuthStore((s) => s.tenant);
  const setStats = useTenantStore((s) => s.setStats);
  const setAgents = useAgentStore((s) => s.setAgents);
  const appendActivity = useAgentStore((s) => s.appendActivity);

  const stats = useApiWithStore(
    tenant ? () => api.getDashboardStats(tenant.id) : null,
    setStats,
    [tenant?.id],
  );

  const agents = useApiWithStore(
    tenant ? () => api.getAgentStatuses(tenant.id).then((r) => r.agents) : null,
    setAgents,
    [tenant?.id],
  );

  const activity = useApiWithStore(
    tenant ? () => api.getActivityStream(tenant.id).then((r) => r.events) : null,
    appendActivity,
    [tenant?.id],
  );

  return {
    loading: stats.status === "loading" || agents.status === "loading",
    error: stats.error || agents.error || activity.error,
  };
}

/**
 * Hook: load subscribers for the active tenant.
 */
export function useSubscribers() {
  const tenant = useAuthStore((s) => s.tenant);
  const setSubscribers = useTenantStore((s) => s.setSubscribers);

  return useApiWithStore(
    tenant ? () => api.listSubscribers(tenant.id).then((r) => r.subscribers) : null,
    setSubscribers,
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
    tenant ? () => api.listTransactions(tenant.id).then((r) => r.transactions) : null,
    setTransactions,
    [tenant?.id],
  );
}

/**
 * Hook: load sub-agents for the active tenant's domain.
 */
export function useSubAgents() {
  const tenant = useAuthStore((s) => s.tenant);
  const setSubAgents = useAgentStore((s) => s.setSubAgents);

  return useApiWithStore(
    tenant ? () => api.listSubAgents(tenant.domainId).then((r) => r.subAgents) : null,
    setSubAgents,
    [tenant?.domainId],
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
    tenant ? () => api.getAnalytics(tenant.id, tenant.domainId, period) : null,
    setAnalytics,
    [tenant?.id, tenant?.domainId, period],
  );
}
