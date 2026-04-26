// =============================================================================
// Kynes MAP — Reminder Engine
// =============================================================================
// Automated follow-up for overdue invoices, chama contributions, and
// scheduled payment reminders. Designed to run from a Cloudflare cron trigger.
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

export interface ReminderResult {
  tenantId: string;
  type: "overdue_invoice" | "chama_reminder" | "payment_reminder" | "rent_reminder" | "viewing_reminder" | "lease_expiration";
  recipientId: string;
  recipientPhone: string | null;
  message: string;
  sent: boolean;
}

/**
 * Run all reminder checks for all active tenants.
 * Called from the worker's scheduled() handler.
 */
export async function runScheduledReminders(env: Env): Promise<{
  processed: number;
  sent: number;
  errors: number;
}> {
  let processed = 0;
  let sent = 0;
  let errors = 0;

  try {
    // Get all active tenants
    const tenants = await env.PLATFORM_DB.prepare(
      `SELECT id FROM tenants WHERE status = 'active'`,
    ).all<{ id: string }>();

    for (const tenant of tenants.results ?? []) {
      try {
        const results = await runTenantReminders(tenant.id, env);
        processed += results.length;
        sent += results.filter((r) => r.sent).length;
      } catch (err) {
        errors++;
        log("error", "Tenant reminder batch failed", {
          tenantId: tenant.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  } catch (err) {
    log("error", "Scheduled reminders failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  log("info", "Scheduled reminders complete", { processed, sent, errors });
  return { processed, sent, errors };
}

/**
 * Run all reminder types for a single tenant.
 */
async function runTenantReminders(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];

  const [overdueResults, chamaResults, paymentResults] = await Promise.all([
    checkOverdueInvoices(tenantId, env),
    checkChamaReminders(tenantId, env),
    checkScheduledPaymentReminders(tenantId, env),
  ]);

  results.push(...overdueResults, ...chamaResults, ...paymentResults);

  // Domain-specific reminders (landlord & real_estate)
  const tenantRow = await env.PLATFORM_DB.prepare(
    `SELECT domain_id FROM tenants WHERE id = ?`,
  ).bind(tenantId).first<{ domain_id: string }>();

  if (tenantRow?.domain_id === "landlord") {
    const rentResults = await checkRentReminders(tenantId, env);
    const leaseResults = await checkLeaseExpirations(tenantId, env);
    results.push(...rentResults, ...leaseResults);
  }

  if (tenantRow?.domain_id === "real_estate") {
    const viewingResults = await checkViewingReminders(tenantId, env);
    results.push(...viewingResults);
  }

  return results;
}

/**
 * Check for overdue invoices (approval pending > 24h in KV).
 * Also check payment_intents with status 'pending' older than 48 hours.
 */
async function checkOverdueInvoices(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];

  // Find failed/pending payment intents older than 48 hours
  const overduePayments = await env.PLATFORM_DB.prepare(
    `SELECT pi.id, pi.subscriber_id, pi.amount, pi.currency, pi.description,
            s.phone, s.name
     FROM payment_intents pi
     LEFT JOIN subscribers s ON s.id = pi.subscriber_id AND s.tenant_id = pi.tenant_id
     WHERE pi.tenant_id = ?
       AND pi.status IN ('pending', 'failed')
       AND pi.created_at <= datetime('now', '-48 hours')
       AND pi.created_at >= datetime('now', '-7 days')
     LIMIT 20`,
  )
    .bind(tenantId)
    .all<{
      id: string;
      subscriber_id: string;
      amount: number;
      currency: string;
      description: string;
      phone: string | null;
      name: string | null;
    }>();

  for (const payment of overduePayments.results ?? []) {
    const amountStr = `${payment.currency} ${Number(payment.amount).toLocaleString()}`;
    const name = payment.name ?? "Customer";
    const message = `Hi ${name}, your payment of ${amountStr} for "${payment.description}" is still pending. Reply PAY to complete or contact us for help.`;

    const sent = await enqueueReminder(tenantId, payment.subscriber_id, message, env);

    results.push({
      tenantId,
      type: "overdue_invoice",
      recipientId: payment.subscriber_id,
      recipientPhone: payment.phone,
      message,
      sent,
    });
  }

  return results;
}

/**
 * Check chama groups with upcoming/overdue contributions.
 */
async function checkChamaReminders(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];

  // Find chama groups with due dates within 3 days or already past
  const groups = await env.PLATFORM_DB.prepare(
    `SELECT id, name, contribution_amount, currency, next_due_date
     FROM chama_groups
     WHERE tenant_id = ? AND status = 'active'
       AND next_due_date IS NOT NULL
       AND next_due_date <= date('now', '+3 days')
     LIMIT 20`,
  )
    .bind(tenantId)
    .all<{
      id: string;
      name: string;
      contribution_amount: number;
      currency: string;
      next_due_date: string;
    }>();

  for (const group of groups.results ?? []) {
    const isOverdue = new Date(group.next_due_date) < new Date();
    const amountStr = `${group.currency} ${Number(group.contribution_amount).toLocaleString()}`;
    const urgency = isOverdue ? "OVERDUE" : "due soon";

    // Find members who haven't contributed for the current period
    const period = group.next_due_date.slice(0, 7); // YYYY-MM
    const paidMembers = await env.PLATFORM_DB.prepare(
      `SELECT DISTINCT member_phone FROM chama_contributions
       WHERE group_id = ? AND period = ? AND status = 'confirmed'`,
    )
      .bind(group.id, period)
      .all<{ member_phone: string | null }>();

    const paidPhones = new Set(
      (paidMembers.results ?? []).map((r) => r.member_phone).filter(Boolean),
    );

    // Get all members from past contributions
    const allMembers = await env.PLATFORM_DB.prepare(
      `SELECT DISTINCT member_name, member_phone FROM chama_contributions
       WHERE group_id = ?`,
    )
      .bind(group.id)
      .all<{ member_name: string; member_phone: string | null }>();

    for (const member of allMembers.results ?? []) {
      if (!member.member_phone || paidPhones.has(member.member_phone)) continue;

      const message = `${isOverdue ? "⚠️" : "📢"} ${group.name}: Your contribution of ${amountStr} is ${urgency} (${group.next_due_date}). Please send your contribution.`;

      const sent = await enqueueReminder(tenantId, member.member_phone, message, env);

      results.push({
        tenantId,
        type: "chama_reminder",
        recipientId: member.member_phone,
        recipientPhone: member.member_phone,
        message,
        sent,
      });
    }
  }

  return results;
}

/**
 * Check for scheduled payments due within 24 hours — send a heads-up.
 */
async function checkScheduledPaymentReminders(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];

  const upcoming = await env.PLATFORM_DB.prepare(
    `SELECT sp.id, sp.subscriber_id, sp.amount, sp.currency, sp.description,
            sp.next_run_at, s.phone, s.name
     FROM scheduled_payments sp
     LEFT JOIN subscribers s ON s.id = sp.subscriber_id AND s.tenant_id = sp.tenant_id
     WHERE sp.tenant_id = ? AND sp.status = 'active'
       AND sp.next_run_at BETWEEN datetime('now') AND datetime('now', '+24 hours')
     LIMIT 20`,
  )
    .bind(tenantId)
    .all<{
      id: string;
      subscriber_id: string;
      amount: number;
      currency: string;
      description: string;
      next_run_at: string;
      phone: string | null;
      name: string | null;
    }>();

  for (const payment of upcoming.results ?? []) {
    const amountStr = `${payment.currency} ${Number(payment.amount).toLocaleString()}`;
    const name = payment.name ?? "Customer";
    const message = `Hi ${name}, reminder: your scheduled payment of ${amountStr} for "${payment.description}" is due tomorrow. Make sure you have enough M-Pesa balance.`;

    const sent = payment.phone
      ? await enqueueReminder(tenantId, payment.subscriber_id, message, env)
      : false;

    results.push({
      tenantId,
      type: "payment_reminder",
      recipientId: payment.subscriber_id,
      recipientPhone: payment.phone,
      message,
      sent,
    });
  }

  return results;
}

/**
 * Check units that need rent reminders today (landlord domain).
 */
async function checkRentReminders(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];
  const { getUnitsNeedingRentReminder } = await import("./unit-manager");
  const units = await getUnitsNeedingRentReminder(env);

  // Filter to this tenant only
  for (const unit of units.filter((u) => u.tenantId === tenantId)) {
    const message = `📢 Hi! This is a reminder that your rent of KES ${unit.monthlyRent.toLocaleString("en-KE")} for Unit ${unit.unitNumber} is due. Pay via M-Pesa Paybill, Account: ${unit.unitNumber}.`;

    const sent = unit.customerPhone
      ? await enqueueReminder(tenantId, unit.customerId!, message, env)
      : false;

    results.push({
      tenantId,
      type: "rent_reminder",
      recipientId: unit.customerId!,
      recipientPhone: unit.customerPhone,
      message,
      sent,
    });
  }

  return results;
}

/**
 * Check viewings happening tomorrow and send reminders (real_estate domain).
 */
async function checkViewingReminders(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];
  const { getViewingsForTomorrow } = await import("./viewing-scheduler");
  const viewings = await getViewingsForTomorrow(env);

  for (const viewing of viewings.filter((v) => v.tenantId === tenantId)) {
    const message = `📅 Reminder: You have a property viewing tomorrow at ${viewing.viewingTime}. Please arrive 5 minutes early and bring your National ID.`;

    const sent = viewing.subscriberPhone
      ? await enqueueReminder(tenantId, viewing.subscriberId, message, env)
      : false;

    results.push({
      tenantId,
      type: "viewing_reminder",
      recipientId: viewing.subscriberId,
      recipientPhone: viewing.subscriberPhone,
      message,
      sent,
    });
  }

  return results;
}

