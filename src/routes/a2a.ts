// =============================================================================
// Kynes MAP — A2A Protocol Routes
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index.js";
import { log } from "../shared/utils/index.js";
import { LANGOPAY_AGENT_CARD } from "../langopay/a2a-client.js";

const a2a = new Hono<{ Bindings: Env }>();

// Agent card discovery
a2a.get("/.well-known/agent.json", (c) => {
  return c.json({
    ...LANGOPAY_AGENT_CARD,
    url: new URL("/a2a", c.req.url).toString(),
  });
});

// A2A task handler (inbound A2A requests FROM other agents)
a2a.post("/a2a", async (c) => {
  const body = await c.req.json();
  log("info", "A2A task received", { method: body.method, id: body.id });

  return c.json({
    jsonrpc: "2.0",
    id: body.id,
    result: {
      id: body.params?.id ?? body.id,
      status: {
        state: "completed",
        message: {
          role: "agent",
          parts: [{ type: "text", text: "Acknowledged. Processing." }],
        },
      },
    },
  });
});

export { a2a };
