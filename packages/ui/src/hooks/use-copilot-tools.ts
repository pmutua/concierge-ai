import { useNavigate, useLocation } from "react-router-dom";
import { z } from "zod";
import { useFrontendTool } from "@copilotkit/react-core/v2";
import { useTenantStore } from "@/stores/tenant";
import { useAgentStore } from "@/stores/agents";
import { useAuthStore } from "@/stores/auth";

/**
 * Register global frontend tools that the AI agent can invoke.
 * Call this once in the Shell layout so tools are available on every page.
 */
export function useGlobalFrontendTools() {
  const navigate = useNavigate();
  const location = useLocation();
  const tenant = useAuthStore((s) => s.tenant);
  const subscribers = useTenantStore((s) => s.subscribers);
  const transactions = useTenantStore((s) => s.transactions);
  const agents = useAgentStore((s) => s.agents);

  // Navigation tool — agent can route the user to any page
  useFrontendTool({
    name: "navigateTo",
    description:
      "Navigate the user to a page in the admin dashboard. Available pages: dashboard, agents, subscribers, payments, analytics, channels, team, billing, marketplace, settings.",
    parameters: z.object({
      page: z
        .enum([
          "dashboard",
          "agents",
          "subscribers",
          "payments",
          "analytics",
          "channels",
          "team",
          "billing",
          "marketplace",
          "settings",
        ])
        .describe("The page to navigate to"),
    }),
    handler: async ({ page }) => {
      const path = `/${page}`;
      if (location.pathname !== path) {
        navigate(path);
      }
      return `Navigated to ${page}`;
    },
  });

  // Get current page context — agent can see where the user is
  useFrontendTool({
    name: "getCurrentContext",
    description:
      "Get the current page the user is viewing, the active tenant, and summary counts for subscribers, transactions, and agents.",
    parameters: z.object({}),
    handler: async () => {
      return {
        currentPage: location.pathname,
        tenant: tenant
          ? { id: tenant.id, name: tenant.name, plan: tenant.plan, domain: tenant.domainId }
          : null,
        counts: {
          subscribers: subscribers.length,
          transactions: transactions.length,
          agents: agents.length,
        },
      };
    },
  });

  // Search subscribers — agent can look up subscriber info
  useFrontendTool({
    name: "searchSubscribers",
    description:
      "Search the loaded subscribers by name or phone number. Returns matching subscribers.",
    parameters: z.object({
      query: z.string().describe("Name or phone number to search for"),
    }),
    handler: async ({ query }) => {
      const q = query.toLowerCase();
      const matches = subscribers.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.email?.toLowerCase().includes(q),
      );
      return {
        count: matches.length,
        subscribers: matches.slice(0, 10).map((s) => ({
          id: s.id,
          name: s.name,
          phone: s.phone,
          status: s.status,
          plan: s.planTier,
        })),
      };
    },
  });

  // Filter transactions — agent can search payment records
  useFrontendTool({
    name: "filterTransactions",
    description:
      "Filter loaded transactions by status. Returns matching transactions.",
    parameters: z.object({
      status: z
        .enum(["initiated", "pending", "completed", "failed", "cancelled"])
        .optional()
        .describe("Filter by transaction status"),
    }),
    handler: async ({ status }) => {
      const filtered = status
        ? transactions.filter((t) => t.status === status)
        : transactions;
      return {
        count: filtered.length,
        totalAmount: filtered.reduce((sum, t) => sum + t.amount, 0),
        transactions: filtered.slice(0, 10).map((t) => ({
          id: t.id,
          subscriberName: t.subscriberName,
          amount: t.amount,
          currency: t.currency,
          status: t.status,
          type: t.type,
          createdAt: t.createdAt,
        })),
      };
    },
  });

  // Show agent statuses — agent reports on its own health
  useFrontendTool({
    name: "getAgentHealth",
    description:
      "Get the health status and metrics for all registered AI agents in the platform.",
    parameters: z.object({}),
    handler: async () => {
      return {
        agents: agents.map((a) => ({
          name: a.name,
          status: a.status,
          uptime: a.uptime,
          accuracy: a.accuracy,
          messagesThisMonth: a.messagesMonth,
          avgResponseTime: a.avgResponseTime,
        })),
      };
    },
  });
}
