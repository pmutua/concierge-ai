// =============================================================================
// Kynes MAP — Unit Manager
// =============================================================================
// Landlord domain: unit CRUD, rent balance tracking, rent payment recording,
// maintenance ticket management, and channel formatting.
// Uses existing tenant_units + rent_payments tables from migration 0006.
// =============================================================================

import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type UnitStatus = "active" | "vacating" | "vacant";
export type TicketCategory = "plumbing" | "electrical" | "structural" | "pest" | "appliance" | "other";
export type TicketPriority = "low" | "medium" | "high" | "emergency";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export interface TenantUnit {
  id: string;
  tenantId: string;
  unitNumber: string;
  customerId: string | null;
  monthlyRent: number;
  securityDeposit: number;
  leaseStart: string | null;
  leaseEnd: string | null;
  reminderDay: number;
  status: UnitStatus;
}

export interface RentPayment {
  id: string;
  tenantId: string;
  unitId: string;
  customerId: string;
  month: string;           // YYYY-MM
  amount: number;
  paymentId: string | null;
  mpesaReceipt: string | null;
  paidAt: string;
}

export interface MaintenanceTicket {
  id: string;
  tenantId: string;
  unitId: string;
  subscriberId: string;
  subscriberPhone: string | null;
  category: TicketCategory;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  resolvedAt: string | null;
  createdAt: string;
}

export interface UnitBalance {
  unit: TenantUnit;
  monthsPaid: string[];       // e.g. ["2025-06", "2025-07"]
  monthsOwed: string[];       // months where rent is due but unpaid
  totalOwed: number;
  lastPayment: RentPayment | null;
}

// ---------------------------------------------------------------------------
// Unit CRUD
// ---------------------------------------------------------------------------

export async function listUnits(
  tenantId: string,
  env: Env,
  opts?: { status?: UnitStatus },
): Promise<TenantUnit[]> {
  const where: string[] = ["tenant_id = ?"];
  const params: unknown[] = [tenantId];

  if (opts?.status) {
    where.push("status = ?");
    params.push(opts.status);
  }

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM tenant_units WHERE ${where.join(" AND ")} ORDER BY unit_number ASC`,
  )
    .bind(...params)
    .all();

  return (rows.results ?? []).map(mapUnit);
}

export async function getUnit(
  tenantId: string,
  unitId: string,
  env: Env,
): Promise<TenantUnit | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM tenant_units WHERE id = ? AND tenant_id = ? LIMIT 1`,
  )
    .bind(unitId, tenantId)
    .first();

  return row ? mapUnit(row) : null;
}

