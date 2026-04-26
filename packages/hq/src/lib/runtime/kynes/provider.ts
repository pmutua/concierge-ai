// =============================================================================
// Kynes MAP Runtime Provider
//
// Connects to the Kynes Event Bridge Worker via SSE and translates
// office events into runtime events that drive the 3D office.
//
// This is a read-only provider — it visualizes Kynes MAP platform
// activity but does not send commands back to the workers.
// =============================================================================

import type {
  EventFrame,
  GatewayConnectOptions,
  GatewayGapInfo,
  GatewayStatus,
} from "@/lib/gateway/GatewayClient";
import type { GatewayClient } from "@/lib/gateway/GatewayClient";
import type {
  RuntimeCapability,
  RuntimeEvent,
  RuntimeProvider,
  RuntimeProviderId,
  RuntimeProviderMetadata,
} from "@/lib/runtime/types";

// ---------------------------------------------------------------------------
// Event types from the Kynes Event Bridge
// ---------------------------------------------------------------------------
type KynesOfficeEvent = {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  type: string;
  destination: string;
  animation: string;
  summary: string;
  action: string;
  tenantId: string | null;
  meta: Record<string, unknown>;
};

type KynesAgent = {
  id: string;
  name: string;
  workspace: string;
  identity: { name: string; emoji: string };
  role: string;
  department: string;
  desk: string;
};

// ---------------------------------------------------------------------------
// Capabilities
// ---------------------------------------------------------------------------
const KYNES_CAPABILITIES: ReadonlySet<RuntimeCapability> = new Set([
  "agents",
  "sessions",
  "streaming",
  "runtime-agent-events",
]);

// ---------------------------------------------------------------------------
// Static agent roster — matches kynesFloor.ts desk assignments
// ---------------------------------------------------------------------------
const KYNES_STATIC_AGENTS: KynesAgent[] = [
  { id: "aria",     name: "Aria",     workspace: "leadership",  identity: { name: "Aria",     emoji: "👑" }, role: "CEO",              department: "leadership",  desk: "ceo-desk" },
  { id: "nova",     name: "Nova",     workspace: "leadership",  identity: { name: "Nova",     emoji: "⭐" }, role: "COO",              department: "leadership",  desk: "coo-desk" },
  { id: "sage",     name: "Sage",     workspace: "engineering", identity: { name: "Sage",     emoji: "🧠" }, role: "CTO",              department: "engineering", desk: "eng-1" },
  { id: "kael",     name: "Kael",     workspace: "engineering", identity: { name: "Kael",     emoji: "💻" }, role: "Developer",        department: "engineering", desk: "eng-2" },
  { id: "lyra",     name: "Lyra",     workspace: "engineering", identity: { name: "Lyra",     emoji: "🔬" }, role: "QA",               department: "engineering", desk: "eng-3" },
  { id: "axel",     name: "Axel",     workspace: "engineering", identity: { name: "Axel",     emoji: "⚡" }, role: "DevOps",           department: "engineering", desk: "eng-4" },
  { id: "zara",     name: "Zara",     workspace: "operations",  identity: { name: "Zara",     emoji: "📡" }, role: "Channels",         department: "operations",  desk: "ops-1" },
  { id: "naia",     name: "Naia",     workspace: "operations",  identity: { name: "Naia",     emoji: "🎧" }, role: "Concierge",        department: "operations",  desk: "ops-2" },
  { id: "orion",    name: "Orion",    workspace: "operations",  identity: { name: "Orion",    emoji: "🏗️" }, role: "Infrastructure",   department: "operations",  desk: "ops-3" },
  { id: "cleo",     name: "Cleo",     workspace: "operations",  identity: { name: "Cleo",     emoji: "🛡️" }, role: "Security",         department: "operations",  desk: "ops-4" },
  { id: "atlas",    name: "Atlas",    workspace: "growth",      identity: { name: "Atlas",    emoji: "📈" }, role: "Growth",           department: "growth",      desk: "growth-1" },
  { id: "iris",     name: "Iris",     workspace: "growth",      identity: { name: "Iris",     emoji: "💎" }, role: "Customer Success", department: "growth",      desk: "growth-2" },
  { id: "dex",      name: "Dex",      workspace: "growth",      identity: { name: "Dex",      emoji: "📊" }, role: "Analytics",        department: "growth",      desk: "growth-3" },
  { id: "lango",    name: "Lango",    workspace: "finance",     identity: { name: "Lango",    emoji: "💰" }, role: "Payments",         department: "finance",     desk: "money-1" },
  { id: "vera",     name: "Vera",     workspace: "finance",     identity: { name: "Vera",     emoji: "🧮" }, role: "Billing",          department: "finance",     desk: "money-2" },
  { id: "mira",     name: "Mira",     workspace: "domain",      identity: { name: "Mira",     emoji: "📚" }, role: "Knowledge",        department: "domain",      desk: "domain-1" },
  { id: "terra",    name: "Terra",    workspace: "domain",      identity: { name: "Terra",    emoji: "🏠" }, role: "Property",         department: "domain",      desk: "domain-2" },
  { id: "remy",     name: "Remy",     workspace: "domain",      identity: { name: "Remy",     emoji: "🛒" }, role: "Commerce",         department: "domain",      desk: "domain-3" },
];

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------
export class KynesRuntimeProvider implements RuntimeProvider {
  readonly id: RuntimeProviderId = "custom";
  readonly label = "Kynes MAP";
  readonly capabilities = KYNES_CAPABILITIES;
  readonly client: GatewayClient;
  readonly metadata: RuntimeProviderMetadata;

