// Reusable SSE hook — connects to event-bridge and emits classified events
import { useEffect, useRef, useState, useCallback } from "react";

export type SSEEventType = "booking" | "payment" | "message" | "alert";
export type ConnectionStatus = "disconnected" | "connecting" | "connected";

export interface SSEEvent {
  id: string;
  type: SSEEventType;
  title: string;
  description: string;
  timestamp: number;
  meta?: Record<string, unknown>;
}

const BRIDGE_URL = import.meta.env.VITE_EVENT_BRIDGE_URL ?? "";
const BRIDGE_TOKEN = import.meta.env.VITE_EVENT_BRIDGE_TOKEN ?? "";
const MAX_EVENTS = 100;

function classifyRawEvent(raw: Record<string, unknown>): SSEEvent | null {
  const type = (raw.type as string) ?? "";
  const agentName = (raw.agentName as string) ?? "System";
  const summary = (raw.summary as string) ?? "";
  const id = (raw.id as string) ?? crypto.randomUUID();
  const ts = raw.timestamp ? Date.parse(raw.timestamp as string) : Date.now();

  if (type.includes("payment") || type.includes("mpesa"))
    return { id, type: "payment", title: `${agentName}: Payment`, description: summary, timestamp: ts, meta: raw };
  if (type.includes("booking") || type.includes("reservation"))
    return { id, type: "booking", title: `${agentName}: Booking`, description: summary, timestamp: ts, meta: raw };
  if (type.includes("message") || type.includes("chat") || type.includes("streaming"))
    return { id, type: "message", title: `${agentName}: Message`, description: summary, timestamp: ts, meta: raw };
  if (type.includes("error") || type.includes("escalation"))
    return { id, type: "alert", title: `${agentName}: Alert`, description: summary, timestamp: ts, meta: raw };
  if (summary)
    return { id, type: "message", title: agentName, description: summary, timestamp: ts, meta: raw };
  return null;
}

/** Subscribe to real-time events from the event-bridge SSE endpoint. */
export function useSSE(opts?: { onEvent?: (event: SSEEvent) => void }) {
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [retryCount, setRetryCount] = useState(0);
  const esRef = useRef<EventSource | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onEventRef = useRef(opts?.onEvent);
  onEventRef.current = opts?.onEvent;

  useEffect(() => {
    // Skip SSE connection if no bridge URL configured
    if (!BRIDGE_URL) {
      setStatus("disconnected");
      return;
    }

    const url = BRIDGE_TOKEN
      ? `${BRIDGE_URL}/events?token=${encodeURIComponent(BRIDGE_TOKEN)}`
      : `${BRIDGE_URL}/events`;

    setStatus("connecting");

    try {
      const es = new EventSource(url);
      esRef.current = es;

      es.addEventListener("connected", () => setStatus("connected"));

      es.addEventListener("office-event", (e) => {
        try {
          const raw = JSON.parse((e as MessageEvent).data);
          const activity = classifyRawEvent(raw);
          if (activity) {
            setEvents((prev) => [activity, ...prev].slice(0, MAX_EVENTS));
            onEventRef.current?.(activity);
          }
        } catch { /* ignore parse errors */ }
      });

      es.onerror = () => {
        setStatus("disconnected");
        es.close();
        esRef.current = null;
        // Auto-reconnect with exponential backoff (max 30s)
        const delay = Math.min(5000 * Math.pow(2, retryCount), 30000);
        reconnectRef.current = setTimeout(() => setRetryCount((c) => c + 1), delay);
      };
    } catch {
      setStatus("disconnected");
    }

    return () => {
      esRef.current?.close();
      esRef.current = null;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
    };
  }, [retryCount]);

  const clear = useCallback(() => setEvents([]), []);
  return { events, status, clear };
}
