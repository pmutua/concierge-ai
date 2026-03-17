import { CheckCircle2, XCircle, Loader2, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn, formatKES } from "@/lib/utils";

interface PaymentToolCardProps {
  subscriberName?: string;
  subscriberPhone?: string;
  amount?: number;
  currency?: string;
  type?: string;
  status?: string;
  mpesaRef?: string;
}

/** Rich card rendered when the agent invokes a payment-related tool */
export function PaymentToolCard({
  subscriberName,
  subscriberPhone,
  amount,
  currency = "KES",
  type,
  status,
  mpesaRef,
}: PaymentToolCardProps) {
  const statusColor =
    status === "completed"
      ? "text-success"
      : status === "failed"
        ? "text-error"
        : "text-warning";

  const StatusIcon =
    status === "completed"
      ? CheckCircle2
      : status === "failed"
        ? XCircle
        : Loader2;

  return (
    <div className="rounded-lg border border-border bg-card p-3 my-2 max-w-sm shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {type ?? "Payment"}
        </span>
        {status && (
          <Badge
            variant={
              status === "completed"
                ? "success"
                : status === "failed"
                  ? "destructive"
                  : "default"
            }
            className="capitalize text-xs"
          >
            <StatusIcon
              className={cn(
                "h-3 w-3 mr-1",
                statusColor,
                status === "pending" && "animate-spin",
              )}
            />
            {status}
          </Badge>
        )}
      </div>
      <div className="space-y-1">
        {subscriberName && (
          <p className="text-sm font-medium">{subscriberName}</p>
        )}
        {subscriberPhone && (
          <p className="text-xs text-muted-foreground">{subscriberPhone}</p>
        )}
        {amount != null && (
          <p className="text-lg font-semibold text-mpesa">
            {currency === "KES"
              ? formatKES(amount)
              : `${currency} ${amount.toLocaleString()}`}
          </p>
        )}
        {mpesaRef && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 font-mono">
            <ArrowRight className="h-3 w-3" />
            Ref: {mpesaRef}
          </p>
        )}
      </div>
    </div>
  );
}
