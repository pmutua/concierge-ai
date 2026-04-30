// =============================================================================
// Concierge AI — SACCO & Chama Contribution Tracker
// =============================================================================
// Tracks group savings (SACCOs, chamas, investment circles) for Kenyan SMEs.
//
// Features:
//   - Create/manage chama groups with contribution schedules
//   - Track individual member contributions (pending, confirmed, missed, late)
//   - Auto-detect contributions from M-Pesa statement patterns
//   - Send reminders before due dates via WhatsApp/Telegram
//   - Monthly summary with balance trajectory
// =============================================================================

import type { Env } from "../shared/types";
import { log, generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChamaGroup {
  id: string;
  tenantId: string;
  name: string;
  contributionAmount: number;
  currency: string;
  frequency: "weekly" | "biweekly" | "monthly";
  nextDueDate: string | null;
  paybillOrTill: string | null;
  membersCount: number;
  status: "active" | "paused" | "closed";
}

export interface ChamaContribution {
  id: string;
  groupId: string;
  tenantId: string;
  memberName: string;
  memberPhone: string | null;
  amount: number;
  currency: string;
  mpesaRef: string | null;
  period: string;
  status: "pending" | "confirmed" | "missed" | "late";
  dueDate: string | null;
  paidAt: string | null;
}

export interface CreateGroupRequest {
  tenantId: string;
  name: string;
  contributionAmount: number;
  currency?: string;
  frequency: "weekly" | "biweekly" | "monthly";
  firstDueDate: string;
  paybillOrTill?: string;
  membersCount?: number;
}

export interface RecordContributionRequest {
  groupId: string;
  tenantId: string;
  memberName: string;
  memberPhone?: string;
  amount: number;
  mpesaRef?: string;
  period: string;
}

export interface ChamaSummary {
  group: ChamaGroup;
  totalCollected: number;
  totalExpected: number;
  collectionRate: number;
  upcomingDue: string | null;
  memberSummaries: MemberSummary[];
}

interface MemberSummary {
  memberName: string;
  totalPaid: number;
  totalExpected: number;
  missedCount: number;
  lastPayment: string | null;
}

// ---------------------------------------------------------------------------
// Group Management
// ---------------------------------------------------------------------------

export async function createChamaGroup(
  req: CreateGroupRequest,
  env: Env,
): Promise<ChamaGroup> {
  const id = generateEntityId("chm");
  const currency = req.currency ?? "KES";

  await env.PLATFORM_DB.prepare(
    `INSERT INTO chama_groups (id, tenant_id, name, contribution_amount, currency, frequency, next_due_date, paybill_or_till, members_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      req.tenantId,
      req.name,
      req.contributionAmount,
      currency,
      req.frequency,
      req.firstDueDate,
      req.paybillOrTill ?? null,
      req.membersCount ?? 0,
    )
    .run();

  return {
    id,
    tenantId: req.tenantId,
    name: req.name,
    contributionAmount: req.contributionAmount,
    currency,
    frequency: req.frequency,
    nextDueDate: req.firstDueDate,
    paybillOrTill: req.paybillOrTill ?? null,
    membersCount: req.membersCount ?? 0,
    status: "active",
  };
}

export async function listChamaGroups(
  tenantId: string,
  env: Env,
): Promise<ChamaGroup[]> {
  const rows = await env.PLATFORM_DB.prepare(
    "SELECT * FROM chama_groups WHERE tenant_id = ? ORDER BY created_at DESC",
  )
    .bind(tenantId)
    .all();

  return (rows.results ?? []).map(mapRowToGroup);
}

export async function getChamaGroup(
  tenantId: string,
  groupId: string,
  env: Env,
): Promise<ChamaGroup | null> {
  const row = await env.PLATFORM_DB.prepare(
    "SELECT * FROM chama_groups WHERE id = ? AND tenant_id = ?",
  )
    .bind(groupId, tenantId)
    .first();

  return row ? mapRowToGroup(row) : null;
}

// ---------------------------------------------------------------------------
// Contribution Management
// ---------------------------------------------------------------------------

export async function recordContribution(
  req: RecordContributionRequest,
  env: Env,
): Promise<ChamaContribution> {
  const id = generateEntityId("cont");

  // Check for duplicate (same group + member + period + mpesa ref)
  if (req.mpesaRef) {
    const existing = await env.PLATFORM_DB.prepare(
      "SELECT id FROM chama_contributions WHERE group_id = ? AND mpesa_ref = ?",
    )
      .bind(req.groupId, req.mpesaRef)
      .first();

    if (existing) {
      log("info", "Duplicate chama contribution detected", { mpesaRef: req.mpesaRef });
      return mapRowToContribution(existing);
    }
  }

  await env.PLATFORM_DB.prepare(
    `INSERT INTO chama_contributions (id, group_id, tenant_id, member_name, member_phone, amount, currency, mpesa_ref, period, status, paid_at)
     VALUES (?, ?, ?, ?, ?, ?, 'KES', ?, ?, 'confirmed', datetime('now'))`,
  )
    .bind(
      id,
      req.groupId,
      req.tenantId,
      req.memberName,
      req.memberPhone ?? null,
      req.amount,
      req.mpesaRef ?? null,
      req.period,
    )
    .run();

  return {
    id,
    groupId: req.groupId,
    tenantId: req.tenantId,
    memberName: req.memberName,
    memberPhone: req.memberPhone ?? null,
    amount: req.amount,
    currency: "KES",
    mpesaRef: req.mpesaRef ?? null,
    period: req.period,
    status: "confirmed",
    dueDate: null,
    paidAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Summary & Analytics
// ---------------------------------------------------------------------------

export async function getChamaSummary(
  tenantId: string,
  groupId: string,
  env: Env,
): Promise<ChamaSummary | null> {
  const group = await getChamaGroup(tenantId, groupId, env);
  if (!group) return null;

  // Get all contributions for this group
  const contributions = await env.PLATFORM_DB.prepare(
    "SELECT * FROM chama_contributions WHERE group_id = ? AND tenant_id = ? ORDER BY period DESC, member_name",
  )
    .bind(groupId, tenantId)
    .all();

  const allContributions = (contributions.results ?? []).map(mapRowToContribution);

  // Aggregate by member
  const memberMap = new Map<string, { paid: number; expected: number; missed: number; lastPayment: string | null }>();
  for (const c of allContributions) {
    const existing = memberMap.get(c.memberName) ?? { paid: 0, expected: 0, missed: 0, lastPayment: null };
    existing.expected += group.contributionAmount;
    if (c.status === "confirmed" || c.status === "late") {
      existing.paid += c.amount;
      if (!existing.lastPayment || (c.paidAt && c.paidAt > existing.lastPayment)) {
        existing.lastPayment = c.paidAt;
      }
    }
    if (c.status === "missed") existing.missed++;
    memberMap.set(c.memberName, existing);
  }

  const memberSummaries: MemberSummary[] = Array.from(memberMap.entries()).map(([name, data]) => ({
    memberName: name,
    totalPaid: data.paid,
    totalExpected: data.expected,
    missedCount: data.missed,
    lastPayment: data.lastPayment,
  }));

  const totalCollected = allContributions
    .filter((c) => c.status === "confirmed" || c.status === "late")
    .reduce((sum, c) => sum + c.amount, 0);

  const totalExpected = allContributions.length * group.contributionAmount;
  const collectionRate = totalExpected > 0 ? totalCollected / totalExpected : 0;

  return {
    group,
    totalCollected,
    totalExpected,
    collectionRate: Math.round(collectionRate * 100) / 100,
    upcomingDue: group.nextDueDate,
    memberSummaries,
  };
}

// ---------------------------------------------------------------------------
// Due Date Reminders
// ---------------------------------------------------------------------------

/**
 * Find groups with due dates within the next N days and return reminder messages.
 */
export async function getUpcomingReminders(
  tenantId: string,
  withinDays: number,
  env: Env,
): Promise<Array<{ group: ChamaGroup; message: string; messageSw: string }>> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM chama_groups
     WHERE tenant_id = ? AND status = 'active'
       AND next_due_date IS NOT NULL
       AND next_due_date <= date('now', '+' || ? || ' days')
       AND next_due_date >= date('now')
     ORDER BY next_due_date`,
  )
    .bind(tenantId, withinDays)
    .all();

  return (rows.results ?? []).map((row) => {
    const group = mapRowToGroup(row);
    const amount = formatKES(group.contributionAmount);
    return {
      group,
      message: `Reminder: ${group.name} contribution of ${amount} is due on ${group.nextDueDate}. ${group.paybillOrTill ? `Pay to: ${group.paybillOrTill}` : ""}`.trim(),
      messageSw: `Kumbusho: Mchango wa ${group.name} wa ${amount} unahitajika tarehe ${group.nextDueDate}. ${group.paybillOrTill ? `Lipa kwa: ${group.paybillOrTill}` : ""}`.trim(),
    };
  });
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

export function formatSummaryForChannel(
  summary: ChamaSummary,
  channel: "whatsapp" | "telegram" | "web",
): { text: string; replyMarkup?: unknown } {
  const { group, totalCollected, totalExpected, collectionRate, upcomingDue } = summary;
  const collected = formatKES(totalCollected);
  const expected = formatKES(totalExpected);
  const rate = `${Math.round(collectionRate * 100)}%`;

  if (channel === "telegram") {
    const lines = [
      `📊 <b>${group.name} Summary</b>`,
      "",
      `💰 Collected: <b>${collected}</b> / ${expected}`,
      `📈 Collection Rate: <b>${rate}</b>`,
      upcomingDue ? `📅 Next Due: <b>${upcomingDue}</b>` : "",
      "",
      `👥 Members: ${group.membersCount}`,
    ].filter(Boolean);

    return {
      text: lines.join("\n"),
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "💰 Record Payment", callback_data: `chama_pay_${group.id}` },
            { text: "📋 Member Details", callback_data: `chama_members_${group.id}` },
          ],
        ],
      },
    };
  }

  // WhatsApp / Web
  return {
    text: [
      `📊 *${group.name} Summary*`,
      "",
      `💰 Collected: *${collected}* / ${expected}`,
      `📈 Collection Rate: *${rate}*`,
      upcomingDue ? `📅 Next Due: *${upcomingDue}*` : "",
      `👥 Members: ${group.membersCount}`,
    ].filter(Boolean).join("\n"),
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapRowToGroup(row: Record<string, unknown>): ChamaGroup {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    name: row.name as string,
    contributionAmount: row.contribution_amount as number,
    currency: (row.currency as string) ?? "KES",
    frequency: row.frequency as ChamaGroup["frequency"],
    nextDueDate: (row.next_due_date as string) ?? null,
    paybillOrTill: (row.paybill_or_till as string) ?? null,
    membersCount: (row.members_count as number) ?? 0,
    status: (row.status as ChamaGroup["status"]) ?? "active",
  };
}

function mapRowToContribution(row: Record<string, unknown>): ChamaContribution {
  return {
    id: row.id as string,
    groupId: row.group_id as string,
    tenantId: row.tenant_id as string,
    memberName: row.member_name as string,
    memberPhone: (row.member_phone as string) ?? null,
    amount: row.amount as number,
    currency: (row.currency as string) ?? "KES",
    mpesaRef: (row.mpesa_ref as string) ?? null,
    period: row.period as string,
    status: (row.status as ChamaContribution["status"]) ?? "pending",
    dueDate: (row.due_date as string) ?? null,
    paidAt: (row.paid_at as string) ?? null,
  };
}

function formatKES(amount: number): string {
  return `KES ${amount.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
