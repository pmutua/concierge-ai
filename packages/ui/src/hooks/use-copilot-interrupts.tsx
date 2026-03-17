import { useInterrupt } from "@copilotkit/react-core/v2";
import { ApprovalCard } from "@/components/copilot/ApprovalCard";

/**
 * Human-in-the-Loop interrupt handler.
 * When the backend agent calls `interrupt()`, this hook renders an approval card
 * in the chat and waits for the user to approve or reject.
 * Call once in the Shell layout.
 */
export function useCopilotInterrupts() {
  // Payment approval interrupts
  useInterrupt({
    enabled: (event) => event.value?.type === "payment_approval",
    render: ({ event, resolve }) => (
      <ApprovalCard
        title={event.value?.title ?? "Payment Approval Required"}
        description={event.value?.description}
        amount={event.value?.amount}
        subscriberCount={event.value?.subscriberCount}
        risk={event.value?.risk ?? "medium"}
        onApprove={() => resolve({ approved: true })}
        onReject={() => resolve({ approved: false, reason: "rejected_by_user" })}
      />
    ),
  });

  // Bulk operation approval
  useInterrupt({
    enabled: (event) => event.value?.type === "bulk_operation",
    render: ({ event, resolve }) => (
      <ApprovalCard
        title={event.value?.title ?? "Bulk Operation Confirmation"}
        description={event.value?.description}
        subscriberCount={event.value?.count}
        risk={event.value?.risk ?? "high"}
        onApprove={() => resolve({ approved: true })}
        onReject={() => resolve({ approved: false, reason: "rejected_by_user" })}
      />
    ),
  });

  // Generic approval fallback
  useInterrupt({
    enabled: (event) =>
      !event.value?.type || !["payment_approval", "bulk_operation"].includes(event.value.type),
    render: ({ event, resolve }) => (
      <ApprovalCard
        title={typeof event.value === "string" ? event.value : (event.value?.title ?? "Confirmation Required")}
        description={typeof event.value === "object" ? event.value?.description : undefined}
        risk="low"
        onApprove={() => resolve({ approved: true })}
        onReject={() => resolve({ approved: false })}
      />
    ),
  });
}
