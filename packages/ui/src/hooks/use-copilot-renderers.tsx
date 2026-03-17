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
