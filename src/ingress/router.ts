// =============================================================================
// Kynes MAP — Ingress Router
// =============================================================================
// The core routing logic that sits behind the Hono Worker entry point.
// Resolves inbound channel webhooks to the correct DO (tenant or internal).
//
// Flow (from docs/03-worker-runtime-design.md §5.4):
//   1. Verify webhook signature
//   2. Extract channel identifier
//   3. KV/D1 lookup → tenant or internal config
//   4. Normalize message envelope
//   5. Dispatch to target DO
// =============================================================================

import type { Env, InboundMessage, ResolvedRoute } from "../shared/types.js";
import { log, errorResponse } from "../shared/utils.js";
import { getChannelAdapter } from "./channel-adapters/index.js";
import { resolveRoute } from "./middleware/tenant-resolver.js";

/**
 * Handle an inbound channel webhook.
 * Returns a Response (always 200 to the channel platform, errors logged internally).
 */
export async function handleInboundWebhook(
  request: Request,
  channelType: string,
  env: Env,
): Promise<Response> {
  const adapter = getChannelAdapter(channelType as import("../shared/types.js").ChannelType);
  if (!adapter) {
    log("warn", "Unknown channel type", { channelType });
    return errorResponse("Unknown channel type", 404);
  }

  // Step 1: Handle verification challenges (WhatsApp GET)
  if (request.method === "GET" && adapter.handleVerification) {
    const verifyResponse = await adapter.handleVerification(request, env);
    if (verifyResponse) return verifyResponse;
  }

  // For POST webhooks only
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  // Step 2: Verify webhook signature
  const signatureValid = await adapter.verifyWebhook(request, env);
  if (!signatureValid) {
    log("warn", "Webhook signature verification failed", { channelType });
    // Return 200 to avoid retries from the platform
    return new Response("OK", { status: 200 });
  }

  // Step 3: Parse inbound message
  const message = await adapter.parseInbound(request, env);
  if (!message) {
    // Not a message event (e.g., status update) — acknowledge silently
    return new Response("OK", { status: 200 });
  }

  // Step 4: Resolve route (channel → tenant/domain)
  const route = await resolveRoute(
    message.channelType,
    message.channelId,
    message.senderId,
    env,
  );

  if (!route) {
    log("warn", "No route found for channel", {
      channelType: message.channelType,
      channelId: message.channelId,
    });
    // Acknowledge to prevent retries — we'll handle unrouted messages later
    return new Response("OK", { status: 200 });
  }

  // Step 5: Enrich message with resolved route
  message.tenantId = route.tenantId;
  message.domainId = route.domainId;
  message.isKynesInternal = route.type === "kynes-internal";

  // Step 6: Dispatch to target DO
  try {
    await dispatchToDO(message, route, env);
  } catch (err) {
    log("error", "Failed to dispatch to DO", {
      error: err instanceof Error ? err.message : String(err),
      correlationId: message.correlationId,
      route: route.type,
    });
  }

  // Step 7: Queue analytics event (non-blocking)
  void env.ANALYTICS_QUEUE.send({
    type: "message:inbound",
    correlationId: message.correlationId,
    channelType: message.channelType,
    tenantId: route.tenantId,
    domainId: route.domainId,
    timestamp: message.timestamp,
  }).catch(() => {});

  // Always return 200 to the webhook source platform
  return new Response("OK", { status: 200 });
}

// ---------------------------------------------------------------------------
// DO Dispatch
// ---------------------------------------------------------------------------

async function dispatchToDO(
  message: InboundMessage,
  route: ResolvedRoute,
  env: Env,
): Promise<void> {
  if (route.type === "kynes-internal") {
    // Route to KynesInternalAgentDO
    const doId = env.KYNES_INTERNAL_AGENT.idFromName(
      `kynes-internal:${route.targetAgent}:${message.senderId}`,
    );
    const stub = env.KYNES_INTERNAL_AGENT.get(doId);
    await stub.fetch(new Request("https://do-internal/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }));
  } else {
    // Route to DomainOrchestratorDO
    // Key: "{tenantId}:{domainId}:{userId}" (from §6.2)
    const doKey = `${route.tenantId}:${route.domainId}:${message.senderId}`;
    const doId = env.DOMAIN_ORCHESTRATOR.idFromName(doKey);
    const stub = env.DOMAIN_ORCHESTRATOR.get(doId);
    await stub.fetch(new Request("https://do-orchestrator/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        route,
      }),
    }));
  }
}
