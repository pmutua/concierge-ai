// =============================================================================
// Concierge AI → CLAW3D Event Bridge Worker
//
// Read-only SSE bridge that polls the Platform D1 audit_log table and
// streams mapped events to CLAW3D's office visualization layer.
//
// Endpoints:
//   GET /events  — SSE stream (requires Bearer token)
//   GET /health  — Health check
//   GET /agents  — Agent registry (CLAW3D agent list)
// =============================================================================

import { Hono } from "hono";
import { cors } from "hono/cors";

import type { Env } from "./types";
import { mapAuditToOfficeEvent } from "./mapper";
import { CONCIERGE_AGENTS, agentListPayload } from "./agents";

const app = new Hono<{ Bindings: Env }>();

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------
app.use(
  "*",
  cors({
    origin: (origin, c) => {
      const allowed = (c.env.ALLOWED_ORIGINS ?? "").split(",").map((s: string) => s.trim());
      if (allowed.includes(origin)) return origin;
      return allowed[0] ?? "";
    },
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "OPTIONS"],
  }),
);

// ---------------------------------------------------------------------------
// Auth middleware — Bearer token check (header or query param)
// ---------------------------------------------------------------------------
function requireAuth(c: any, next: () => Promise<void>) {
  // Support both Authorization header and ?token= query param
  // (EventSource API cannot set custom headers)
  const header = c.req.header("Authorization") ?? "";
  const headerToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  const queryToken = c.req.query("token") ?? "";
  const token = headerToken || queryToken;

  if (!token || token !== c.env.EVENT_BRIDGE_SECRET) {
    return c.json({ error: "unauthorized" }, 401);
  }
  return next();
}

// ---------------------------------------------------------------------------
// GET /health
// ---------------------------------------------------------------------------
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "concierge-event-bridge",
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// GET /agents — Agent registry for CLAW3D
// ---------------------------------------------------------------------------
app.get("/agents", requireAuth, (c) => {
  return c.json({ agents: agentListPayload() });
});

// ---------------------------------------------------------------------------
// GET /events — SSE endpoint
// ---------------------------------------------------------------------------
app.get("/events", requireAuth, async (c) => {
  const pollInterval = parseInt(c.env.POLL_INTERVAL_MS ?? "2000", 10);
  const tenantFilter = c.req.query("tenant_id") ?? null;

  // Use TransformStream for SSE
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  let lastSeenTimestamp = new Date(Date.now() - 60_000).toISOString(); // Start 1 min ago
  let alive = true;

  const write = async (data: string) => {
    try {
      await writer.write(encoder.encode(data));
    } catch {
      alive = false;
    }
  };

  // Send initial connection event
  const sendSSE = async (eventType: string, payload: unknown) => {
    await write(`event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  // Poll loop
  const poll = async () => {
    while (alive) {
      try {
        let query = `
          SELECT id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata, created_at
          FROM audit_log
          WHERE created_at > ?1
        `;
        const params: string[] = [lastSeenTimestamp];

        if (tenantFilter) {
          query += ` AND tenant_id = ?2`;
          params.push(tenantFilter);
        }

        query += ` ORDER BY created_at ASC LIMIT 50`;

        const stmt =
          params.length === 2
            ? c.env.PLATFORM_DB.prepare(query).bind(params[0], params[1])
            : c.env.PLATFORM_DB.prepare(query).bind(params[0]);

        const result = await stmt.all<AuditRow>();

        if (result.results && result.results.length > 0) {
          for (const row of result.results) {
            const officeEvent = mapAuditToOfficeEvent(row);
            if (officeEvent) {
              await sendSSE("office-event", officeEvent);
            }
            lastSeenTimestamp = row.created_at;
          }
        }

        // Send heartbeat
        await write(`: heartbeat ${new Date().toISOString()}\n\n`);
      } catch (err) {
        console.error("Poll error:", err);
        await sendSSE("error", { message: "poll_error" });
      }

      // Wait for next poll
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }

    try {
      await writer.close();
    } catch {
      // already closed
    }
  };

  // Start polling in background
  c.executionCtx.waitUntil(poll());

  // Send connection established
  c.executionCtx.waitUntil(
    (async () => {
      await sendSSE("connected", {
        agents: agentListPayload(),
        timestamp: new Date().toISOString(),
      });
    })(),
  );

  // Compute CORS origin for the raw SSE response
  const reqOrigin = c.req.header("Origin") ?? "";
  const allowed = (c.env.ALLOWED_ORIGINS ?? "").split(",").map((s: string) => s.trim());
  const corsOrigin = allowed.includes(reqOrigin) ? reqOrigin : (allowed[0] ?? "");

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    },
  });
});

export default app;

// ---------------------------------------------------------------------------
// Audit row shape (read-only projection from Platform D1)
// ---------------------------------------------------------------------------
export interface AuditRow {
  id: string;
  tenant_id: string | null;
  actor_type: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: string;
  created_at: string;
}
