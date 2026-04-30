// =============================================================================
// Concierge AI — Queue Consumer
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

function computeNextRunAt(baseMs: number, interval: string): string {
  const date = new Date(baseMs);

  if (interval === "daily") {
    date.setUTCDate(date.getUTCDate() + 1);
  } else if (interval === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7);
  } else {
    date.setUTCMonth(date.getUTCMonth() + 1);
  }

  return date.toISOString();
}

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

      // STK Push Request: workflow-initiated payment execution
      if (eventType === "stk_push_request") {
        const orchestrator = new PaymentOrchestrator(env);
        const result = await orchestrator.initiateStkPush({
          tenantId: String(event.tenantId ?? ""),
          subscriberId: String(event.subscriberId ?? ""),
          domainId: String(event.domainId ?? ""),
          phone: String(event.phone ?? ""),
          amount: Number(event.amount ?? 0),
          currency: String(event.currency ?? "KES"),
          description: String(event.description ?? "Payment"),
          workflowId: String(event.workflowId ?? ""),
        });

        // Write audit_log for payment initiation
        await env.PLATFORM_DB.prepare(
          `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
           VALUES (?, ?, 'system', 'queue-worker', 'payment_initiated', 'payment', ?, ?)`,
        )
          .bind(
            generateEntityId("aud"),
            event.tenantId as string,
            result.intentId ?? null,
            JSON.stringify({ ok: result.ok, workflowId: event.workflowId }),
          )
          .run();

        msg.ack();
        continue;
      }

      if (eventType === "scheduled_payment_execute") {
        const scheduleId = String(event.scheduleId ?? "");
        const tenantId = String(event.tenantId ?? "");
        const dueAt = Number(event.dueAt ?? Date.now());

        if (!scheduleId || !tenantId) {
          msg.ack();
          continue;
        }

        if (Date.now() < dueAt) {
          msg.retry();
          continue;
        }

        const schedule = await env.PLATFORM_DB.prepare(
          `SELECT id, tenant_id, subscriber_id, domain_id, subscriber_phone, amount, currency,
                  description, schedule_type, recurrence_interval, remaining_runs, status
           FROM scheduled_payments
           WHERE id = ? AND tenant_id = ?
           LIMIT 1`,
        )
          .bind(scheduleId, tenantId)
          .first<{
            id: string;
            tenant_id: string;
            subscriber_id: string;
            domain_id: string;
            subscriber_phone: string;
            amount: number;
            currency: string;
            description: string;
            schedule_type: "one_time" | "recurring";
            recurrence_interval: "daily" | "weekly" | "monthly" | null;
            remaining_runs: number | null;
            status: "active" | "paused" | "cancelled" | "completed" | "failed";
          }>();

        if (!schedule || schedule.status !== "active") {
          msg.ack();
          continue;
        }

        const orchestrator = new PaymentOrchestrator(env);
        const executeResult = await orchestrator.initiateStkPush({
          tenantId: schedule.tenant_id,
          subscriberId: schedule.subscriber_id,
          domainId: schedule.domain_id,
          amount: Number(schedule.amount ?? 0),
          currency: schedule.currency ?? "KES",
          description: schedule.description ?? "Scheduled payment",
          phone: schedule.subscriber_phone,
          workflowId: `scheduled_${schedule.id}_${Date.now()}`,
        });

        const nowIso = new Date().toISOString();

        if (!executeResult.ok) {
          await env.PLATFORM_DB.prepare(
            "UPDATE scheduled_payments SET status = 'failed', last_run_at = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
          )
            .bind(nowIso, schedule.id, schedule.tenant_id)
            .run();
          msg.ack();
          continue;
        }

        if (schedule.schedule_type === "one_time") {
          await env.PLATFORM_DB.prepare(
            "UPDATE scheduled_payments SET status = 'completed', last_run_at = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
          )
            .bind(nowIso, schedule.id, schedule.tenant_id)
            .run();
          msg.ack();
          continue;
        }

        const currentRemaining = schedule.remaining_runs;
        const nextRemaining = currentRemaining === null ? null : currentRemaining - 1;
        if (nextRemaining !== null && nextRemaining <= 0) {
          await env.PLATFORM_DB.prepare(
            "UPDATE scheduled_payments SET status = 'completed', last_run_at = ?, remaining_runs = 0, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
          )
            .bind(nowIso, schedule.id, schedule.tenant_id)
            .run();
          msg.ack();
          continue;
        }

        const recurrence = schedule.recurrence_interval ?? "monthly";
        const nextRunAt = computeNextRunAt(dueAt, recurrence);

        await env.PLATFORM_DB.prepare(
          "UPDATE scheduled_payments SET last_run_at = ?, next_run_at = ?, remaining_runs = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
        )
          .bind(nowIso, nextRunAt, nextRemaining, schedule.id, schedule.tenant_id)
          .run();

        await env.WEBHOOK_QUEUE.send({
          type: "scheduled_payment_execute",
          scheduleId: schedule.id,
          tenantId: schedule.tenant_id,
          dueAt: new Date(nextRunAt).getTime(),
          attempt: Number(event.attempt ?? 1) + 1,
          scheduledAt: Date.now(),
        });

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