export async function getUnitByNumber(
  tenantId: string,
  unitNumber: string,
  env: Env,
): Promise<TenantUnit | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM tenant_units WHERE UPPER(unit_number) = ? AND tenant_id = ? LIMIT 1`,
  )
    .bind(unitNumber.toUpperCase(), tenantId)
    .first();

  return row ? mapUnit(row) : null;
}

export async function getVacantUnits(
  tenantId: string,
  env: Env,
): Promise<TenantUnit[]> {
  return listUnits(tenantId, env, { status: "vacant" });
}

export async function createUnit(
  tenantId: string,
  data: { unitNumber: string; monthlyRent: number; securityDeposit?: number; reminderDay?: number },
  env: Env,
): Promise<TenantUnit> {
  const id = generateEntityId("unit");

  await env.PLATFORM_DB.prepare(
    `INSERT INTO tenant_units (id, tenant_id, unit_number, monthly_rent, security_deposit, reminder_day, status)
     VALUES (?, ?, ?, ?, ?, ?, 'vacant')`,
  )
    .bind(id, tenantId, data.unitNumber, data.monthlyRent, data.securityDeposit ?? data.monthlyRent, data.reminderDay ?? 1)
    .run();

  return (await getUnit(tenantId, id, env))!;
}

export async function updateUnit(
  tenantId: string,
  unitId: string,
  updates: Partial<{ unitNumber: string; customerId: string | null; monthlyRent: number; securityDeposit: number; leaseStart: string; leaseEnd: string; reminderDay: number; status: UnitStatus }>,
  env: Env,
): Promise<boolean> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (updates.unitNumber !== undefined) { sets.push("unit_number = ?"); values.push(updates.unitNumber); }
  if (updates.customerId !== undefined) { sets.push("customer_id = ?"); values.push(updates.customerId); }
  if (updates.monthlyRent !== undefined) { sets.push("monthly_rent = ?"); values.push(updates.monthlyRent); }
  if (updates.securityDeposit !== undefined) { sets.push("security_deposit = ?"); values.push(updates.securityDeposit); }
  if (updates.leaseStart !== undefined) { sets.push("lease_start = ?"); values.push(updates.leaseStart); }
  if (updates.leaseEnd !== undefined) { sets.push("lease_end = ?"); values.push(updates.leaseEnd); }
  if (updates.reminderDay !== undefined) { sets.push("reminder_day = ?"); values.push(updates.reminderDay); }
  if (updates.status !== undefined) { sets.push("status = ?"); values.push(updates.status); }

  if (sets.length === 0) return false;

  values.push(unitId, tenantId);
  const result = await env.PLATFORM_DB.prepare(
    `UPDATE tenant_units SET ${sets.join(", ")} WHERE id = ? AND tenant_id = ?`,
  )
    .bind(...values)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Rent Balance
// ---------------------------------------------------------------------------

export async function getUnitBalance(
  tenantId: string,
  unitId: string,
  env: Env,
): Promise<UnitBalance | null> {
  const unit = await getUnit(tenantId, unitId, env);
  if (!unit || !unit.customerId) return null;

  // Get all payments for this unit
  const payments = await env.PLATFORM_DB.prepare(
    `SELECT * FROM rent_payments WHERE unit_id = ? AND tenant_id = ? ORDER BY month DESC`,
  )
    .bind(unitId, tenantId)
    .all();

  const paidMonths = (payments.results ?? []).map((r) => r.month as string);
  const lastPayment = payments.results?.[0] ? mapPayment(payments.results[0]) : null;

  // Calculate owed months from lease_start to current month
  const owedMonths: string[] = [];
  if (unit.leaseStart) {
    const start = new Date(unit.leaseStart);
    const now = new Date();
    const current = new Date(now.getFullYear(), now.getMonth(), 1);
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);

    while (cursor <= current) {
      const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
      if (!paidMonths.includes(monthKey)) {
        owedMonths.push(monthKey);
      }
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  return {
    unit,
    monthsPaid: paidMonths,
    monthsOwed: owedMonths,
    totalOwed: owedMonths.length * unit.monthlyRent,
    lastPayment,
  };
}

/**
 * Find balance by subscriber (for chatbot — tenant may not know their unit ID).
 */
export async function getBalanceBySubscriber(
  tenantId: string,
  subscriberId: string,
  env: Env,
): Promise<UnitBalance | null> {
  const unitRow = await env.PLATFORM_DB.prepare(
    `SELECT * FROM tenant_units WHERE customer_id = ? AND tenant_id = ? AND status = 'active' LIMIT 1`,
  )
    .bind(subscriberId, tenantId)
    .first();

  if (!unitRow) return null;
  return getUnitBalance(tenantId, unitRow.id as string, env);
}

// ---------------------------------------------------------------------------
// Rent Payments
// ---------------------------------------------------------------------------

export async function recordRentPayment(
  tenantId: string,
  data: { unitId: string; customerId: string; month: string; amount: number; paymentId?: string; mpesaReceipt?: string },
  env: Env,
): Promise<RentPayment> {
  const id = generateEntityId("rpay");

  await env.PLATFORM_DB.prepare(
    `INSERT INTO rent_payments (id, tenant_id, unit_id, customer_id, month, amount, payment_id, mpesa_receipt, paid_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
  )
    .bind(id, tenantId, data.unitId, data.customerId, data.month, data.amount, data.paymentId ?? null, data.mpesaReceipt ?? null)
    .run();

  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM rent_payments WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first();

  return mapPayment(row!);
}

