import { AlertTriangle, CheckCircle2, XCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatKES } from "@/lib/utils";

interface ApprovalCardProps {
  /** What the agent is requesting approval for */
  title: string;
  description?: string;
  /** Payment amount (if applicable) */
  amount?: number;
  /** Number of affected subscribers */
  subscriberCount?: number;
  /** Risk level */
  risk?: "low" | "medium" | "high";
  /** Callback when user approves */
  onApprove: () => void;
  /** Callback when user rejects */
  onReject: () => void;
}

/** HITL approval card — agent pauses execution for human confirmation */
export function ApprovalCard({
  title,
  description,
  amount,
  subscriberCount,
  risk = "medium",
  onApprove,
  onReject,
}: ApprovalCardProps) {
  const RiskIcon =
    risk === "high" ? ShieldAlert : risk === "medium" ? AlertTriangle : CheckCircle2;

  const riskColor =
    risk === "high"
      ? "text-error bg-error/10"
      : risk === "medium"
        ? "text-warning bg-warning/10"
        : "text-success bg-success/10";

  const borderTone = risk === "high" ? "border-error" : risk === "low" ? "border-success" : "border-warning";

  return (
    <div className={`rounded-lg border-2 ${borderTone} bg-card p-4 my-2 max-w-sm space-y-3 shadow-sm`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className={`flex items-center justify-center h-8 w-8 rounded-full shrink-0 ${riskColor}`}>
          <RiskIcon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {description && (
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          )}
        </div>
      </div>

      {/* Details */}
      {(amount != null || subscriberCount != null) && (
        <div className="flex items-center gap-4 text-xs bg-muted/50 rounded-md px-3 py-2">
          {amount != null && (
            <span className="font-medium">{formatKES(amount)}</span>
          )}
          {subscriberCount != null && (
            <span>{subscriberCount} subscriber{subscriberCount !== 1 ? "s" : ""}</span>
          )}
          <span className={`capitalize ml-auto ${riskColor.split(" ")[0]}`}>
            {risk} risk
          </span>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="default" onClick={onApprove} className="flex-1">
          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
          Approve
        </Button>
        <Button size="sm" variant="outline" onClick={onReject} className="flex-1">
          <XCircle className="h-3.5 w-3.5 mr-1" />
          Reject
        </Button>
      </div>
    </div>
  );
}
