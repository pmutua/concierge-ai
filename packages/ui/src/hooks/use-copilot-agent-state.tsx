import { useAgent } from "@copilotkit/react-core/v2";
import { useEffect } from "react";
import { useAgentStore } from "@/stores/agents";
import type { ActivityEvent, ActivityEventType } from "@/lib/types";

/**
 * Bridge AG-UI agent state to the existing Zustand agent store.
 * Subscribes to AG-UI events and pushes them into the ActivityStream.
 * Call once in the Shell layout.
 */
export function useCopilotAgentState() {
  const { agent } = useAgent({ agentId: "orchestrator" });
  const prependActivity = useAgentStore((s) => s.prependActivity);

  useEffect(() => {
    if (!agent) return;

    const subscription = agent.subscribe({
      // Tool calls → activity stream events
      onToolCallEndEvent({ toolCallName, toolCallArgs }) {
        const event = toolCallToActivityEvent(toolCallName, toolCallArgs);
        if (event) {
          prependActivity(event);
        }
      },

      // Agent errors → activity stream
      onRunErrorEvent({ event }) {
        prependActivity({
          id: crypto.randomUUID(),
          type: "system:alert",
          title: "Agent Error",
          description: typeof event === "object" && event !== null && "error" in event
            ? String((event as Record<string, unknown>).error)
            : "An agent error occurred",
          timestamp: Date.now(),
          metadata: {},
        });
      },
    });

    return () => subscription.unsubscribe();
  }, [agent, prependActivity]);

  return { agent };
}

/** Map an AG-UI tool call to our ActivityEvent type */
function toolCallToActivityEvent(
  toolName: string,
  args: unknown,
): ActivityEvent | null {
  const id = crypto.randomUUID();
  const timestamp = Date.now();
  const metadata = (typeof args === "object" && args !== null ? args : {}) as Record<string, unknown>;

  const mapping: Record<string, { type: ActivityEventType; title: string }> = {
    initiate_payment: { type: "payment:collected", title: "Payment Initiated" },
    check_payment_status: { type: "payment:collected", title: "Payment Status Checked" },
    lookup_subscriber: { type: "subscriber:onboarded", title: "Subscriber Lookup" },
    test_agent: { type: "agent:decision", title: "Agent Test Run" },
    navigateTo: { type: "agent:decision", title: "Navigation" },
    searchSubscribers: { type: "agent:decision", title: "Subscriber Search" },
    filterTransactions: { type: "agent:decision", title: "Transaction Filter" },
    getAgentHealth: { type: "agent:decision", title: "Health Check" },
  };

  const entry = mapping[toolName];
  if (!entry) return null;

  return {
    id,
    type: entry.type,
    title: entry.title,
    description: `Agent invoked ${toolName}`,
    timestamp,
    metadata,
  };
}
