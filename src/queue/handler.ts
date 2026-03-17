// =============================================================================
// Kynes MAP — Queue Consumer
// =============================================================================
// Processes webhook events + analytics from Cloudflare Queues.
// Extracted from index.ts for independent scaling.
// =============================================================================

import type { Env } from "../shared/types/index.js";
import { log } from "../shared/utils/index.js";

export async function handleQueueBatch(
  batch: MessageBatch,
  env: Env,
): Promise<void> {
  for (const msg of batch.messages) {
    const event = msg.body as Record<string, unknown>;
    log("info", "Queue event", {
      queue: batch.queue,
      type: event.type,
      tenantId: event.tenantId,
    });

    try {
      await env.PLATFORM_DB.prepare(
        `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
         VALUES (?, ?, 'system', 'queue-worker', ?, ?, ?, ?)`,
      )
        .bind(
          `aud_${crypto.randomUUID().slice(0, 12)}`,
          (event.tenantId as string) ?? null,
          (event.type as string) ?? "unknown",
          "queue-event",
          null,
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
