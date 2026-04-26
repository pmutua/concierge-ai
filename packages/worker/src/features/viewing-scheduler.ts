// =============================================================================
// Kynes MAP — Viewing Scheduler
// =============================================================================
// Schedule, confirm, cancel, and manage property viewings for real_estate.
// Slot availability, conflict checks, and channel-formatted confirmations.
// =============================================================================

import type { Env } from "../shared/types";
import { generateEntityId } from "../shared/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ViewingStatus = "scheduled" | "confirmed" | "completed" | "cancelled" | "no_show";

export interface PropertyViewing {
  id: string;
  tenantId: string;
  propertyId: string;
  subscriberId: string;
  subscriberPhone: string | null;
  subscriberName: string | null;
  viewingDate: string;
  viewingTime: string;
  status: ViewingStatus;
  agentNotes: string | null;
  createdAt: string;
}

export interface ScheduleViewingRequest {
  tenantId: string;
  propertyId: string;
  subscriberId: string;
  subscriberPhone?: string;
  subscriberName?: string;
  viewingDate: string;      // YYYY-MM-DD
  viewingTime: string;      // HH:MM
}

export interface TimeSlot {
  time: string;        // HH:MM
  available: boolean;
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

const DEFAULT_SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];
const MAX_VIEWINGS_PER_SLOT = 1;

export async function scheduleViewing(
  req: ScheduleViewingRequest,
  env: Env,
): Promise<{ viewing: PropertyViewing | null; error?: string }> {
  // Validate date is in the future
  const viewingDate = new Date(`${req.viewingDate}T${req.viewingTime}:00`);
  if (viewingDate <= new Date()) {
    return { viewing: null, error: "Viewing date must be in the future" };
  }

  // Validate day is Mon-Sat (0 = Sunday, 6 = Saturday)
  const dayOfWeek = viewingDate.getUTCDay();
  if (dayOfWeek === 0) {
    return { viewing: null, error: "Viewings are not available on Sundays. Please choose Monday to Saturday." };
  }

  // Check for time slot conflicts
  const existing = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as cnt FROM property_viewings
     WHERE property_id = ? AND viewing_date = ? AND viewing_time = ?
     AND status IN ('scheduled', 'confirmed')`,
  )
    .bind(req.propertyId, req.viewingDate, req.viewingTime)
    .first<{ cnt: number }>();

  if ((existing?.cnt ?? 0) >= MAX_VIEWINGS_PER_SLOT) {
    return { viewing: null, error: `The ${req.viewingTime} slot on ${req.viewingDate} is already booked. Please choose another time.` };
  }

  // Check subscriber doesn't already have an active viewing for this property
  const duplicate = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as cnt FROM property_viewings
     WHERE property_id = ? AND subscriber_id = ? AND status IN ('scheduled', 'confirmed')`,
  )
    .bind(req.propertyId, req.subscriberId)
    .first<{ cnt: number }>();

  if ((duplicate?.cnt ?? 0) > 0) {
    return { viewing: null, error: "You already have an active viewing scheduled for this property." };
  }

  const id = generateEntityId("vw");

  await env.PLATFORM_DB.prepare(
    `INSERT INTO property_viewings (id, tenant_id, property_id, subscriber_id, subscriber_phone, subscriber_name, viewing_date, viewing_time, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
  )
    .bind(id, req.tenantId, req.propertyId, req.subscriberId, req.subscriberPhone ?? null, req.subscriberName ?? null, req.viewingDate, req.viewingTime)
    .run();

  const viewing = await getViewing(req.tenantId, id, env);
  return { viewing };
}

export async function getAvailableSlots(
  _tenantId: string,
  propertyId: string,
  date: string,
  env: Env,
): Promise<TimeSlot[]> {
  // Don't show slots for Sundays
  const d = new Date(`${date}T00:00:00`);
  if (d.getUTCDay() === 0) return [];

  // Don't show past slots for today
  const now = new Date();
  const isToday = date === now.toISOString().slice(0, 10);

  const booked = await env.PLATFORM_DB.prepare(
    `SELECT viewing_time, COUNT(*) as cnt FROM property_viewings
     WHERE property_id = ? AND viewing_date = ? AND status IN ('scheduled', 'confirmed')
     GROUP BY viewing_time`,
  )
    .bind(propertyId, date)
    .all();

  const bookedMap = new Map<string, number>();
  for (const row of booked.results ?? []) {
    bookedMap.set(row.viewing_time as string, row.cnt as number);
  }

  return DEFAULT_SLOTS.map((time) => {
    const taken = bookedMap.get(time) ?? 0;
    const isPast = isToday && time <= `${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}`;
    return {
      time,
      available: taken < MAX_VIEWINGS_PER_SLOT && !isPast,
    };
  });
}

// ---------------------------------------------------------------------------
// Status Management
// ---------------------------------------------------------------------------

export async function confirmViewing(
  tenantId: string,
  viewingId: string,
  env: Env,
): Promise<boolean> {
  return updateViewingStatus(tenantId, viewingId, "confirmed", env);
}

export async function cancelViewing(
  tenantId: string,
  viewingId: string,
  env: Env,
): Promise<boolean> {
  return updateViewingStatus(tenantId, viewingId, "cancelled", env);
}

export async function completeViewing(
  tenantId: string,
  viewingId: string,
  notes: string | null,
  env: Env,
): Promise<boolean> {
  const sets = ["status = 'completed'"];
  const params: unknown[] = [];
  if (notes) {
    sets.push("agent_notes = ?");
    params.push(notes);
  }
  params.push(viewingId, tenantId);

  const result = await env.PLATFORM_DB.prepare(
    `UPDATE property_viewings SET ${sets.join(", ")} WHERE id = ? AND tenant_id = ?`,
  )
    .bind(...params)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

async function updateViewingStatus(
  tenantId: string,
  viewingId: string,
  status: ViewingStatus,
  env: Env,
): Promise<boolean> {
  const result = await env.PLATFORM_DB.prepare(
    `UPDATE property_viewings SET status = ? WHERE id = ? AND tenant_id = ? AND status IN ('scheduled', 'confirmed')`,
  )
    .bind(status, viewingId, tenantId)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function getViewing(
  tenantId: string,
  viewingId: string,
  env: Env,
): Promise<PropertyViewing | null> {
  const row = await env.PLATFORM_DB.prepare(
    `SELECT * FROM property_viewings WHERE id = ? AND tenant_id = ? LIMIT 1`,
  )
    .bind(viewingId, tenantId)
    .first();

  return row ? mapRow(row) : null;
}

export async function getUpcomingViewings(
  tenantId: string,
  env: Env,
  opts?: { propertyId?: string; subscriberId?: string; limit?: number },
): Promise<PropertyViewing[]> {
  const where: string[] = ["tenant_id = ?", "status IN ('scheduled', 'confirmed')", "viewing_date >= date('now')"];
  const params: unknown[] = [tenantId];

  if (opts?.propertyId) {
    where.push("property_id = ?");
    params.push(opts.propertyId);
  }
  if (opts?.subscriberId) {
    where.push("subscriber_id = ?");
    params.push(opts.subscriberId);
  }

  const limit = Math.min(opts?.limit ?? 20, 50);

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM property_viewings WHERE ${where.join(" AND ")} ORDER BY viewing_date ASC, viewing_time ASC LIMIT ?`,
  )
    .bind(...params, limit)
    .all();

  return (rows.results ?? []).map(mapRow);
}

