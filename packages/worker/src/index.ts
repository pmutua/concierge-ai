// =============================================================================
// Kynes MAP — Worker Entry Point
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
import { copilot } from "./routes/copilot";
import { mcp } from "./routes/mcp";
import { daraja } from "./routes/daraja";
import { onboarding } from "./routes/onboarding";
import { handleQueueBatch } from "./queue/handler";

// ---------------------------------------------------------------------------
// Hono App
// ---------------------------------------------------------------------------

const app = new Hono<{ Bindings: Env }>();

// Global middleware
app.use("*", cors());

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
app.route("/api/copilotkit", copilot);
app.route("/mcp", mcp);
app.route("/daraja", daraja);
app.route("/onboarding", onboarding);

// API aliases for frontend proxy compatibility
app.route("/api/admin", admin);
app.route("/api/mcp", mcp);
app.route("/api/daraja", daraja);
app.route("/api/onboarding", onboarding);

app.route("/", a2a);

// ---------------------------------------------------------------------------
// Export: Worker + DO Classes + Queue Handler
// ---------------------------------------------------------------------------

export { DomainOrchestratorDO } from "./orchestrator/do";
export { WorkflowSubAgentDO } from "./sub-agents/do";
export { KynesInternalAgentDO } from "./internal/do";

export default {
  fetch: app.fetch,
  queue: handleQueueBatch,
} satisfies ExportedHandler<Env>;
