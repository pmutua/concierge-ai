import {
  CreditCard,
  UserPlus,
  AlertTriangle,
  Bot,
  Cog,
  ArrowUpRight,
  XCircle,
  CheckCircle2,
  Bell,
} from "lucide-react";
import { cn, timeAgo, formatKES } from "@/lib/utils";
import type { ActivityEvent, ActivityEventType } from "@/lib/types";

// ---------------------------------------------------------------------------
// Event → icon + color mapping (Agentic UX: P2 Progressive Observability)
// ---------------------------------------------------------------------------

const eventMeta: Record<
  ActivityEventType,
  { icon: React.FC<{ className?: string }>; color: string; bgColor: string }
> = {
  "payment:collected": { icon: CheckCircle2, color: "text-mpesa", bgColor: "bg-mpesa/10" },
  "payment:failed": { icon: XCircle, color: "text-error", bgColor: "bg-error/10" },
  "subscriber:onboarded": { icon: UserPlus, color: "text-primary", bgColor: "bg-primary/10" },
  "workflow:started": { icon: Cog, color: "text-info", bgColor: "bg-info/10" },
  "workflow:completed": { icon: CheckCircle2, color: "text-success", bgColor: "bg-success/10" },
  "workflow:error": { icon: AlertTriangle, color: "text-error", bgColor: "bg-error/10" },
  "agent:decision": { icon: Bot, color: "text-primary", bgColor: "bg-primary/10" },
  "agent:escalation": { icon: ArrowUpRight, color: "text-warning", bgColor: "bg-warning/10" },
  "system:alert": { icon: Bell, color: "text-warning", bgColor: "bg-warning/10" },
};

// ---------------------------------------------------------------------------
// Activity Stream Component
// ---------------------------------------------------------------------------

interface ActivityStreamProps {
  events: ActivityEvent[];
  className?: string;
  maxVisible?: number;
}

/**
 * Real-time activity feed — the hero component of the agentic dashboard.
 * Implements P1 (Agent-First Screen-Second) and P3 (Trust Through Transparency).
 * Shows what agents are doing NOW, with event type icons, timestamps, and details.
 */
export function ActivityStream({ events, className, maxVisible = 20 }: ActivityStreamProps) {
  const visible = events.slice(0, maxVisible);

  if (visible.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center py-12 text-muted-foreground", className)}>
        <Bot className="h-10 w-10 mb-3 opacity-50" />
        <p className="text-sm">No activity yet — agents are standing by</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1 scrollbar-thin overflow-y-auto", className)}>
      {visible.map((event) => (
        <ActivityRow key={event.id} event={event} />
      ))}
    </div>
  );
}

function ActivityRow({ event }: { event: ActivityEvent }) {
  const meta = eventMeta[event.type] ?? eventMeta["system:alert"];
  const Icon = meta.icon;

  return (
    <div className="flex items-start gap-3 rounded-md px-3 py-2.5 hover:bg-muted/50 transition-colors group">
      {/* Icon */}
      <div className={cn("flex items-center justify-center h-8 w-8 rounded-full shrink-0", meta.bgColor)}>
        <Icon className={cn("h-4 w-4", meta.color)} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium truncate">{event.title}</p>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {timeAgo(event.timestamp)}
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate">{event.description}</p>

        {/* Contextual metadata — show payment amount, subscriber, channel */}
        <div className="flex items-center gap-2 mt-1">
          {event.subscriberName && (
            <span className="text-[11px] text-muted-foreground">
              {event.subscriberName}
            </span>
          )}
          {event.channelType && (
            <span className="text-[11px] bg-muted rounded px-1.5 py-0.5 uppercase">
              {event.channelType}
            </span>
          )}
          {event.type.startsWith("payment:") && typeof event.metadata?.amount === "number" && (
            <span className={cn("text-[11px] font-medium", meta.color)}>
              {formatKES(event.metadata.amount as number)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
