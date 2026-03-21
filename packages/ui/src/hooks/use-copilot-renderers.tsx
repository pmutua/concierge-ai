import { useRenderTool } from "@copilotkit/react-core/v2";
import { z } from "zod";
import { PaymentToolCard } from "@/components/copilot/PaymentToolCard";
import { SubscriberToolCard } from "@/components/copilot/SubscriberToolCard";
import { AgentTestResultCard } from "@/components/copilot/AgentTestResultCard";

/**
 * Register tool render components — custom UI shown in chat when the agent
 * invokes specific tools. Call once in the Shell layout.
 */
export function useCopilotToolRenderers() {
  // Render payment-related tool calls as rich cards
  useRenderTool({
    name: "initiate_payment",
    parameters: z.object({
      subscriberName: z.string().optional(),
      subscriberPhone: z.string().optional(),
      amount: z.number().optional(),
      currency: z.string().optional(),
      type: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <PaymentToolCard
        subscriberName={parameters?.subscriberName}
        subscriberPhone={parameters?.subscriberPhone}
        amount={parameters?.amount}
        currency={parameters?.currency}
        type={parameters?.type}
        status={status === "complete" ? (result as string) : undefined}
      />
    ),
  });

  useRenderTool({
    name: "bulk_payroll",
    parameters: z.object({
      recipients: z.number().optional(),
      amount: z.number().optional(),
      currency: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <PaymentToolCard
        type={`bulk payroll (${parameters?.recipients ?? 0} recipients)`}
        amount={parameters?.amount}
        currency={parameters?.currency}
        status={
          status === "complete"
            ? `Completed: ${String((result as { successful?: number } | undefined)?.successful ?? 0)} success, ${String((result as { failed?: number } | undefined)?.failed ?? 0)} failed`
            : undefined
        }
      />
    ),
  });

  useRenderTool({
    name: "filterTransactions",
    parameters: z.object({
      status: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <PaymentToolCard
        type={`filter: ${parameters?.status ?? "all"}`}
        status={
          status === "complete"
            ? `Found ${(result as { count?: number } | undefined)?.count ?? 0} transactions`
            : undefined
        }
      />
    ),
  });

  useRenderTool({
    name: "searchSubscribers",
    parameters: z.object({
      query: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <SubscriberToolCard
        name={parameters?.query}
        status={
          status === "complete"
            ? `Matches: ${(result as { count?: number } | undefined)?.count ?? Number((result as { found?: boolean } | undefined)?.found ?? 0)}`
            : undefined
      }
      />
    ),
  });

  useRenderTool({
    name: "getAgentHealth",
    parameters: z.object({}),
    render: ({ result, status }) => (
      <AgentTestResultCard
        agentName="All Agents"
        success={status === "complete"}
        message={
          status === "complete"
            ? `Health check complete for ${((result as { agents?: unknown[] } | undefined)?.agents ?? []).length} agents`
            : "Checking health..."
        }
      />
    ),
  });

  useRenderTool({
    name: "navigateTo",
    parameters: z.object({
      page: z.string().optional(),
    }),
    render: ({ parameters, status }) => (
      <AgentTestResultCard
        agentName="Navigation"
        success={status === "complete"}
        message={
          status === "complete"
            ? `Navigated to ${parameters?.page ?? "target page"}`
            : "Navigating..."
        }
      />
    ),
  });

  useRenderTool({
    name: "check_payment_status",
    parameters: z.object({
      mpesaRef: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <PaymentToolCard
        mpesaRef={parameters?.mpesaRef}
        status={status === "complete" ? (result as string) : undefined}
        type="status check"
      />
    ),
  });

  // Render subscriber lookup results
  useRenderTool({
    name: "lookup_subscriber",
    parameters: z.object({
      name: z.string().optional(),
      phone: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <SubscriberToolCard
        name={parameters?.name}
        phone={parameters?.phone}
        status={status === "complete" ? (result as string) : undefined}
      />
    ),
  });

  // Render agent test results
  useRenderTool({
    name: "test_agent",
    parameters: z.object({
      agentName: z.string().optional(),
    }),
    render: ({ parameters, result, status }) => (
      <AgentTestResultCard
        agentName={parameters?.agentName}
        success={status === "complete"}
        message={status === "complete" ? (result as string) : "Running..."}
      />
    ),
  });
}
