import { useCopilotChatHeadless_c } from "@copilotkit/react-core";
import { useAuthStore } from "@/stores/auth";
import { useTenantStore } from "@/stores/tenant";
import { useAgentStore } from "@/stores/agents";
import { useLocation } from "react-router-dom";
import { useCallback } from "react";

/**
 * Programmatic control — trigger agent runs from UI buttons.
 * Uses the headless chat hook to send messages as the user.
 */
export function useCopilotActions() {
  const { sendMessage } = useCopilotChatHeadless_c();
  const tenant = useAuthStore((s) => s.tenant);
  const stats = useTenantStore((s) => s.stats);
  const agents = useAgentStore((s) => s.agents);
  const location = useLocation();

  const send = useCallback(
    (content: string) =>
      sendMessage({ id: crypto.randomUUID(), role: "user", content }),
    [sendMessage],
  );

  /** Generate a morning briefing based on current dashboard data */
  const runMorningBrief = useCallback(() => {
    const context = [
      tenant ? `Tenant: ${tenant.name} (${tenant.plan} plan, ${tenant.domainId} domain)` : "",
      stats
        ? `Today: ${stats.todayPaymentCount} payments, KES ${stats.todayPaymentVolume.toLocaleString()} volume, ${stats.activeSubscribers} active subscribers, ${stats.paymentSuccessRate}% success rate`
        : "",
      `${agents.length} agents registered`,
    ]
      .filter(Boolean)
      .join(". ");

    send(
      `Generate a concise morning briefing for my business. ${context}. Highlight key metrics, trends, and any issues that need attention.`,
    );
  }, [send, tenant, stats, agents]);

  /** Test the current agent configuration */
  const runAgentTest = useCallback(
    (agentName?: string) => {
      send(
        agentName
          ? `Test the "${agentName}" agent by simulating a subscriber interaction. Report the results.`
          : `List all available agents and their current health status.`,
      );
    },
    [send],
  );

  /** Analyze the current page's data */
  const runAnalyzeCurrentPage = useCallback(() => {
    const page = location.pathname.replace("/", "") || "dashboard";
    send(
      `Analyze the data on the current ${page} page. Provide insights and recommendations.`,
    );
  }, [send, location.pathname]);

  /** Retry failed payments */
  const runRetryPayments = useCallback(() => {
    send(
      `Show all failed payments for today and suggest which ones should be retried.`,
    );
  }, [send]);

  return {
    runMorningBrief,
    runAgentTest,
    runAnalyzeCurrentPage,
    runRetryPayments,
  };
}