export async function getPaymentHistory(
  tenantId: string,
  unitId: string,
  env: Env,
  limit = 12,
): Promise<RentPayment[]> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM rent_payments WHERE unit_id = ? AND tenant_id = ? ORDER BY month DESC LIMIT ?`,
  )
    .bind(unitId, tenantId, limit)
    .all();

  return (rows.results ?? []).map(mapPayment);
}

// ---------------------------------------------------------------------------
// Rent Reminders
// ---------------------------------------------------------------------------

/**
 * Get units that need rent reminders today.
 * Returns units where reminder_day == today's day-of-month and status is active.
 */
export async function getUnitsNeedingRentReminder(
  env: Env,
): Promise<Array<TenantUnit & { tenantName: string; customerPhone: string | null }>> {
  const today = new Date();
  const dayOfMonth = today.getUTCDate();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT u.*, t.name as tenant_name, s.phone as customer_phone
     FROM tenant_units u
     JOIN tenants t ON u.tenant_id = t.id
     LEFT JOIN subscribers s ON u.customer_id = s.id
     WHERE u.reminder_day = ? AND u.status = 'active' AND u.customer_id IS NOT NULL
     AND u.id NOT IN (
       SELECT unit_id FROM rent_payments WHERE month = ?
     )`,
  )
    .bind(dayOfMonth, currentMonth)
    .all();

  return (rows.results ?? []).map((row) => ({
    ...mapUnit(row),
    tenantName: row.tenant_name as string,
    customerPhone: row.customer_phone as string | null,
  }));
}

/**
 * Get leases expiring within N days.
 */
export async function getExpiringLeases(
  env: Env,
  daysAhead = 30,
): Promise<Array<TenantUnit & { tenantName: string }>> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT u.*, t.name as tenant_name
     FROM tenant_units u
     JOIN tenants t ON u.tenant_id = t.id
     WHERE u.status = 'active' AND u.lease_end IS NOT NULL
     AND u.lease_end BETWEEN date('now') AND date('now', '+' || ? || ' days')
     ORDER BY u.lease_end ASC`,
  )
    .bind(daysAhead)
    .all();

  return (rows.results ?? []).map((row) => ({
    ...mapUnit(row),
    tenantName: row.tenant_name as string,
  }));
}

// ---------------------------------------------------------------------------
// Maintenance Tickets
// ---------------------------------------------------------------------------

export async function createMaintenanceTicket(
  tenantId: string,
  data: { unitId: string; subscriberId: string; subscriberPhone?: string; category: TicketCategory; description: string; priority?: TicketPriority },
  env: Env,
): Promise<MaintenanceTicket> {
  const id = generateEntityId("maint");

  await env.PLATFORM_DB.prepare(
    `INSERT INTO maintenance_tickets (id, tenant_id, unit_id, subscriber_id, subscriber_phone, category, description, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
  )
    .bind(id, tenantId, data.unitId, data.subscriberId, data.subscriberPhone ?? null, data.category, data.description, data.priority ?? "medium")
    .run();

  return (await getMaintenanceTicket(tenantId, id, env))!;
}