export async function getViewings(
  tenantId: string,
  env: Env,
  opts?: { status?: ViewingStatus; limit?: number; offset?: number },
): Promise<{ items: PropertyViewing[]; total: number }> {
  const where: string[] = ["tenant_id = ?"];
  const params: unknown[] = [tenantId];

  if (opts?.status) {
    where.push("status = ?");
    params.push(opts.status);
  }

  const whereClause = where.join(" AND ");
  const limit = Math.min(opts?.limit ?? 20, 50);
  const offset = opts?.offset ?? 0;

  const countResult = await env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total FROM property_viewings WHERE ${whereClause}`,
  )
    .bind(...params)
    .first<{ total: number }>();

  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM property_viewings WHERE ${whereClause} ORDER BY viewing_date DESC, viewing_time DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, limit, offset)
    .all();

  return {
    items: (rows.results ?? []).map(mapRow),
    total: countResult?.total ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Reminder Helpers
// ---------------------------------------------------------------------------

/**
 * Get viewings happening tomorrow for sending reminders.
 */
export async function getViewingsForTomorrow(
  env: Env,
): Promise<PropertyViewing[]> {
  const rows = await env.PLATFORM_DB.prepare(
    `SELECT * FROM property_viewings
     WHERE viewing_date = date('now', '+1 day')
     AND status IN ('scheduled', 'confirmed')`,
  )
    .all();

  return (rows.results ?? []).map(mapRow);
}

// ---------------------------------------------------------------------------
// Channel Formatting
// ---------------------------------------------------------------------------

export function formatViewingConfirmation(
  viewing: PropertyViewing,
  propertyTitle: string,
  channel: "whatsapp" | "telegram" | "web",
): { text: string; replyMarkup?: unknown } {
  const lines = [
    "✅ Viewing Scheduled!",
    "",
    `🏠 ${propertyTitle}`,
    `📅 ${viewing.viewingDate}`,
    `🕐 ${viewing.viewingTime}`,
    "",
    "Please arrive 5 minutes early. Bring your National ID.",
  ];

  const text = lines.join("\n");

  if (channel === "telegram") {
    return {
      text,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: "❌ Cancel Viewing", callback_data: `vw_cancel_${viewing.id}` },
            { text: "📍 Get Directions", callback_data: `vw_dir_${viewing.id}` },
          ],
        ],
      },
    };
  }

  return { text };
}

export function formatAvailableSlots(
  slots: TimeSlot[],
  propertyTitle: string,
  date: string,
  channel: "whatsapp" | "telegram" | "web",
): { text: string; replyMarkup?: unknown } {
  const available = slots.filter((s) => s.available);

  if (available.length === 0) {
    return {
      text: `😔 No available viewing slots for ${propertyTitle} on ${date}. Please try another date (Mon-Sat).`,
    };
  }

  const lines = [
    `📅 Available slots for *${propertyTitle}* on ${date}:`,
    "",
    ...available.map((s) => `  🕐 ${s.time}`),
    "",
    "Reply with your preferred time to book.",
  ];

  const text = lines.join("\n");

  if (channel === "telegram") {
    const buttons = available.slice(0, 8).map((s) => [
      { text: `🕐 ${s.time}`, callback_data: `slot_${date}_${s.time}` },
    ]);
    return {
      text: text.replace(/\*/g, "<b>").replace(/<b>/g, "<b>"),
      replyMarkup: { inline_keyboard: buttons },
    };
  }

  return { text };
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

function mapRow(row: Record<string, unknown>): PropertyViewing {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    propertyId: row.property_id as string,
    subscriberId: row.subscriber_id as string,
    subscriberPhone: row.subscriber_phone as string | null,
    subscriberName: row.subscriber_name as string | null,
    viewingDate: row.viewing_date as string,
    viewingTime: row.viewing_time as string,
    status: row.status as ViewingStatus,
    agentNotes: row.agent_notes as string | null,
    createdAt: row.created_at as string,
  };
}
