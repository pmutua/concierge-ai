// =============================================================================
// Live Activity Feed — Real-time booking/payment/message events from worker
// =============================================================================

import { Bell, CreditCard, MessageSquare, BedDouble, AlertTriangle, Wifi, WifiOff } from "lucide-react";
import { useSSE, type SSEEvent } from "@/hooks/use-sse";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type ActivityEvent = SSEEvent;

// ---------------------------------------------------------------------------
// Event icon/color mapping
// ---------------------------------------------------------------------------
const EVENT_CONFIG: Record<ActivityEvent["type"], { icon: typeof Bell; color: string; bg: string }> = {
  booking: { icon: BedDouble, color: "text-blue-600", bg: "bg-blue-50" },
  payment: { icon: CreditCard, color: "text-green-600", bg: "bg-green-50" },
  message: { icon: MessageSquare, color: "text-purple-600", bg: "bg-purple-50" },
  alert: { icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-50" },
};

// ---------------------------------------------------------------------------
// Hook: SSE connection to event-bridge (now uses shared hook)
// ---------------------------------------------------------------------------
function useActivityFeed() {
  const { events, status } = useSSE();
  return { events, status };
}

// ---------------------------------------------------------------------------
// Activity Card
// ---------------------------------------------------------------------------
function ActivityCard({ event }: { event: ActivityEvent }) {
  const config = EVENT_CONFIG[event.type];
  const Icon = config.icon;
  const timeAgo = formatTimeAgo(event.timestamp);

  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:bg-accent/30">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${config.bg}`}>
        <Icon className={`h-4 w-4 ${config.color}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium truncate">{event.title}</span>
          <span className="text-xs text-muted-foreground whitespace-nowrap">{timeAgo}</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{event.description}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Time formatting
// ---------------------------------------------------------------------------
function formatTimeAgo(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString();
}

// ---------------------------------------------------------------------------
// Live Activity Page
// ---------------------------------------------------------------------------
export default function LiveActivity() {
  const { events, status } = useActivityFeed();

  const bookingCount = events.filter((e) => e.type === "booking").length;
  const paymentCount = events.filter((e) => e.type === "payment").length;
  const messageCount = events.filter((e) => e.type === "message").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Live Activity</h1>
          <p className="text-sm text-muted-foreground">
            Real-time events from your hotel
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {status === "connected" ? (
            <Wifi className="h-3.5 w-3.5 text-green-500" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-red-400" />
          )}
          <span className="text-muted-foreground capitalize">{status}</span>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border bg-card p-3 text-center">
          <div className="text-lg font-semibold text-blue-600">{bookingCount}</div>
          <div className="text-xs text-muted-foreground">Bookings</div>
        </div>
        <div className="rounded-lg border bg-card p-3 text-center">
          <div className="text-lg font-semibold text-green-600">{paymentCount}</div>
          <div className="text-xs text-muted-foreground">Payments</div>
        </div>
        <div className="rounded-lg border bg-card p-3 text-center">
          <div className="text-lg font-semibold text-purple-600">{messageCount}</div>
          <div className="text-xs text-muted-foreground">Messages</div>
        </div>
      </div>

      {/* Feed */}
      <div className="space-y-2">
        {events.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center">
            <Bell className="mx-auto h-8 w-8 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">
              {status === "connected"
                ? "Waiting for activity... Events will appear here in real-time."
                : "Connecting to event stream..."}
            </p>
          </div>
        ) : (
          events.map((event) => <ActivityCard key={event.id} event={event} />)
        )}
      </div>
    </div>
  );
}