export async function getMaintenanceTicket(
  tenantId: string,
  ticketId: string,
  env: Env,
): Promise<MaintenanceTicket | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM maintenance_tickets WHERE id = ? AND tenant_id = ? LIMIT 1`,
  )
    .bind(ticketId, tenantId)
    .first();

  return row ? mapTicket(row) : null;
}

export async function updateTicketStatus(
  tenantId: string,
  ticketId: string,
  status: TicketStatus,
  env: Env,
): Promise<boolean> {
  const sets = ["status = ?"];
  const params: unknown[] = [status];

  if (status === "resolved" || status === "closed") {
    sets.push("resolved_at = datetime('now')");
  }

  params.push(ticketId, tenantId);

  const result = await env.PLATFORM_DB.prepare(
    `UPDATE maintenance_tickets SET ${sets.join(", ")} WHERE id = ? AND tenant_id = ?`,
  )
    .bind(...params)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

export async function getMaintenanceTickets(
  tenantId: string,
  env: Env,
  opts?: { unitId?: string; status?: TicketStatus; limit?: number; offset?: number },
): Promise<{ items: MaintenanceTicket[]; total: number }> {
  const where: string[] = ["tenant_id = ?"];
  const params: unknown[] = [tenantId];

  if (opts?.unitId) {
    where.push("unit_id = ?");
    params.push(opts.unitId);
  }
  if (opts?.status) {
    where.push("status = ?");
    params.push(opts.status);
  }

  const whereClause = where.join(" AND ");
  const limit = Math.min(opts?.limit ?? 20, 50);
  const offset = opts?.offset ?? 0;

  const countResult = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total FROM maintenance_tickets WHERE ${whereClause}`,
  )
    .bind(...params)
    .first<{ total: number }>();

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM maintenance_tickets WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, limit, offset)
    .all();

  return {
    items: (rows.results ?? []).map(mapTicket),
    total: countResult?.total ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

export function formatBalanceForChannel(
  balance: UnitBalance,
  _channel: "whatsapp" | "telegram" | "web",
): { text: string } {
  const { unit, totalOwed, monthsOwed, lastPayment } = balance;

  if (totalOwed === 0) {
    return {
      text: `✅ Unit ${unit.unitNumber} — All rent is up to date! No outstanding balance.`,
    };
  }

  const lines = [
    `🏢 Unit ${unit.unitNumber} — Rent Balance`,
    "",
    `💰 Monthly Rent: KES ${unit.monthlyRent.toLocaleString("en-KE")}`,
    `❌ Outstanding: KES ${totalOwed.toLocaleString("en-KE")}`,
    `📅 Months owed: ${monthsOwed.join(", ")}`,
  ];

  if (lastPayment) {
    lines.push("", `📝 Last payment: KES ${lastPayment.amount.toLocaleString("en-KE")} on ${lastPayment.paidAt.slice(0, 10)}`);
  }

  lines.push("", "💳 Pay via M-Pesa to clear your balance.");

  return { text: lines.join("\n") };
}

export function formatMaintenanceTicketForChannel(
  ticket: MaintenanceTicket,
  _channel: "whatsapp" | "telegram" | "web",
): { text: string } {
  const statusEmoji: Record<TicketStatus, string> = {
    open: "🔴",
    in_progress: "🟡",
    resolved: "🟢",
    closed: "⚪",
  };

  const lines = [
    `🔧 Maintenance Ticket #${ticket.id.slice(-6)}`,
    "",
    `${statusEmoji[ticket.status]} Status: ${ticket.status.replace("_", " ")}`,
    `🏷 Category: ${ticket.category}`,
    `⚡ Priority: ${ticket.priority}`,
    "",
    ticket.description,
  ];

  if (ticket.resolvedAt) {
    lines.push("", `✅ Resolved: ${ticket.resolvedAt.slice(0, 10)}`);
  }

  return { text: lines.join("\n") };
}

export function formatVacantUnitsForChannel(
  units: TenantUnit[],
  tenantName: string,
  channel: "whatsapp" | "telegram" | "web",
): { text: string; replyMarkup?: unknown } {
  if (units.length === 0) {
    return { text: "🏢 No vacant units available at the moment. Contact management for upcoming availability." };
  }

  const lines = [
    `🏢 ${tenantName} — Vacant Units`,
    "",
    ...units.map((u) => `• Unit ${u.unitNumber} — KES ${u.monthlyRent.toLocaleString("en-KE")}/mo (Deposit: KES ${u.securityDeposit.toLocaleString("en-KE")})`),
    "",
    "Interested? Reply with the unit number to inquire.",
  ];

  const text = lines.join("\n");

  if (channel === "telegram") {
    const buttons = units.slice(0, 8).map((u) => [
      { text: `Unit ${u.unitNumber} — KES ${u.monthlyRent.toLocaleString("en-KE")}`, callback_data: `unit_inq_${u.id}` },
    ]);
    return { text, replyMarkup: { inline_keyboard: buttons } };
  }

  return { text };
}

// ---------------------------------------------------------------------------
// Mapping Helpers
// ---------------------------------------------------------------------------

function mapUnit(row: Record<string, unknown>): TenantUnit {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    unitNumber: row.unit_number as string,
    customerId: row.customer_id as string | null,
    monthlyRent: Number(row.monthly_rent),
    securityDeposit: Number(row.security_deposit),
    leaseStart: row.lease_start as string | null,
    leaseEnd: row.lease_end as string | null,
    reminderDay: row.reminder_day as number,
    status: row.status as UnitStatus,
  };
}

function mapPayment(row: Record<string, unknown>): RentPayment {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    unitId: row.unit_id as string,
    customerId: row.customer_id as string,
    month: row.month as string,
    amount: Number(row.amount),
    paymentId: row.payment_id as string | null,
    mpesaReceipt: row.mpesa_receipt as string | null,
    paidAt: row.paid_at as string,
  };
}

function mapTicket(row: Record<string, unknown>): MaintenanceTicket {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    unitId: row.unit_id as string,
    subscriberId: row.subscriber_id as string,
    subscriberPhone: row.subscriber_phone as string | null,
    category: row.category as TicketCategory,
    description: row.description as string,
    priority: row.priority as TicketPriority,
    status: row.status as TicketStatus,
    resolvedAt: row.resolved_at as string | null,
    createdAt: row.created_at as string,
  };
}
