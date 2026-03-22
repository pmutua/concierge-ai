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

/** Default delay (ms) for first STK fallback query if no explicit delay is provided. */
const STK_QUERY_INITIAL_DELAY_MS = 30_000;
/** Default delay (ms) for retry STK fallback polls when no explicit delay is provided. */
const STK_QUERY_RETRY_DELAY_MS = 15_000;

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
        const attempt = Number(event.attempt ?? 1);
        const scheduledAt = Number(event.scheduledAt ?? Date.now());
        const firstScheduledAt = Number(event.firstScheduledAt ?? scheduledAt);
        const requiredDelayMs = Number(
          event.requiredDelayMs ?? (attempt <= 1 ? STK_QUERY_INITIAL_DELAY_MS : STK_QUERY_RETRY_DELAY_MS),
        );

        const elapsed = Date.now() - scheduledAt;
        if (elapsed < requiredDelayMs) {
          // Re-queue — not enough time has passed
          msg.retry();
          continue;
        }

        const orchestrator = new PaymentOrchestrator(env);
        await orchestrator.queryStkStatus(
          event.intentId as string,
          event.tenantId as string,
          event.checkoutRequestId as string,
          attempt,
          firstScheduledAt,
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
