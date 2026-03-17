// =============================================================================
// Kynes MAP — Webhook Routes
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index.js";
import { handleInboundWebhook } from "../ingress/router.js";

const webhooks = new Hono<{ Bindings: Env }>();

// WhatsApp verification (GET challenge)
webhooks.get("/whatsapp", async (c) => {
  return handleInboundWebhook(c.req.raw, "whatsapp", c.env);
});

// Inbound messages from any channel
webhooks.post("/:channelType", async (c) => {
  const channelType = c.req.param("channelType");
  return handleInboundWebhook(c.req.raw, channelType, c.env);
});

export { webhooks };
