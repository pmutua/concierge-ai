// =============================================================================
// Concierge AI — Worker Entry Point
// =============================================================================
// Slim entry point: creates Hono app, mounts route groups, exports DO classes.
// All route logic lives in src/routes/, queue logic in src/queue/.
// =============================================================================

import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./shared/types/index";
import { APP_VERSION } from "./config/constants";
import { admin } from "./routes/admin";
import { webhooks } from "./routes/webhooks";
import { a2a } from "./routes/a2a";
import { mcp } from "./routes/mcp";
import { daraja } from "./routes/daraja";
import { onboarding } from "./routes/onboarding";
import { chat } from "./routes/chat";
import { handleQueueBatch } from "./queue/handler";
import { runScheduledReminders } from "./features/reminder-engine";
import { runReconciliation } from "./features/reconciliation-agent";

// ---------------------------------------------------------------------------
// Production safety guard — refuse to serve if ENVIRONMENT is misconfigured
// ---------------------------------------------------------------------------

function assertProductionSafety(env: Env): void {
  if (env.ENVIRONMENT === "development" && env.DARAJA_ENV === "live") {
    throw new Error(
      "FATAL: ENVIRONMENT=development with DARAJA_ENV=live. Refusing to start. " +
      "Dev-mode auth bypass must never run against production payment rails.",
    );
  }
}

// ---------------------------------------------------------------------------
// Hono App
// ---------------------------------------------------------------------------

const app = new Hono<{ Bindings: Env }>();

// Global middleware — CORS
app.use(
  "*",
  cors({
    origin: (origin, c) => {
      const allowed = c.env.ALLOWED_ORIGINS
        ? c.env.ALLOWED_ORIGINS.split(",").map((o: string) => o.trim())
        : ["*"];
      if (allowed.includes("*")) return "*";
      return allowed.includes(origin) ? origin : allowed[0];
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["Content-Length"],
    maxAge: 86400,
    credentials: true,
  }),
);

// Health check
app.get("/health", (c) =>
  c.json({ status: "ok", version: APP_VERSION, environment: c.env.ENVIRONMENT }),
);
app.get("/api/health", (c) =>
  c.json({ status: "ok", version: APP_VERSION, environment: c.env.ENVIRONMENT }),
);

// Mount route groups
app.route("/webhooks", webhooks);
app.route("/admin", admin);
app.route("/mcp", mcp);
app.route("/daraja", daraja);
app.route("/onboarding", onboarding);

// API aliases for frontend proxy compatibility
app.route("/api/admin", admin);
app.route("/api/mcp", mcp);
app.route("/api/daraja", daraja);
app.route("/api/onboarding", onboarding);
app.route("/api/chat", chat);
app.route("/chat", chat);

app.route("/", a2a);

// ---------------------------------------------------------------------------
// Export: Worker + DO Classes + Queue Handler
// ---------------------------------------------------------------------------

export { DomainOrchestratorDO } from "./orchestrator/do";
export { WorkflowSubAgentDO } from "./sub-agents/do";
export { ConciergeInternalAgentDO } from "./internal/do";

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    assertProductionSafety(env);
    return app.fetch(request, env, ctx);
  },
  queue: handleQueueBatch,
  async scheduled(controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
    // Daily at 03:00 UTC — run reminder engine
    if (controller.cron === "0 3 * * *") {
      await runScheduledReminders(env);
    }
    // Every 5 minutes — autonomous payment reconciliation
    if (controller.cron === "*/5 * * * *") {
      await runReconciliation(env);
    }
  },
} satisfies ExportedHandler<Env>;