  private eventSource: EventSource | null = null;
  private statusHandlers = new Set<(status: GatewayStatus) => void>();
  private eventHandlers = new Set<(event: EventFrame) => void>();
  private runtimeEventHandlers = new Set<(event: RuntimeEvent) => void>();
  private gapHandlers = new Set<(info: GatewayGapInfo) => void>();
  private agents = new Map<string, KynesAgent>();
  private bridgeUrl: string;
  private bridgeToken: string;

  constructor(client: GatewayClient, bridgeUrl: string, bridgeToken?: string) {
    this.client = client;
    this.bridgeUrl = bridgeUrl.replace(/\/+$/, "");
    this.bridgeToken = bridgeToken ?? "";
    this.metadata = {
      id: "custom",
      label: "Kynes MAP",
      runtimeName: "Kynes Multi-Agent Platform",
      vendor: "Kynes",
      runtimeVersion: "1.0.0",
      routeProfile: "kynes",
    };
    // Pre-populate with static Kynes agents so the office renders
    // even before the event bridge is connected.
    for (const agent of KYNES_STATIC_AGENTS) {
      this.agents.set(agent.id, agent);
    }
  }

  // -------------------------------------------------------------------------
  // Connection
  // -------------------------------------------------------------------------
  async connect(_options: GatewayConnectOptions): Promise<void> {
    this.emitStatus("connecting");

    try {
      // Fetch agent registry
      const agentsRes = await fetch(`${this.bridgeUrl}/agents`, {
        headers: { Authorization: `Bearer ${this.bridgeToken}` },
      });
      if (agentsRes.ok) {
        const data = (await agentsRes.json()) as { agents: KynesAgent[] };
        for (const agent of data.agents) {
          this.agents.set(agent.id, agent);
        }
      }

      // Connect SSE
      this.connectSSE();
    } catch (err) {
      console.error("[KynesProvider] Connection failed:", err);
      this.emitStatus("disconnected");
    }
  }

  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.emitStatus("disconnected");
  }

  // -------------------------------------------------------------------------
  // SSE Connection
  // -------------------------------------------------------------------------
  private connectSSE(): void {
    // EventSource doesn't support custom headers natively.
    // We pass the token as a query param for SSE (the bridge validates it).
    const url = `${this.bridgeUrl}/events?token=${encodeURIComponent(this.bridgeToken)}`;

    this.eventSource = new EventSource(url);

    this.eventSource.addEventListener("connected", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data);
        if (data.agents) {
          for (const agent of data.agents as KynesAgent[]) {
            this.agents.set(agent.id, agent);
          }
        }
      } catch {}
      this.emitStatus("connected");
    });

    this.eventSource.addEventListener("office-event", (e) => {
      try {
        const event = JSON.parse((e as MessageEvent).data) as KynesOfficeEvent;
        this.handleOfficeEvent(event);
      } catch (err) {
        console.error("[KynesProvider] Failed to parse office event:", err);
      }
    });

    this.eventSource.addEventListener("error", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data);
        console.error("[KynesProvider] Bridge error:", data);
      } catch {}
    });

    this.eventSource.onerror = () => {
      this.emitStatus("disconnected");
      // Auto-reconnect after 5s
      setTimeout(() => {
        if (this.eventSource?.readyState === EventSource.CLOSED) {
          this.connectSSE();
        }
      }, 5000);
    };
  }

  // -------------------------------------------------------------------------
  // Event translation: Kynes → HQ EventFrame
  // -------------------------------------------------------------------------
  private handleOfficeEvent(event: KynesOfficeEvent): void {
    const sessionKey = `agent:${event.agentId}:main`;
    const now = Date.now();

    // Build EventFrame
    const frame: EventFrame = {
      type: "event",
      event: this.mapEventTypeToFrameType(event.type),
      payload: {
        session_key: sessionKey,
        agent_id: event.agentId,
        agent_name: event.agentName,
        action: event.action,
        destination: event.destination,
        animation: event.animation,
        summary: event.summary,
        tenant_id: event.tenantId,
        ...event.meta,
        timestamp: event.timestamp,
      },
    };

    // Emit as EventFrame
    for (const handler of this.eventHandlers) {
      try {
        handler(frame);
      } catch {}
    }

    // Emit as RuntimeEvent
    const runtimeEvent = this.mapToRuntimeEvent(event, frame, now);
    if (runtimeEvent) {
      for (const handler of this.runtimeEventHandlers) {
        try {
          handler(runtimeEvent);
        } catch {}
      }
    }
  }

  private mapEventTypeToFrameType(officeType: string): string {
    switch (officeType) {
      case "agent.working":
      case "agent.streaming":
        return "chat.delta";
      case "agent.thinking":
        return "agent.thinking";
      case "agent.idle":
        return "agent.idle";
      case "agent.meeting":
        return "agent.meeting";
      case "agent.server-room":
        return "agent.server-room";
      case "agent.payment":
        return "agent.payment";
      case "agent.escalation":
        return "agent.escalation";
      case "agent.error":
        return "agent.error";
      default:
        return "agent.activity";
    }
  }

  private mapToRuntimeEvent(
    event: KynesOfficeEvent,
    frame: EventFrame,
    now: number
  ): RuntimeEvent | null {
    const sessionKey = `agent:${event.agentId}:main`;

    if (
      event.type === "agent.working" ||
      event.type === "agent.streaming"
    ) {
      return {
        type: "chat.delta",
        at: now,
        frame,
        runId: event.id,
        sessionKey,
        text: event.summary,
      };
    }

    if (event.type === "agent.error") {
      return {
        type: "chat.error",
        at: now,
        frame,
        runId: event.id,
        sessionKey,
        text: event.summary,
      };
    }

    // Default: lifecycle event
    return {
      type: "run.lifecycle",
      at: now,
      frame,
      runId: event.id,
      sessionKey,
      phase: event.type === "agent.idle" ? "end" : "start",
    };
  }

  // -------------------------------------------------------------------------
  // RPC (read-only — most calls return static data)
  // -------------------------------------------------------------------------
  async call<T = unknown>(method: string, _params: unknown): Promise<T> {
    switch (method) {
      case "agents.list":
        return {
          defaultId: "atlas",
          mainKey: "main",
          agents: [...this.agents.values()].map((a) => ({
            id: a.id,
            name: a.name,
            identity: a.identity,
          })),
        } as T;

      case "config.get":
        return { models: [], policies: {} } as T;

      case "exec.approvals.get":
        return { file: { agents: {} } } as T;

      case "models.list":
        return [
          {
            id: "workers-ai/llama-3.1-8b",
            name: "Llama 3.1 8B (Workers AI)",
            provider: "cloudflare",
          },
        ] as T;

      default:
        // Return empty object for unknown methods instead of throwing,
        // so the office screen can degrade gracefully.
        return {} as T;
    }
  }

  // -------------------------------------------------------------------------
  // Event subscription
  // -------------------------------------------------------------------------
  onStatus(handler: (status: GatewayStatus) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  onGap(handler: (info: GatewayGapInfo) => void): () => void {
    this.gapHandlers.add(handler);
    return () => this.gapHandlers.delete(handler);
  }

  onEvent(handler: (event: EventFrame) => void): () => void {
    this.eventHandlers.add(handler);
    return () => this.eventHandlers.delete(handler);
  }

  onRuntimeEvent(handler: (event: RuntimeEvent) => void): () => void {
    this.runtimeEventHandlers.add(handler);
    return () => this.runtimeEventHandlers.delete(handler);
  }

  // -------------------------------------------------------------------------
  // Internal
  // -------------------------------------------------------------------------
  private emitStatus(status: GatewayStatus): void {
    for (const handler of this.statusHandlers) {
      try {
        handler(status);
      } catch {}
    }
  }
}
