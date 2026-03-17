import { Coins, AlertTriangle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface CostAwarenessBarProps {
  creditUsed: number;
  creditLimit: number;
  className?: string;
}

/**
 * Cost Awareness Bar — shows credit usage relative to plan limit.
 * Implements P6 (Cost-Aware Operations) from our agentic design principles.
 * Color shifts from green → yellow → red as usage approaches the limit.
 */
export function CostAwarenessBar({
  creditUsed,
  creditLimit,
  className,
}: CostAwarenessBarProps) {
  const percentage = creditLimit > 0 ? Math.min((creditUsed / creditLimit) * 100, 100) : 0;
  const remaining = Math.max(creditLimit - creditUsed, 0);

  const level: "safe" | "warning" | "critical" =
    percentage >= 90 ? "critical" : percentage >= 70 ? "warning" : "safe";

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Coins className="h-4 w-4 text-muted-foreground" />
          <span>AI Credits</span>
        </div>
        <span
          className={cn(
            "text-xs font-medium",
            level === "critical"
              ? "text-error"
              : level === "warning"
                ? "text-warning"
                : "text-muted-foreground",
          )}
        >
          {creditUsed.toLocaleString()} / {creditLimit.toLocaleString()}
        </span>
      </div>

      <Progress
        value={percentage}
        className={cn(
          "h-2.5",
          level === "critical" && "[&>div]:bg-error",
          level === "warning" && "[&>div]:bg-warning",
        )}
      />

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{remaining.toLocaleString()} credits remaining</span>
        <span>{percentage.toFixed(0)}% used</span>
      </div>

      {level === "critical" && (
        <div className="flex items-center gap-2 text-xs text-error bg-error/10 rounded-md px-3 py-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Credit limit almost reached — consider upgrading your plan</span>
        </div>
      )}
    </div>
  );
}
