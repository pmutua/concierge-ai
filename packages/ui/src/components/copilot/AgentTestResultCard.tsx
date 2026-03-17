import { CheckCircle2, XCircle, Bot, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface AgentTestResultCardProps {
  agentName?: string;
  success?: boolean;
  message?: string;
  responseTimeMs?: number;
  stepsCompleted?: number;
  totalSteps?: number;
}

/** Card rendered when the agent completes a test run */
export function AgentTestResultCard({
  agentName,
  success,
  message,
  responseTimeMs,
  stepsCompleted,
  totalSteps,
}: AgentTestResultCardProps) {
  const isRunning = success === undefined;

  return (
    <div className="rounded-lg border border-border bg-card p-3 my-2 max-w-sm shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">{agentName ?? "Agent Test"}</span>
        </div>
        <Badge
          variant={isRunning ? "default" : success ? "success" : "destructive"}
          className="text-xs"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              Running
            </>
          ) : success ? (
            <>
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Passed
            </>
          ) : (
            <>
              <XCircle className="h-3 w-3 mr-1" />
              Failed
            </>
          )}
        </Badge>
      </div>

      {message && <p className="text-xs text-muted-foreground mb-2">{message}</p>}

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        {responseTimeMs != null && <span>{responseTimeMs}ms</span>}
        {stepsCompleted != null && totalSteps != null && (
          <span>
            {stepsCompleted}/{totalSteps} steps
          </span>
        )}
      </div>

      {stepsCompleted != null && totalSteps != null && totalSteps > 0 && (
        <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              success === false ? "bg-error" : "bg-primary",
            )}
            style={{ width: `${(stepsCompleted / totalSteps) * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}
