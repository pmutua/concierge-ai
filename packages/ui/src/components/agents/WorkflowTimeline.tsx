import { CheckCircle2, Circle, Loader2, XCircle, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Workflow, WorkflowStep } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

interface WorkflowTimelineProps {
  workflow: Workflow;
  className?: string;
}

/**
 * Workflow Timeline — step-by-step visualization of a running or completed workflow.
 * Implements P2 (Progressive Observability) and P4 (Interruptible Autonomy).
 * Each step shows status, duration, and optional result/error details.
 */
export function WorkflowTimeline({ workflow, className }: WorkflowTimelineProps) {
  const statusBadge =
    workflow.status === "completed"
      ? "success"
      : workflow.status === "running"
        ? "default"
        : workflow.status === "awaiting_input"
          ? "warning"
          : "destructive";

  return (
    <div className={cn("space-y-4", className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-medium">{workflow.subAgentName}</h4>
          <p className="text-xs text-muted-foreground">
            {workflow.subscriberName}
          </p>
        </div>
        <Badge variant={statusBadge} className="capitalize">
          {workflow.status.replace("_", " ")}
        </Badge>
      </div>

      {/* Timeline steps */}
      <ol className="relative border-l border-border ml-3 space-y-0">
        {workflow.steps.map((step, i) => (
          <StepItem key={step.id} step={step} isLast={i === workflow.steps.length - 1} />
        ))}
      </ol>

      {/* Duration / cost summary */}
      {(workflow.duration != null || workflow.cost != null) && (
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1 border-t border-border">
          {workflow.duration != null && (
            <span>Duration: {(workflow.duration / 1000).toFixed(1)}s</span>
          )}
          {workflow.cost != null && (
            <span>Cost: {workflow.cost} credits</span>
          )}
        </div>
      )}
    </div>
  );
}

function StepItem({ step, isLast }: { step: WorkflowStep; isLast: boolean }) {
  return (
    <li className={cn("relative pl-6", !isLast && "pb-4")}>
      {/* Dot */}
      <span className="absolute -left-[7px] top-1">
        <StepIcon status={step.status} />
      </span>

      {/* Content */}
      <div>
        <p className="text-sm font-medium">{step.label}</p>
        {step.result && (
          <p className="text-xs text-muted-foreground mt-0.5">{step.result}</p>
        )}
        {step.duration != null && (
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {step.duration}ms
          </p>
        )}
      </div>
    </li>
  );
}

function StepIcon({ status }: { status: WorkflowStep["status"] }) {
  switch (status) {
    case "completed":
      return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
    case "running":
      return <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />;
    case "error":
      return <XCircle className="h-3.5 w-3.5 text-error" />;
    case "skipped":
      return <SkipForward className="h-3.5 w-3.5 text-muted-foreground" />;
    default:
      return <Circle className="h-3.5 w-3.5 text-muted-foreground" />;
  }
}
