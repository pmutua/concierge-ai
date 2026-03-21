// =============================================================================
// Kynes MAP — Queue Consumer
// =============================================================================
// Processes webhook events + analytics from Cloudflare Queues.
// Extracted from index.ts for independent scaling.
// =============================================================================

import type { Env } from "../shared/types/index";
import { log, generateEntityId } from "../shared/utils/index";
import { hashPii } from "../shared/security-events";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";

/** Minimum delay (ms) between STK query fallback scheduling and execution. */
const STK_QUERY_DELAY_MS = 30_000;

export async function handleQueueBatch(
  batch: MessageBatch,
  env: Env,
): Promise<void> {
  for (const msg of batch.messages) {
    const event = msg.body as Record<string, unknown>;
    const eventType = (event.type as string) ?? "unknown";

    log("info", "Queue event", {
      queue: batch.queue,
      type: eventType,
      tenantId: event.tenantId,
    });

    try {
      // STK Query Fallback: delayed check for missing Daraja callbacks
      if (eventType === "stk_query_fallback") {
        const scheduledAt = event.scheduledAt as number;
        const elapsed = Date.now() - scheduledAt;
        if (elapsed < STK_QUERY_DELAY_MS) {
          // Re-queue — not enough time has passed
          msg.retry();
          continue;
        }

        const orchestrator = new PaymentOrchestrator(env);
        await orchestrator.queryStkStatus(
          event.intentId as string,
          event.tenantId as string,
          event.checkoutRequestId as string,
          (event.attempt as number) ?? 1,
        );
        msg.ack();
        continue;
      }

      // Hash PII actor IDs before persisting to audit_log
      const rawActorId = (event.actorId as string) ?? (event.subscriberId as string) ?? "queue-worker";
      const actorIdHash = await hashPii(rawActorId);

      await env.PLATFORM_DB.prepare(
        `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          generateEntityId("aud"),
          (event.tenantId as string) ?? null,
          (event.actorType as string) ?? "system",
          actorIdHash,
          eventType,
          "queue-event",
          (event.correlationId as string) ?? null,
          JSON.stringify(event),
        )
        .run();

      msg.ack();
    } catch (err) {
      log("error", "Queue processing failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      msg.retry();
    }
  }
}