/**
 * Check for leases expiring in the next 30 days (landlord domain).
 */
async function checkLeaseExpirations(
  tenantId: string,
  env: Env,
): Promise<ReminderResult[]> {
  const results: ReminderResult[] = [];
  const { getExpiringLeases } = await import("./unit-manager");
  const leases = await getExpiringLeases(env, 30);

  for (const unit of leases.filter((l) => l.tenantId === tenantId)) {
    if (!unit.customerId || !unit.leaseEnd) continue;

    const message = `⚠️ ${unit.tenantName}: Lease for Unit ${unit.unitNumber} expires on ${unit.leaseEnd}. Please contact management to discuss renewal.`;

    const sent = await enqueueReminder(tenantId, unit.customerId, message, env);

    results.push({
      tenantId,
      type: "lease_expiration",
      recipientId: unit.customerId,
      recipientPhone: null,
      message,
      sent,
    });
  }

  return results;
}

/**
 * Enqueue a reminder message via the webhook queue for delivery.
 */
async function enqueueReminder(
  tenantId: string,
  recipientId: string,
  message: string,
  env: Env,
): Promise<boolean> {
  try {
    await env.WEBHOOK_QUEUE.send({
      type: "reminder:send",
      tenantId,
      recipientId,
      message,
      timestamp: Date.now(),
    });

    // Log to audit
    await env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'system', 'reminder-engine', 'reminder_sent', 'reminder', ?, ?)`,
    )
      .bind(
        generateEntityId("aud"),
        tenantId,
        recipientId,
        JSON.stringify({ detail: message.slice(0, 200) }),
      )
      .run();

    return true;
  } catch (err) {
    log("error", "Failed to enqueue reminder", {
      tenantId,
      recipientId,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
