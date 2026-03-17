import { User, Phone, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface SubscriberToolCardProps {
  name?: string;
  phone?: string;
  status?: string;
  plan?: string;
  kycStatus?: string;
}

/** Rich card rendered when the agent looks up a subscriber */
export function SubscriberToolCard({
  name,
  phone,
  status,
  plan,
  kycStatus,
}: SubscriberToolCardProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 my-2 max-w-sm shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <div className="flex items-center justify-center h-8 w-8 rounded-full bg-primary/10">
          <User className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          {name && <p className="text-sm font-medium truncate">{name}</p>}
          {phone && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Phone className="h-3 w-3" />
              {phone}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {status && (
          <Badge
            variant={
              status === "active"
                ? "success"
                : status === "suspended"
                  ? "destructive"
                  : "default"
            }
            className="capitalize text-xs"
          >
            {status}
          </Badge>
        )}
        {plan && (
          <Badge variant="secondary" className="text-xs">
            {plan}
          </Badge>
        )}
        {kycStatus && (
          <Badge variant="outline" className="text-xs capitalize">
            <Shield className="h-3 w-3 mr-1" />
            KYC: {kycStatus}
          </Badge>
        )}
      </div>
    </div>
  );
}
