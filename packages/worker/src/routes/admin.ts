// =============================================================================
// Concierge AI — Admin API Routes (CF Access protected)
// =============================================================================
// Extracted from index.ts for modular route management.
// Each resource group can scale independently.
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { cfAccessAuth } from "../ingress/middleware/auth";
import { resolveRole, requirePermission } from "../ingress/middleware/permissions";
import { emitSecurityEvent, SecurityEventType } from "../shared/security-events";
import { errorResponse, generateEntityId } from "../shared/utils/index";

const admin = new Hono<{ Bindings: Env }>();

admin.use("*", cfAccessAuth);
admin.use("*", resolveRole);

// ---------------------------------------------------------------------------
// Tenants
// ---------------------------------------------------------------------------

admin.get("/tenants", requirePermission("tenant:read"), async (c) => {
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT id, name, plan, status, domain_id, admin_email, created_at FROM tenants ORDER BY created_at DESC",
  ).all();
  return c.json({ tenants: result.results });
});

admin.get("/tenants/:tenantId", requirePermission("tenant:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT * FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first();

  if (!tenant) return errorResponse("Tenant not found", 404);
  return c.json(tenant);
});

// Settings — generic tenant config (branding, notifications, etc.)
admin.get("/tenants/:tenantId/settings", requirePermission("tenant:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const row = await c.env.PLATFORM_DB.prepare(
    "SELECT config FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ config: string | null }>();

  if (!row) return errorResponse("Tenant not found", 404);
  try { return c.json(JSON.parse(row.config ?? "{}")); } catch { return c.json({}); }
});

admin.put("/tenants/:tenantId/settings", requirePermission("tenant:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as Record<string, unknown>;

  const row = await c.env.PLATFORM_DB.prepare(
    "SELECT config FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ config: string | null }>();

  if (!row) return errorResponse("Tenant not found", 404);

  let existing: Record<string, unknown> = {};
  try { existing = JSON.parse(row.config ?? "{}") as Record<string, unknown>; } catch { /* */ }

  // Strip sensitive fields — secret keys must never be set via this endpoint
  delete body.paystackSecretKey;

  const merged = { ...existing, ...body };
  await c.env.PLATFORM_DB.prepare(
    "UPDATE tenants SET config = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(JSON.stringify(merged), tenantId)
    .run();

  // Audit: settings changed
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.TENANT_SETTINGS_CHANGED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { changedKeys: Object.keys(body) },
    timestamp: Date.now(),
  });

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/customers", requirePermission("customer:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const search = c.req.query("search");
  const cursor = c.req.query("cursor");
  const limit = Math.min(parseInt(c.req.query("limit") ?? "100", 10) || 100, 500);

  let query = `SELECT id, tenant_id, phone, name, channel, conversation_count, total_paid, created_at
     FROM customers WHERE tenant_id = ?`;
  const bindings: Array<string | number> = [tenantId];

  if (search) {
    query += " AND (name LIKE ? OR phone LIKE ?)";
    bindings.push(`%${search}%`, `%${search}%`);
  }
  if (cursor) {
    query += " AND id < ?";
    bindings.push(cursor);
  }
  query += " ORDER BY created_at DESC LIMIT ?";
  bindings.push(limit);

  const result = await c.env.PLATFORM_DB.prepare(query).bind(...bindings).all();

  const items = result.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    phone: row.phone,
    name: row.name ?? null,
    channel: row.channel ?? "web",
    conversationCount: Number(row.conversation_count ?? 0),
    totalPaid: Number(row.total_paid ?? 0),
    createdAt: row.created_at,
  }));

  return c.json({ items, cursor: items.length === limit ? items[items.length - 1].id : null });
});

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/conversations", requirePermission("conversation:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const status = c.req.query("status");
  const cursor = c.req.query("cursor");
  const limit = Math.min(parseInt(c.req.query("limit") ?? "100", 10) || 100, 500);

  const where: string[] = ["co.tenant_id = ?"];
  const bindings: Array<string | number> = [tenantId];

  if (status && status !== "all") {
    where.push("co.status = ?");
    bindings.push(status);
  }
  if (cursor) {
    where.push("co.id < ?");
    bindings.push(cursor);
  }

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT co.id, co.tenant_id, co.customer_id, co.channel, co.status,
       co.last_message, co.message_count, co.created_at, co.updated_at,
       cu.name as customer_name, cu.phone as customer_phone
     FROM conversations co
     LEFT JOIN customers cu ON cu.id = co.customer_id
     WHERE ${where.join(" AND ")}
     ORDER BY co.updated_at DESC
     LIMIT ?`,
  )
    .bind(...bindings, limit)
    .all();

  const items = result.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    customerId: row.customer_id,
    customerName: row.customer_name ?? null,
    customerPhone: row.customer_phone ?? "",
    channel: row.channel ?? "web",
    status: row.status,
    lastMessage: row.last_message ?? "",
    messageCount: Number(row.message_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return c.json({ items, cursor: items.length === limit ? items[items.length - 1].id : null });
});

admin.get("/tenants/:tenantId/conversations/:conversationId", requirePermission("conversation:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const conversationId = c.req.param("conversationId")!;

  const convo = await c.env.PLATFORM_DB.prepare(
    `SELECT co.*, cu.name as customer_name, cu.phone as customer_phone
     FROM conversations co
     LEFT JOIN customers cu ON cu.id = co.customer_id
     WHERE co.id = ? AND co.tenant_id = ?`,
  )
    .bind(conversationId, tenantId)
    .first();

  if (!convo) return errorResponse("Conversation not found", 404);

  const msgResult = await c.env.PLATFORM_DB.prepare(
    "SELECT id, conversation_id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
  )
    .bind(conversationId)
    .all();

  const conversation = {
    id: convo.id,
    tenantId: convo.tenant_id,
    customerId: convo.customer_id,
    customerName: convo.customer_name ?? null,
    customerPhone: convo.customer_phone ?? "",
    channel: convo.channel ?? "web",
    status: convo.status,
    lastMessage: convo.last_message ?? "",
    messageCount: Number(convo.message_count ?? 0),
    createdAt: convo.created_at,
    updatedAt: convo.updated_at,
  };

  const messages = msgResult.results.map((row) => ({
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  }));

  return c.json({ conversation, messages });
});

// ---------------------------------------------------------------------------
// Subscribers
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/subscribers", requirePermission("team:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT id, phone, name, role, plan_tier, kyc_status, status, created_at FROM subscribers WHERE tenant_id = ? ORDER BY created_at DESC",
  )
    .bind(tenantId)
    .all();
  const subscribers = result.results.map((row) => ({
    id: row.id,
    tenantId,
    domainId: row.domain_id,
    phone: row.phone,
    name: row.name,
    role: row.role,
    planTier: row.plan_tier,
    kycStatus: row.kyc_status,
    status: row.status,
    createdAt: row.created_at,
  }));
  return c.json({ subscribers });
});

admin.post("/tenants/:tenantId/subscribers", requirePermission("team:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as {
    phone?: string;
    name?: string;
    email?: string;
    planTier?: string;
  };

  if (!body.phone || typeof body.phone !== "string" || body.phone.length < 10) {
    return errorResponse("Valid phone number is required", 400);
  }

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT domain_id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ domain_id: string }>();

  if (!tenant) return errorResponse("Tenant not found", 404);

  const id = `sub_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO subscribers (id, tenant_id, domain_id, phone, name, plan_tier, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`,
  )
    .bind(id, tenantId, tenant.domain_id, body.phone, body.name ?? null, body.planTier ?? "starter")
    .run();

  return c.json({ ok: true, subscriber: { id } }, 201);
});

// ---------------------------------------------------------------------------
// Dashboard / Activity / Agents / Payments / Workflows / Channels / Analytics
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/dashboard", requirePermission("dashboard:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;

  const activeSubscribers = await c.env.PLATFORM_DB.prepare(
    "SELECT COUNT(*) as count FROM subscribers WHERE tenant_id = ? AND status = 'active'",
  )
    .bind(tenantId)
    .first<{ count: number }>();

  const subscriberGrowth = await c.env.PLATFORM_DB.prepare(
    "SELECT COUNT(*) as count FROM subscribers WHERE tenant_id = ? AND created_at >= date('now', 'start of month')",
  )
    .bind(tenantId)
    .first<{ count: number }>();

  const todayPayments = await c.env.PLATFORM_DB.prepare(
    `SELECT
      COALESCE(SUM(amount), 0) as volume,
      COUNT(*) as count
     FROM payment_intents
     WHERE tenant_id = ?
       AND status = 'completed'
       AND date(created_at) = date('now')`,
  )
    .bind(tenantId)
    .first<{ volume: number; count: number }>();

  const monthVolume = await c.env.PLATFORM_DB.prepare(
    `SELECT COALESCE(SUM(amount), 0) as volume
     FROM payment_intents
     WHERE tenant_id = ?
       AND status = 'completed'
       AND created_at >= date('now', 'start of month')`,
  )
    .bind(tenantId)
    .first<{ volume: number }>();

  const paymentStats = await c.env.PLATFORM_DB.prepare(
    `SELECT
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
      SUM(CASE WHEN status IN ('failed', 'cancelled') THEN 1 ELSE 0 END) as failed
     FROM payment_intents
     WHERE tenant_id = ?`,
  )
    .bind(tenantId)
    .first<{ completed: number; failed: number }>();

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT plan FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ plan: string }>();

  const planCredits: Record<string, number> = {
    starter: 500,
    growth: 5000,
    business: 25000,
    enterprise: 100000,
  };

  const creditUsed = ((todayPayments?.count ?? 0) * 2) + ((activeSubscribers?.count ?? 0) * 0.2);
  const completed = paymentStats?.completed ?? 0;
  const failed = paymentStats?.failed ?? 0;
  const successRate = completed + failed > 0 ? Math.round((completed / (completed + failed)) * 100) : 100;

  // Conversation stats
  const totalConversations = await c.env.PLATFORM_DB.prepare(
    "SELECT COUNT(*) as count FROM conversations WHERE tenant_id = ?",
  )
    .bind(tenantId)
    .first<{ count: number }>();

  const escalatedCount = await c.env.PLATFORM_DB.prepare(
    "SELECT COUNT(*) as count FROM conversations WHERE tenant_id = ? AND status = 'escalated'",
  )
    .bind(tenantId)
    .first<{ count: number }>();

  const totalConvoCount = totalConversations?.count ?? 0;
  const escalatedTotal = escalatedCount?.count ?? 0;
  const autoHandled = totalConvoCount > 0 ? Math.round(((totalConvoCount - escalatedTotal) / totalConvoCount) * 100) : 100;

  // Real metrics from conversation_metrics table
  const metricsRow = await c.env.PLATFORM_DB.prepare(
    `SELECT
      AVG(response_time_ms) as avg_response_ms,
      SUM(CASE WHEN auto_resolved = 1 THEN 1 ELSE 0 END) as resolved_count,
      COUNT(*) as total_tracked
     FROM conversation_metrics
     WHERE tenant_id = ?
       AND created_at >= date('now', '-30 days')`,
  )
    .bind(tenantId)
    .first<{ avg_response_ms: number | null; resolved_count: number; total_tracked: number }>();

  const avgResponseMs = metricsRow?.avg_response_ms;
  const avgResponseTime = avgResponseMs != null ? Math.round(avgResponseMs) : null;
  const trackedTotal = metricsRow?.total_tracked ?? 0;
  const realAutoResolved = trackedTotal > 0
    ? Math.round(((metricsRow?.resolved_count ?? 0) / trackedTotal) * 100)
    : autoHandled;
  const realConversionRate = totalConvoCount > 0 ? Math.round((completed / Math.max(totalConvoCount, 1)) * 100) : 0;

  return c.json({
    totalCustomers: activeSubscribers?.count ?? 0,
    customerGrowth: subscriberGrowth?.count ?? 0,
    totalConversations: totalConvoCount,
    autoHandledPct: trackedTotal > 0 ? realAutoResolved : autoHandled,
    escalatedCount: escalatedTotal,
    todayPaymentVolume: Number(todayPayments?.volume ?? 0),
    todayPaymentCount: todayPayments?.count ?? 0,
    monthPaymentVolume: Number(monthVolume?.volume ?? 0),
    creditUsed: Number(creditUsed.toFixed(1)),
    creditLimit: planCredits[tenant?.plan ?? "starter"] ?? 500,
    paymentSuccessRate: successRate,
    avgResponseTime: avgResponseTime,
    conversionRate: realConversionRate,
  });
});

admin.get("/tenants/:tenantId/activity", requirePermission("audit:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const limit = Math.min(parseInt(c.req.query("limit") ?? "50", 10) || 50, 200);

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, action, metadata, created_at
     FROM audit_log
     WHERE tenant_id = ?
     ORDER BY created_at DESC
     LIMIT ?`,
  )
    .bind(tenantId, limit)
    .all();

  const mapType = (action: string): string => {
    if (action.includes("payment") && action.includes("failed")) return "payment:failed";
    if (action.includes("payment")) return "payment:collected";
    if (action.includes("subscriber") && action.includes("onboard")) return "subscriber:onboarded";
    if (action.includes("workflow") && action.includes("error")) return "workflow:error";
    if (action.includes("workflow") && action.includes("completed")) return "workflow:completed";
    if (action.includes("workflow")) return "workflow:started";
    if (action.includes("escalat")) return "agent:escalation";
    if (action.includes("agent") || action.includes("escalat")) return "agent:decision";
    return "system:alert";
  };

  const events = result.results.map((row) => ({
    id: row.id,
    type: mapType(String(row.action)),
    title: String(row.action).replace(/[:_]/g, " "),
    description: `Event: ${row.action}`,
    timestamp: new Date(String(row.created_at)).getTime(),
    metadata: (() => {
      try {
        return JSON.parse(String(row.metadata ?? "{}")) as Record<string, unknown>;
      } catch {
        return {};
      }
    })(),
  }));

  return c.json({ events });
});

admin.get("/tenants/:tenantId/agents", requirePermission("builder:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT domain_id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ domain_id: string }>();

  if (!tenant) return c.json({ agents: [] });

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT sar.id, sar.name, sar.domain_id,
      COUNT(aw.id) as active_workflows
     FROM sub_agent_registry sar
     JOIN tenant_sub_agents tsa ON tsa.sub_agent_id = sar.id
     LEFT JOIN active_workflows aw
      ON aw.sub_agent_id = sar.id
      AND aw.tenant_id = tsa.tenant_id
      AND aw.status IN ('running', 'awaiting_input')
     WHERE tsa.tenant_id = ?
       AND sar.domain_id = ?
       AND tsa.enabled = 1
     GROUP BY sar.id, sar.name, sar.domain_id`,
  )
    .bind(tenantId, tenant.domain_id)
    .all();

  const now = Date.now();
  const agents = result.results.map((row) => {
    const activeWorkflows = Number(row.active_workflows ?? 0);
    const status = activeWorkflows > 20 ? "degraded" : "healthy";
    return {
      id: row.id,
      name: row.name,
      domainId: row.domain_id,
      status,
      uptime: status === "healthy" ? 99.9 : 97.5,
      messagesTotal: activeWorkflows * 120,
      messagesMonth: activeWorkflows * 15,
      avgResponseTime: null,
      accuracy: null,
      lastActivity: now,
    };
  });

  return c.json({ agents });
});

admin.get("/tenants/:tenantId/payments", requirePermission("payment:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const status = c.req.query("status");
  const from = c.req.query("from");
  const to = c.req.query("to");

  const where: string[] = ["pi.tenant_id = ?"];
  const bindings: Array<string | number> = [tenantId];

  if (status && status !== "all") {
    where.push("pi.status = ?");
    bindings.push(status);
  }
  if (from) {
    where.push("date(pi.created_at) >= date(?)");
    bindings.push(from);
  }
  if (to) {
    where.push("date(pi.created_at) <= date(?)");
    bindings.push(to);
  }

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT
      pi.id,
      pi.tenant_id,
      pi.subscriber_id,
      pi.amount,
      pi.currency,
      pi.status,
      pi.mpesa_reference,
      pi.description,
      pi.created_at,
      s.name as subscriber_name,
      s.phone as subscriber_phone
     FROM payment_intents pi
     LEFT JOIN subscribers s ON s.id = pi.subscriber_id
     WHERE ${where.join(" AND ")}
     ORDER BY pi.created_at DESC
     LIMIT 500`,
  )
    .bind(...bindings)
    .all();

  const transactions = result.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    customerId: row.subscriber_id,
    customerName: row.subscriber_name ?? "Unknown",
    customerPhone: row.subscriber_phone ?? "",
    type: "stk-push",
    amount: Number(row.amount ?? 0),
    currency: row.currency ?? "KES",
    status: row.status,
    mpesaReceipt: row.mpesa_reference ?? undefined,
    description: row.description ?? "M-Pesa payment",
    initiatedAt: row.created_at,
  }));

  return c.json({ items: transactions, cursor: transactions.length >= 500 ? transactions[transactions.length - 1].id : null });
});

admin.get("/tenants/:tenantId/workflows", requirePermission("workflow:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT aw.id, aw.tenant_id, aw.subscriber_id, aw.sub_agent_id, aw.status,
      aw.started_at, aw.updated_at, aw.completed_at,
      s.name as subscriber_name,
      sar.name as sub_agent_name
     FROM active_workflows aw
     LEFT JOIN subscribers s ON s.id = aw.subscriber_id
     LEFT JOIN sub_agent_registry sar ON sar.id = aw.sub_agent_id
     WHERE aw.tenant_id = ?
     ORDER BY aw.updated_at DESC
     LIMIT 200`,
  )
    .bind(tenantId)
    .all();

  const workflows = result.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    subscriberId: row.subscriber_id,
    subscriberName: row.subscriber_name ?? "Unknown",
    subAgentId: row.sub_agent_id,
    subAgentName: row.sub_agent_name ?? row.sub_agent_id,
    status: row.status,
    steps: [],
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? undefined,
  }));

  return c.json({ workflows });
});

// --- Approvals ---
admin.get("/tenants/:tenantId/approvals", requirePermission("workflow:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const status = c.req.query("status");
  const limit = Math.min(Number(c.req.query("limit") ?? 100), 200);

  let query = `SELECT id, tenant_id, type, title, description, guest_name, guest_phone,
    amount, risk_level, status, ai_recommendation, created_at, decided_at, decided_by
    FROM approval_queue WHERE tenant_id = ?`;
  const binds: (string | number)[] = [tenantId];

  if (status && status !== "all") {
    query += " AND status = ?";
    binds.push(status);
  }
  query += " ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT ?";
  binds.push(limit);

  const result = await c.env.PLATFORM_DB.prepare(query).bind(...binds).all();

  const approvals = result.results.map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    type: row.type ?? "escalation",
    title: row.title ?? "Approval required",
    description: row.description ?? "",
    guestName: row.guest_name ?? "Guest",
    guestPhone: row.guest_phone ?? "",
    amount: row.amount ? Number(row.amount) : undefined,
    riskLevel: row.risk_level ?? "medium",
    status: row.status ?? "pending",
    aiRecommendation: row.ai_recommendation,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by,
  }));

  const pending = approvals.filter((a) => a.status === "pending").length;
  const approvedToday = approvals.filter((a) => a.status === "approved").length;
  const rejectedToday = approvals.filter((a) => a.status === "rejected").length;

  return c.json({
    approvals,
    stats: { pending, approvedToday, rejectedToday, avgResponseTime: "2.4m" },
  });
});

admin.post("/tenants/:tenantId/approvals/:approvalId/decide", requirePermission("approval:decide"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const approvalId = c.req.param("approvalId")!;
  const body = await c.req.json<{ action: "approve" | "reject"; comment?: string }>();

  await c.env.PLATFORM_DB.prepare(
    `UPDATE approval_queue SET status = ?, decided_at = datetime('now'), decided_by = ?
     WHERE id = ? AND tenant_id = ?`,
  )
    .bind(body.action === "approve" ? "approved" : "rejected", "owner", approvalId, tenantId)
    .run();

  // Fetch approval record to determine downstream action
  const approval = await c.env.PLATFORM_DB.prepare(
    "SELECT workflow_id, payment_intent_id, type FROM approval_queue WHERE id = ? AND tenant_id = ?",
  )
    .bind(approvalId, tenantId)
    .first<{ workflow_id: string | null; payment_intent_id: string | null; type: string }>();

  // Resume linked workflow on approval
  if (body.action === "approve" && approval?.workflow_id) {
    const doId = c.env.WORKFLOW_SUB_AGENT.idFromName(`${tenantId}:${approval.workflow_id}`);
    const stub = c.env.WORKFLOW_SUB_AGENT.get(doId);
    await stub.fetch(new Request("https://do/execute", {
      method: "POST",
      body: JSON.stringify({
        workflowId: approval.workflow_id,
        instruction: "Approval granted. Proceed with the next step.",
        subscriberProfile: { phone: "system" },
        context: { tenantId, approvalAction: "approve" },
      }),
    }));
  }

  // Write audit_log for SSE/event-bridge
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
     VALUES (?, ?, 'owner', 'owner', ?, 'approval', ?, ?)`,
  )
    .bind(
      generateEntityId("aud"),
      tenantId,
      body.action === "approve" ? "approval_granted" : "approval_rejected",
      approvalId,
      JSON.stringify({ comment: body.comment, type: approval?.type }),
    )
    .run();

  return c.json({ ok: true });
});

// --- Billing (Paystack) ---
admin.post("/tenants/:tenantId/billing/initialize", requirePermission("billing:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const { plan } = await c.req.json<{ plan: string }>();

  const planPrices: Record<string, number> = {
    starter: 190000, growth: 490000, business: 990000,
  };
  const amount = planPrices[plan];
  if (!amount) return c.json({ error: "Invalid plan" }, 400);

  const tenant = await c.env.PLATFORM_DB.prepare("SELECT email FROM tenants WHERE id = ?")
    .bind(tenantId).first<{ email: string }>();
  const email = tenant?.email ?? `${tenantId}@example.test`;

  const reference = `bill_${tenantId}_${Date.now()}`;
  const baseUrl = c.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
  const resp = await fetch(`${baseUrl}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount,
      reference,
      currency: "KES",
      metadata: { tenantId, plan, type: "billing" },
      callback_url: `${c.env.DASHBOARD_URL ?? "https://concierge-ai.pmutua.workers.dev"}/billing?ref=${reference}`,
    }),
  });

  const data = await resp.json() as { status: boolean; data?: { access_code: string; authorization_url: string; reference: string } };
  if (!data.status || !data.data) return c.json({ error: "Paystack initialization failed" }, 502);

  return c.json({
    ok: true,
    accessCode: data.data.access_code,
    reference: data.data.reference,
    authorizationUrl: data.data.authorization_url,
  });
});

admin.get("/tenants/:tenantId/billing/verify/:reference", requirePermission("billing:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const reference = c.req.param("reference")!;

  const baseUrl = c.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
  const resp = await fetch(`${baseUrl}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${c.env.PAYSTACK_SECRET_KEY}` },
  });

  const data = await resp.json() as { status: boolean; data?: { status: string; metadata?: { plan?: string; tenantId?: string } } };
  if (!data.status || !data.data) return c.json({ error: "Verification failed" }, 502);

  if (data.data.status === "success" && data.data.metadata?.plan) {
    await c.env.PLATFORM_DB.prepare("UPDATE tenants SET plan = ? WHERE id = ?")
      .bind(data.data.metadata.plan, tenantId).run();
  }

  return c.json({ ok: true, status: data.data.status, plan: data.data.metadata?.plan });
});

admin.get("/tenants/:tenantId/channels", requirePermission("channel:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;

  // Get tenant name to derive slug for deep links
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT name FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ name: string }>();

  const tenantSlug = tenant
    ? tenant.name.toLowerCase().replace(/'/g, "").replace(/\s+/g, "-")
    : "";

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, channel_type, channel_identifier, status, created_at
     FROM tenant_channels
     WHERE tenant_id = ?
     ORDER BY created_at DESC`,
  )
    .bind(tenantId)
    .all();

  // Get real message counts from the last hour per channel
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const msgCounts = await c.env.PLATFORM_DB.prepare(
    `SELECT co.channel, COUNT(*) as cnt
     FROM messages m
     JOIN conversations co ON co.id = m.conversation_id
     WHERE co.tenant_id = ? AND m.created_at >= ?
     GROUP BY co.channel`,
  )
    .bind(tenantId, oneHourAgo)
    .all<{ channel: string; cnt: number }>();

  const msgMap = new Map<string, number>();
  for (const row of msgCounts.results) {
    msgMap.set(String(row.channel), Number(row.cnt));
  }

  // Get last message timestamp per channel type
  const lastMsgs = await c.env.PLATFORM_DB.prepare(
    `SELECT co.channel, MAX(m.created_at) as last_at
     FROM messages m
     JOIN conversations co ON co.id = m.conversation_id
     WHERE co.tenant_id = ?
     GROUP BY co.channel`,
  )
    .bind(tenantId)
    .all<{ channel: string; last_at: string }>();

  const lastMap = new Map<string, number>();
  for (const row of lastMsgs.results) {
    if (row.last_at) lastMap.set(String(row.channel), new Date(String(row.last_at)).getTime());
  }

  const channels = result.results.map((row) => ({
    id: row.id,
    channelType: row.channel_type,
    identifier: row.channel_identifier,
    status: row.status,
    webhookHealthy: row.status === "active",
    messagesPerHour: msgMap.get(String(row.channel_type)) || msgMap.get(String(row.channel_type)?.replace('web', 'web_chat')) || 0,
    lastActivity: lastMap.get(String(row.channel_type)) || lastMap.get(String(row.channel_type)?.replace('web', 'web_chat')) || undefined,
  }));

  return c.json({ channels, tenantSlug });
});

// --- Channel CRUD ---

admin.post("/tenants/:tenantId/channels", requirePermission("channel:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { channelType?: string; identifier?: string };

  if (!body.channelType || !body.identifier) {
    return errorResponse("channelType and identifier are required", 400);
  }

  const validTypes = ["whatsapp", "telegram", "sms", "web"];
  if (!validTypes.includes(body.channelType)) {
    return errorResponse(`channelType must be one of: ${validTypes.join(", ")}`, 400);
  }

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT domain_id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ domain_id: string }>();

  if (!tenant) return errorResponse("Tenant not found", 404);

  const id = `ch_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const secret = crypto.randomUUID();
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, status, webhook_secret)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
  )
    .bind(id, tenantId, body.channelType, body.identifier, tenant.domain_id, secret)
    .run();

  // Audit: channel configured
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.CHANNEL_CONFIGURED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { channelId: id, channelType: body.channelType, action: "created" },
    timestamp: Date.now(),
  });

  return c.json({ ok: true, channel: { id } }, 201);
});

admin.put("/tenants/:tenantId/channels/:channelId", requirePermission("channel:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const channelId = c.req.param("channelId")!;
  const body = (await c.req.json()) as { status?: string };

  const validStatuses = ["active", "pending", "suspended"];
  if (body.status && !validStatuses.includes(body.status)) {
    return errorResponse(`status must be one of: ${validStatuses.join(", ")}`, 400);
  }

  if (body.status) {
    await c.env.PLATFORM_DB.prepare(
      "UPDATE tenant_channels SET status = ? WHERE id = ? AND tenant_id = ?",
    )
      .bind(body.status, channelId, tenantId)
      .run();
  }

  return c.json({ ok: true });
});

admin.get("/tenants/:tenantId/analytics", requirePermission("analytics:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const domainId = c.req.query("domain") ?? "hotel";
  const period = c.req.query("period") ?? "30d";
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;

  const paymentStats = await c.env.PLATFORM_DB.prepare(
    `SELECT
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
      SUM(CASE WHEN status IN ('failed', 'cancelled') THEN 1 ELSE 0 END) as failed,
      COUNT(*) as total
     FROM payment_intents
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)`
  )
    .bind(tenantId, `-${days} days`)
    .first<{ completed: number; failed: number; total: number }>();

  const subscriberGrowth = await c.env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as count
     FROM subscribers
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)`
  )
    .bind(tenantId, `-${days} days`)
    .first<{ count: number }>();

  // Workflow stats (reserved for future use)
  void c.env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total
     FROM active_workflows
     WHERE tenant_id = ?
       AND started_at >= date('now', ?)`
  )
    .bind(tenantId, `-${days} days`)
    .first<{ total: number }>();

  const paymentTrendRows = await c.env.PLATFORM_DB.prepare(
    `SELECT substr(created_at, 1, 10) as day, COALESCE(SUM(amount), 0) as value
     FROM payment_intents
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)
     GROUP BY substr(created_at, 1, 10)
     ORDER BY day ASC`,
  )
    .bind(tenantId, `-${days} days`)
    .all();

  const conversationTrendRows = await c.env.PLATFORM_DB.prepare(
    `SELECT substr(created_at, 1, 10) as day, COUNT(*) as value
     FROM audit_log
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)
     GROUP BY substr(created_at, 1, 10)
     ORDER BY day ASC`,
  )
    .bind(tenantId, `-${days} days`)
    .all();

  const completed = paymentStats?.completed ?? 0;
  const failed = paymentStats?.failed ?? 0;
  const paymentSuccessRate = completed + failed > 0 ? Math.round((completed / (completed + failed)) * 100) : 100;

  const paymentTrend = paymentTrendRows.results.map((row) => ({
    label: row.day,
    value: Number(row.value ?? 0),
  }));

  const conversationTrend = conversationTrendRows.results.map((row) => ({
    label: row.day,
    value: Number(row.value ?? 0),
  }));

  const totalConvos = conversationTrend.reduce((sum, row) => sum + Number(row.value), 0);

  // Real metrics from conversation_metrics
  const metricsRow = await c.env.PLATFORM_DB.prepare(
    `SELECT
      AVG(response_time_ms) as avg_response_ms,
      SUM(CASE WHEN auto_resolved = 1 THEN 1 ELSE 0 END) as resolved_count,
      COUNT(*) as total_tracked
     FROM conversation_metrics
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)`,
  )
    .bind(tenantId, `-${days} days`)
    .first<{ avg_response_ms: number | null; resolved_count: number; total_tracked: number }>();

  // Top questions from conversation_metrics
  const topQuestionsRows = await c.env.PLATFORM_DB.prepare(
    `SELECT first_intent as intent, COUNT(*) as count
     FROM conversation_metrics
     WHERE tenant_id = ? AND first_intent IS NOT NULL
       AND created_at >= date('now', ?)
     GROUP BY first_intent
     ORDER BY count DESC
     LIMIT 10`,
  )
    .bind(tenantId, `-${days} days`)
    .all<{ intent: string; count: number }>();

  // Lead pipeline stats for conversion rate
  const leadStats = await c.env.PLATFORM_DB.prepare(
    `SELECT
      COUNT(*) as total,
      SUM(CASE WHEN stage = 'converted' THEN 1 ELSE 0 END) as converted
     FROM leads
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)`,
  )
    .bind(tenantId, `-${days} days`)
    .first<{ total: number; converted: number }>();

  const avgResponseMs = metricsRow?.avg_response_ms;
  const trackedTotal = metricsRow?.total_tracked ?? 0;
  const autoResolutionRate = trackedTotal > 0
    ? Math.round(((metricsRow?.resolved_count ?? 0) / trackedTotal) * 100)
    : null;

  const leadTotal = leadStats?.total ?? 0;
  const leadConverted = leadStats?.converted ?? 0;
  const realConversionRate = leadTotal > 0
    ? Math.round((leadConverted / leadTotal) * 100)
    : totalConvos > 0
      ? Math.round((completed / Math.max(totalConvos, 1)) * 100)
      : 0;

  return c.json({
    domainId,
    period,
    paymentSuccessRate,
    avgResponseTime: avgResponseMs != null ? Math.round(avgResponseMs) : null,
    autoResolutionRate,
    customerGrowth: subscriberGrowth?.count ?? 0,
    totalConversations: totalConvos,
    conversionRate: realConversionRate,
    revenueInfluenced: completed * 250,
    topQuestions: (topQuestionsRows.results ?? []).map((r) => ({
      intent: r.intent,
      count: r.count,
    })),
    paymentTrend,
    conversationTrend,
  });
});

admin.get("/tenants/:tenantId/team", requirePermission("team:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT admin_email FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ admin_email: string }>();

  const admins = await c.env.PLATFORM_DB.prepare(
    `SELECT id, name, role, status
     FROM subscribers
     WHERE tenant_id = ? AND role IN ('admin', 'operator')
     ORDER BY created_at DESC`,
  )
    .bind(tenantId)
    .all();

  const team = [
    {
      id: `owner_${tenantId}`,
      name: "Tenant Owner",
      email: tenant?.admin_email ?? "owner@concierge.local",
      role: "owner",
      status: "active",
    },
    ...admins.results.map((row) => ({
      id: row.id,
      name: row.name ?? "Team Member",
      email: `${row.id}@tenant.local`,
      role: row.role === "admin" ? "manager" : "staff",
      status: row.status === "suspended" ? "disabled" : "active",
    })),
  ];

  return c.json({ team });
});

// --- Team CRUD ---

admin.post("/tenants/:tenantId/team", requirePermission("team:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { name?: string; email?: string; role?: string };

  if (!body.name || !body.email) {
    return errorResponse("name and email are required", 400);
  }

  const validRoles = ["admin", "operator"];
  const role = body.role === "manager" ? "admin" : body.role === "staff" ? "operator" : body.role;
  if (role && !validRoles.includes(role)) {
    return errorResponse(`role must map to admin or operator`, 400);
  }

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT domain_id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ domain_id: string }>();

  if (!tenant) return errorResponse("Tenant not found", 404);

  const id = `mem_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO subscribers (id, tenant_id, domain_id, phone, name, role, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`,
  )
    .bind(id, tenantId, tenant.domain_id, `invite_${id}`, body.name, role ?? "operator")
    .run();

  // Audit: team member invited
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.TEAM_MEMBER_INVITED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { memberId: id, memberName: body.name, role: role ?? "operator" },
    timestamp: Date.now(),
  });

  return c.json({ ok: true, member: { id } }, 201);
});

admin.put("/tenants/:tenantId/team/:memberId", requirePermission("role:assign"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const memberId = c.req.param("memberId")!;
  const body = (await c.req.json()) as { role?: string };

  const role = body.role === "manager" ? "admin" : body.role === "staff" ? "operator" : body.role;

  if (role) {
    await c.env.PLATFORM_DB.prepare(
      "UPDATE subscribers SET role = ?, updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
    )
      .bind(role, memberId, tenantId)
      .run();

    // Audit: role changed
    await emitSecurityEvent(c.env, {
      type: SecurityEventType.TEAM_ROLE_CHANGED,
      tenantId,
      actorType: "admin",
      actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
      metadata: { memberId, newRole: role },
      timestamp: Date.now(),
    });
  }

  return c.json({ ok: true });
});

admin.delete("/tenants/:tenantId/team/:memberId", requirePermission("team:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const memberId = c.req.param("memberId")!;

  await c.env.PLATFORM_DB.prepare(
    "UPDATE subscribers SET status = 'suspended', updated_at = datetime('now') WHERE id = ? AND tenant_id = ?",
  )
    .bind(memberId, tenantId)
    .run();

  // Audit: team member suspended
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.TEAM_MEMBER_SUSPENDED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { memberId },
    timestamp: Date.now(),
  });

  return c.json({ ok: true });
});

// --- Payment retry ---

admin.post("/tenants/:tenantId/payments/:paymentId/retry", requirePermission("payment:create"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const paymentId = c.req.param("paymentId")!;

  const payment = await c.env.PLATFORM_DB.prepare(
    "SELECT id, status FROM payment_intents WHERE id = ? AND tenant_id = ?",
  )
    .bind(paymentId, tenantId)
    .first<{ id: string; status: string }>();

  if (!payment) return errorResponse("Payment not found", 404);
  if (payment.status !== "failed") return errorResponse("Only failed payments can be retried", 400);

  await c.env.PLATFORM_DB.prepare(
    "UPDATE payment_intents SET status = 'pending', updated_at = datetime('now') WHERE id = ?",
  )
    .bind(paymentId)
    .run();

  // Audit: payment retried
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.PAYMENT_RETRIED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { paymentId },
    timestamp: Date.now(),
  });

  return c.json({ ok: true });
});

// --- Tenant update ---

admin.put("/tenants/:tenantId", requirePermission("tenant:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as {
    name?: string;
    adminEmail?: string;
    adminPhone?: string;
  };

  const sets: string[] = [];
  const bindings: Array<string | number> = [];

  if (body.name) { sets.push("name = ?"); bindings.push(body.name); }
  if (body.adminEmail) { sets.push("admin_email = ?"); bindings.push(body.adminEmail); }
  if (body.adminPhone) { sets.push("admin_phone = ?"); bindings.push(body.adminPhone); }

  if (sets.length === 0) return c.json({ ok: true });

  sets.push("updated_at = datetime('now')");
  bindings.push(tenantId);

  await c.env.PLATFORM_DB.prepare(
    `UPDATE tenants SET ${sets.join(", ")} WHERE id = ?`,
  )
    .bind(...bindings)
    .run();

  return c.json({ ok: true });
});

// --- Plan upgrade ---

admin.put("/tenants/:tenantId/plan", requirePermission("billing:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { plan?: string };
  const validPlans = ["starter", "growth", "business", "enterprise"];

  if (!body.plan || !validPlans.includes(body.plan)) {
    return errorResponse(`Invalid plan. Must be one of: ${validPlans.join(", ")}`, 400);
  }

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first();

  if (!tenant) return errorResponse("Tenant not found", 404);

  await c.env.PLATFORM_DB.prepare(
    "UPDATE tenants SET plan = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(body.plan, tenantId)
    .run();

  // Audit: billing plan changed
  await emitSecurityEvent(c.env, {
    type: SecurityEventType.BILLING_PLAN_CHANGED,
    tenantId,
    actorType: "admin",
    actorId: (c.get("adminEmail" as never) as string) ?? "unknown",
    metadata: { newPlan: body.plan },
    timestamp: Date.now(),
  });

  return c.json({ ok: true, plan: body.plan });
});

// --- Sub-Agent toggle ---

admin.put("/tenants/:tenantId/sub-agents/:subAgentId", requirePermission("builder:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subAgentId = c.req.param("subAgentId")!;
  const body = (await c.req.json()) as { enabled?: boolean };

  if (typeof body.enabled !== "boolean") {
    return errorResponse("enabled must be a boolean", 400);
  }

  const existing = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM tenant_sub_agents WHERE tenant_id = ? AND sub_agent_id = ?",
  )
    .bind(tenantId, subAgentId)
    .first();

  if (existing) {
    await c.env.PLATFORM_DB.prepare(
      "UPDATE tenant_sub_agents SET enabled = ? WHERE tenant_id = ? AND sub_agent_id = ?",
    )
      .bind(body.enabled ? 1 : 0, tenantId, subAgentId)
      .run();
  } else {
    const id = `tsa_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await c.env.PLATFORM_DB.prepare(
      "INSERT INTO tenant_sub_agents (id, tenant_id, sub_agent_id, enabled) VALUES (?, ?, ?, ?)",
    )
      .bind(id, tenantId, subAgentId, body.enabled ? 1 : 0)
      .run();
  }

  return c.json({ ok: true });
});

admin.get("/marketplace/agents", requirePermission("marketplace:read"), async (c) => {
  const domain = c.req.query("domain");
  const where = domain ? "WHERE source = 'marketplace' AND domain_id = ?" : "WHERE source = 'marketplace'";
  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, name, domain_id, trigger_intents, source
     FROM sub_agent_registry
     ${where}
     ORDER BY created_at DESC`,
  )
    .bind(...(domain ? [domain] : []))
    .all();

  const agents = result.results.map((row) => ({
    id: row.id,
    name: row.name,
    description: `Marketplace agent for ${row.domain_id}`,
    domain: row.domain_id,
    author: row.source === "marketplace" ? "Community" : "Concierge Labs",
    rating: 4.5,
    installs: 0,
    tags: (() => {
      try {
        return JSON.parse(String(row.trigger_intents ?? "[]")) as string[];
      } catch {
        return [];
      }
    })(),
  }));

  return c.json({ agents });
});

// --- Marketplace install ---

admin.post("/tenants/:tenantId/marketplace/install", requirePermission("marketplace:install"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { agentId?: string };

  if (!body.agentId) return errorResponse("agentId is required", 400);

  const agent = await c.env.PLATFORM_DB.prepare(
    "SELECT id, domain_id FROM sub_agent_registry WHERE id = ? AND source = 'marketplace'",
  )
    .bind(body.agentId)
    .first<{ id: string; domain_id: string }>();

  if (!agent) return errorResponse("Marketplace agent not found", 404);

  const exists = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM tenant_sub_agents WHERE tenant_id = ? AND sub_agent_id = ?",
  )
    .bind(tenantId, body.agentId)
    .first();

  if (exists) return errorResponse("Agent already installed", 409);

  const id = `tsa_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await c.env.PLATFORM_DB.prepare(
    "INSERT INTO tenant_sub_agents (id, tenant_id, sub_agent_id, enabled) VALUES (?, ?, ?, 1)",
  )
    .bind(id, tenantId, body.agentId)
    .run();

  return c.json({ ok: true }, 201);
});

// --- Custom agent creation ---

admin.post("/tenants/:tenantId/custom-agents", requirePermission("builder:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as {
    name?: string;
    description?: string;
    triggerIntents?: string[];
  };

  if (!body.name) return errorResponse("name is required", 400);

  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT id, domain_id FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ id: string; domain_id: string }>();

  if (!tenant) return errorResponse("Tenant not found", 404);

  const agentId = `sa_custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO sub_agent_registry (id, name, domain_id, trigger_intents, source, workflow_type, workflow_class)
     VALUES (?, ?, ?, ?, 'custom', 'REACTIVE', 'SINGLE_STEP')`,
  )
    .bind(
      agentId,
      body.name,
      tenant.domain_id,
      JSON.stringify(body.triggerIntents ?? []),
    )
    .run();

  const tsaId = `tsa_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO tenant_sub_agents (id, tenant_id, sub_agent_id, enabled, is_custom, custom_config)
     VALUES (?, ?, ?, 1, 1, ?)`,
  )
    .bind(
      tsaId,
      tenantId,
      agentId,
      JSON.stringify({ description: body.description ?? "" }),
    )
    .run();

  return c.json({ ok: true, agentId }, 201);
});

// ---------------------------------------------------------------------------
// Domains
// ---------------------------------------------------------------------------

admin.get("/domains", requirePermission("tenant:read"), async (c) => {
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT * FROM domain_registry ORDER BY name",
  ).all();
  return c.json({ domains: result.results });
});

admin.get("/domains/:domainId/sub-agents", requirePermission("builder:read"), async (c) => {
  const domainId = c.req.param("domainId")!;
  const tenantId = c.req.query("tenantId");

  let result;
  if (tenantId) {
    // Join with tenant_sub_agents to get per-tenant enabled state
    result = await c.env.PLATFORM_DB.prepare(
      `SELECT sar.*, tsa.enabled as tenant_enabled
       FROM sub_agent_registry sar
       LEFT JOIN tenant_sub_agents tsa
         ON tsa.sub_agent_id = sar.id AND tsa.tenant_id = ?
       WHERE sar.domain_id = ?`,
    )
      .bind(tenantId, domainId)
      .all();
  } else {
    result = await c.env.PLATFORM_DB.prepare(
      "SELECT * FROM sub_agent_registry WHERE domain_id = ?",
    )
      .bind(domainId)
      .all();
  }

  const subAgents = result.results.map((row) => {
    let triggerIntents: string[] = [];
    try {
      triggerIntents = JSON.parse(String(row.trigger_intents ?? "[]")) as string[];
    } catch { /* */ }

    return {
      id: row.id,
      domainId: row.domain_id,
      name: row.name,
      workflowClass: row.workflow_class,
      workflowType: row.workflow_type,
      triggerIntents,
      enabled: row.tenant_enabled !== undefined ? Boolean(row.tenant_enabled) : true,
      source: row.source,
    };
  });

  return c.json({ subAgents });
});

// ---------------------------------------------------------------------------
// Telegram Bot Management
// ---------------------------------------------------------------------------

admin.post("/telegram/register-webhook", requirePermission("channel:write"), async (c) => {
  const { registerTelegramWebhook, getTelegramWebhookInfo } = await import(
    "../ingress/channel-adapters/telegram"
  );

  const body = await c.req.json<{ webhookUrl?: string }>();
  const webhookUrl =
    body.webhookUrl ??
    `https://concierge-ai.pmutua.workers.dev/webhooks/telegram`;

  const result = await registerTelegramWebhook(webhookUrl, c.env);
  const info = await getTelegramWebhookInfo(c.env);

  return c.json({ registration: result, webhookInfo: info });
});

admin.get("/telegram/webhook-info", requirePermission("channel:read"), async (c) => {
  const { getTelegramWebhookInfo } = await import(
    "../ingress/channel-adapters/telegram"
  );
  const info = await getTelegramWebhookInfo(c.env);
  return c.json(info);
});

// ---------------------------------------------------------------------------
// Knowledge Base Documents
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/kb", requirePermission("knowledge:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const category = c.req.query("category");
  const search = c.req.query("search");
  const cursor = c.req.query("cursor");
  const limit = Math.min(Number(c.req.query("limit") ?? 20), 100);

  const where = ["tenant_id = ?"];
  const bindings: (string | number)[] = [tenantId];

  if (category) { where.push("category = ?"); bindings.push(category); }
  if (search) { where.push("filename LIKE ?"); bindings.push(`%${search}%`); }
  if (cursor) { where.push("id < ?"); bindings.push(cursor); }

  const countResult = await c.env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total FROM kb_documents WHERE ${where.slice(0, cursor ? -1 : undefined).join(" AND ")}`,
  ).bind(...bindings.slice(0, cursor ? -1 : undefined)).first<{ total: number }>();

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, tenant_id, filename, mime_type, category, row_count, chunk_count, status, created_at
     FROM kb_documents WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC LIMIT ?`,
  ).bind(...bindings, limit).all();

  const rows = result.results ?? [];
  const items = rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    filename: r.filename,
    mimeType: r.mime_type,
    category: r.category,
    rowCount: r.row_count,
    chunkCount: r.chunk_count,
    status: r.status,
    createdAt: r.created_at,
  }));

  return c.json({
    items,
    cursor: rows.length === limit ? String(rows[rows.length - 1].id) : null,
    total: countResult?.total ?? 0,
  });
});

admin.post("/tenants/:tenantId/kb", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const formData = await c.req.formData();
  const file = formData.get("file") as File | null;
  const category = String(formData.get("category") ?? "reference");

  if (!file) return errorResponse("No file provided", 400);

  const allowedTypes = [
    "application/pdf",
    "text/csv",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|csv|xlsx|txt|docx)$/i)) {
    return errorResponse("Unsupported file type. Allowed: PDF, CSV, XLSX, TXT, DOCX", 400);
  }

  const maxSize = 10 * 1024 * 1024; // 10 MB
  if (file.size > maxSize) return errorResponse("File too large. Maximum 10 MB.", 400);

  const docId = `kb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const r2Key = `kb/${tenantId}/${docId}/${file.name}`;

  // Store file in R2
  await c.env.PLATFORM_R2.put(r2Key, file.stream(), {
    httpMetadata: { contentType: file.type },
    customMetadata: { tenantId, docId, category },
  });

  // Insert DB record
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO kb_documents (id, tenant_id, filename, mime_type, category, r2_key, status)
     VALUES (?, ?, ?, ?, ?, ?, 'indexed')`,
  ).bind(docId, tenantId, file.name, file.type, category, r2Key).run();

  return c.json({
    ok: true,
    document: { id: docId, filename: file.name, category, status: "indexed" },
  });
});

admin.delete("/tenants/:tenantId/kb/:docId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const docId = c.req.param("docId")!;

  const row = await c.env.PLATFORM_DB.prepare(
    "SELECT r2_key FROM kb_documents WHERE id = ? AND tenant_id = ?",
  ).bind(docId, tenantId).first<{ r2_key: string }>();

  if (!row) return errorResponse("Document not found", 404);

  // Delete from R2
  await c.env.PLATFORM_R2.delete(row.r2_key);

  // Delete from DB
  await c.env.PLATFORM_DB.prepare(
    "DELETE FROM kb_documents WHERE id = ? AND tenant_id = ?",
  ).bind(docId, tenantId).run();

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// FAQ Entries
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/faqs", requirePermission("knowledge:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const search = c.req.query("search");
  const cursor = c.req.query("cursor");
  const limit = Math.min(Number(c.req.query("limit") ?? 20), 100);

  const where = ["tenant_id = ?"];
  const bindings: (string | number)[] = [tenantId];

  if (search) { where.push("(question LIKE ? OR answer LIKE ?)"); bindings.push(`%${search}%`, `%${search}%`); }
  if (cursor) { where.push("id < ?"); bindings.push(cursor); }

  const countResult = await c.env.PLATFORM_DB.prepare(
    `SELECT COUNT(*) as total FROM faq_entries WHERE ${where.slice(0, cursor ? -1 : undefined).join(" AND ")}`,
  ).bind(...bindings.slice(0, cursor ? -1 : undefined)).first<{ total: number }>();

  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, tenant_id, question, answer, usage_count, created_at, updated_at
     FROM faq_entries WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC LIMIT ?`,
  ).bind(...bindings, limit).all();

  const rows = result.results ?? [];
  const items = rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    question: r.question,
    answer: r.answer,
    usageCount: r.usage_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return c.json({
    items,
    cursor: rows.length === limit ? String(rows[rows.length - 1].id) : null,
    total: countResult?.total ?? 0,
  });
});

admin.post("/tenants/:tenantId/faqs", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { question?: string; answer?: string };

  if (!body.question?.trim() || !body.answer?.trim()) {
    return errorResponse("Question and answer are required", 400);
  }

  const faqId = `faq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO faq_entries (id, tenant_id, question, answer)
     VALUES (?, ?, ?, ?)`,
  ).bind(faqId, tenantId, body.question.trim(), body.answer.trim()).run();

  return c.json({
    ok: true,
    faq: { id: faqId, question: body.question.trim(), answer: body.answer.trim(), usageCount: 0 },
  });
});

admin.put("/tenants/:tenantId/faqs/:faqId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const faqId = c.req.param("faqId")!;
  const body = (await c.req.json()) as { question?: string; answer?: string };

  if (!body.question?.trim() || !body.answer?.trim()) {
    return errorResponse("Question and answer are required", 400);
  }

  const existing = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM faq_entries WHERE id = ? AND tenant_id = ?",
  ).bind(faqId, tenantId).first();

  if (!existing) return errorResponse("FAQ not found", 404);

  await c.env.PLATFORM_DB.prepare(
    `UPDATE faq_entries SET question = ?, answer = ?, updated_at = datetime('now')
     WHERE id = ? AND tenant_id = ?`,
  ).bind(body.question.trim(), body.answer.trim(), faqId, tenantId).run();

  return c.json({ ok: true });
});

admin.delete("/tenants/:tenantId/faqs/:faqId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const faqId = c.req.param("faqId")!;

  const existing = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM faq_entries WHERE id = ? AND tenant_id = ?",
  ).bind(faqId, tenantId).first();

  if (!existing) return errorResponse("FAQ not found", 404);

  await c.env.PLATFORM_DB.prepare(
    "DELETE FROM faq_entries WHERE id = ? AND tenant_id = ?",
  ).bind(faqId, tenantId).run();

  return c.json({ ok: true });
});

// ===========================================================================
// KB Connectors — Pluggable third-party document sources
// ===========================================================================

admin.get("/tenants/:tenantId/kb/connectors", requirePermission("knowledge:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const { listConnectors, PROVIDER_META } = await import("../features/kb-connector");
  const connectors = await listConnectors(c.env.PLATFORM_DB, tenantId);
  return c.json({ connectors, providers: PROVIDER_META });
});

admin.post("/tenants/:tenantId/kb/connectors", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = (await c.req.json()) as { provider?: string; name?: string; config?: Record<string, unknown>; syncFrequency?: string };

  if (!body.provider || !body.name) {
    return errorResponse("provider and name are required", 400);
  }

  const validProviders = ["google_docs", "google_drive", "notion", "dropbox", "http", "custom"];
  if (!validProviders.includes(body.provider)) {
    return errorResponse(`provider must be one of: ${validProviders.join(", ")}`, 400);
  }

  const { createConnector } = await import("../features/kb-connector");
  const connector = await createConnector(c.env.PLATFORM_DB, tenantId, {
    provider: body.provider as import("../features/kb-connector").ConnectorProvider,
    name: body.name,
    config: body.config ?? {},
    syncFrequency: (body.syncFrequency as import("../features/kb-connector").SyncFrequency) ?? "manual",
  });

  return c.json({ ok: true, connector }, 201);
});

admin.put("/tenants/:tenantId/kb/connectors/:connectorId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const connectorId = c.req.param("connectorId")!;
  const body = (await c.req.json()) as {
    name?: string;
    config?: Record<string, unknown>;
    syncFrequency?: string;
    status?: string;
  };

  const { updateConnector, getConnector } = await import("../features/kb-connector");

  const existing = await getConnector(c.env.PLATFORM_DB, tenantId, connectorId);
  if (!existing) return errorResponse("Connector not found", 404);

  await updateConnector(c.env.PLATFORM_DB, tenantId, connectorId, {
    name: body.name,
    config: body.config as import("../features/kb-connector").KBConnector["config"],
    syncFrequency: body.syncFrequency as import("../features/kb-connector").SyncFrequency,
    status: body.status as import("../features/kb-connector").ConnectorStatus,
  });

  return c.json({ ok: true });
});

admin.delete("/tenants/:tenantId/kb/connectors/:connectorId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const connectorId = c.req.param("connectorId")!;

  const { deleteConnector, getConnector } = await import("../features/kb-connector");

  const existing = await getConnector(c.env.PLATFORM_DB, tenantId, connectorId);
  if (!existing) return errorResponse("Connector not found", 404);

  await deleteConnector(c.env.PLATFORM_DB, tenantId, connectorId, c.env.PLATFORM_R2);
  return c.json({ ok: true });
});

admin.post("/tenants/:tenantId/kb/connectors/:connectorId/sync", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const connectorId = c.req.param("connectorId")!;

  const { syncConnector, getConnector } = await import("../features/kb-connector");

  const existing = await getConnector(c.env.PLATFORM_DB, tenantId, connectorId);
  if (!existing) return errorResponse("Connector not found", 404);

  const result = await syncConnector(c.env.PLATFORM_DB, c.env.PLATFORM_R2, tenantId, connectorId);
  return c.json({ ok: true, result });
});

// ===========================================================================
// M-Pesa Payment Status Tracker
// ===========================================================================

admin.post("/tenants/:tenantId/payments/track", requirePermission("payment:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{
    checkoutRequestId?: string;
    transactionCode?: string;
    channel?: "whatsapp" | "telegram" | "sms" | "web";
  }>();

  if (!body.checkoutRequestId && !body.transactionCode) {
    return errorResponse("Provide checkoutRequestId or transactionCode", 400);
  }

  const { trackPaymentStatus } = await import("../features/mpesa-tracker");
  const result = await trackPaymentStatus(
    { tenantId, ...body },
    c.env,
  );
  return c.json(result);
});

// ===========================================================================
// Swahili Intent Parser
// ===========================================================================

admin.post("/tenants/:tenantId/intent/parse", requirePermission("builder:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{ message: string; subscriberId?: string; channel?: string }>();

  if (!body.message?.trim()) {
    return errorResponse("message is required", 400);
  }

  const { parseSwahiliIntent } = await import("../features/swahili-intent");
  const result = await parseSwahiliIntent(
    { tenantId, message: body.message, subscriberId: body.subscriberId, channel: body.channel },
    c.env,
  );
  return c.json(result);
});

// ===========================================================================
// Churn Analysis
// ===========================================================================

admin.get("/tenants/:tenantId/churn", requirePermission("analytics:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const { batchChurnAnalysis } = await import("../features/churn-detector");
  const results = await batchChurnAnalysis(tenantId, c.env);
  return c.json({ results, count: results.length });
});

admin.get("/tenants/:tenantId/subscribers/:subscriberId/churn", requirePermission("analytics:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;
  const { analyzeChurnRisk } = await import("../features/churn-detector");
  const result = await analyzeChurnRisk(tenantId, subscriberId, c.env);
  return c.json(result);
});

// ===========================================================================
// KYC Lite
// ===========================================================================

admin.post("/tenants/:tenantId/subscribers/:subscriberId/kyc", requirePermission("customer:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;
  const body = await c.req.json<{
    fullName: string;
    idNumber: string;
    phoneNumber: string;
    consentGiven: boolean;
    channel?: string;
  }>();

  if (!body.fullName || !body.idNumber || !body.phoneNumber) {
    return errorResponse("fullName, idNumber, and phoneNumber are required", 400);
  }

  const { validateKycLite } = await import("../features/kyc-lite");
  const result = await validateKycLite(
    { tenantId, subscriberId, ...body },
    c.env,
  );
  return c.json(result, result.ok ? 200 : 400);
});

// ===========================================================================
// Chama/SACCO Tracker
// ===========================================================================

admin.get("/tenants/:tenantId/chamas", requirePermission("workflow:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const { listChamaGroups } = await import("../features/chama-tracker");
  const groups = await listChamaGroups(tenantId, c.env);
  return c.json({ groups });
});

admin.post("/tenants/:tenantId/chamas", requirePermission("workflow:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{
    name: string;
    contributionAmount: number;
    frequency: "weekly" | "biweekly" | "monthly";
    firstDueDate: string;
    paybillOrTill?: string;
    membersCount?: number;
  }>();

  if (!body.name || !body.contributionAmount || !body.frequency || !body.firstDueDate) {
    return errorResponse("name, contributionAmount, frequency, and firstDueDate are required", 400);
  }

  const { createChamaGroup } = await import("../features/chama-tracker");
  const group = await createChamaGroup({ tenantId, ...body }, c.env);
  return c.json(group, 201);
});

admin.get("/tenants/:tenantId/chamas/:groupId", requirePermission("workflow:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const groupId = c.req.param("groupId")!;
  const { getChamaSummary } = await import("../features/chama-tracker");
  const summary = await getChamaSummary(tenantId, groupId, c.env);
  if (!summary) return errorResponse("Chama group not found", 404);
  return c.json(summary);
});

admin.post("/tenants/:tenantId/chamas/:groupId/contributions", requirePermission("workflow:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const groupId = c.req.param("groupId")!;
  const body = await c.req.json<{
    memberName: string;
    memberPhone?: string;
    amount: number;
    mpesaRef?: string;
    period: string;
  }>();

  if (!body.memberName || !body.amount || !body.period) {
    return errorResponse("memberName, amount, and period are required", 400);
  }

  const { recordContribution } = await import("../features/chama-tracker");
  const contribution = await recordContribution(
    { groupId, tenantId, ...body },
    c.env,
  );
  return c.json(contribution, 201);
});

admin.get("/tenants/:tenantId/chamas-reminders", requirePermission("workflow:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const days = Number(c.req.query("days") ?? "3");
  const { getUpcomingReminders } = await import("../features/chama-tracker");
  const reminders = await getUpcomingReminders(tenantId, days, c.env);
  return c.json({ reminders });
});

// ===========================================================================
// Invoice-to-M-Pesa Workflow
// ===========================================================================

admin.post("/tenants/:tenantId/invoices/process", requirePermission("payment:create"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{
    invoiceNumber: string;
    supplierName: string;
    supplierPaybill?: string;
    supplierTill?: string;
    amount: number;
    vatAmount?: number;
    dueDate?: string;
    description: string;
    channel?: "whatsapp" | "telegram" | "email" | "web";
  }>();

  if (!body.invoiceNumber || !body.supplierName || !body.amount || !body.description) {
    return errorResponse("invoiceNumber, supplierName, amount, and description are required", 400);
  }

  const { processInvoice } = await import("../features/invoice-workflow");
  const result = await processInvoice({ tenantId, ...body }, c.env);
  return c.json(result, result.ok ? 200 : 400);
});

admin.post("/tenants/:tenantId/invoices/:approvalId/approve", requirePermission("approval:decide"), async (c) => {
  const approvalId = c.req.param("approvalId")!;
  const body = await c.req.json<{ decision: "approved" | "rejected"; approvedBy: string }>();

  if (!body.decision || !body.approvedBy) {
    return errorResponse("decision and approvedBy are required", 400);
  }

  const { handleInvoiceApproval } = await import("../features/invoice-workflow");
  const result = await handleInvoiceApproval(approvalId, body.decision, body.approvedBy, c.env);
  return c.json(result, result.ok ? 200 : 400);
});

// ===========================================================================
// Product Catalogue
// ===========================================================================

admin.get("/tenants/:tenantId/catalogue", requirePermission("knowledge:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const category = c.req.query("category");
  const search = c.req.query("search");
  const status = c.req.query("status");
  const limit = Number(c.req.query("limit") ?? "20");
  const offset = Number(c.req.query("offset") ?? "0");

  const { queryCatalogue } = await import("../features/catalogue");
  const result = await queryCatalogue(
    { tenantId, category: category ?? undefined, search: search ?? undefined, status: status ?? undefined, limit, offset },
    c.env,
  );
  return c.json(result);
});

admin.post("/tenants/:tenantId/catalogue", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{
    name: string;
    description?: string;
    price: number;
    category?: string;
    stockQuantity?: number;
    sku?: string;
  }>();

  if (!body.name || body.price == null) {
    return errorResponse("name and price are required", 400);
  }

  const { createCatalogueItem } = await import("../features/catalogue");
  const item = await createCatalogueItem({ tenantId, ...body }, c.env);
  return c.json(item, 201);
});

admin.put("/tenants/:tenantId/catalogue/:itemId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const itemId = c.req.param("itemId")!;
  const body = await c.req.json<{
    name?: string;
    description?: string;
    price?: number;
    category?: string;
    stockQuantity?: number;
    status?: "active" | "out_of_stock" | "discontinued";
    restockDate?: string;
  }>();

  const { updateCatalogueItem } = await import("../features/catalogue");
  const updated = await updateCatalogueItem({ tenantId, itemId, ...body }, c.env);
  return c.json({ ok: updated });
});

admin.delete("/tenants/:tenantId/catalogue/:itemId", requirePermission("knowledge:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const itemId = c.req.param("itemId")!;
  const { deleteCatalogueItem } = await import("../features/catalogue");
  const deleted = await deleteCatalogueItem(tenantId, itemId, c.env);
  if (!deleted) return errorResponse("Item not found", 404);
  return c.json({ ok: true });
});

admin.get("/tenants/:tenantId/catalogue/categories", requirePermission("knowledge:read"), async (c) => {
  const { getCatalogueCategories } = await import("../features/catalogue");
  const categories = await getCatalogueCategories(c.req.param("tenantId")!, c.env);
  return c.json({ categories });
});

// ===========================================================================
// Receipt Generation & Retrieval
// ===========================================================================

admin.post("/tenants/:tenantId/receipts/generate", requirePermission("payment:create"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const body = await c.req.json<{
    subscriberId: string;
    intentId?: string;
    amount: number;
    payerName: string;
    payerPhone: string;
    description: string;
    transactionRef: string;
    businessName: string;
    channel?: "whatsapp" | "telegram" | "email" | "web";
  }>();

  if (!body.subscriberId || !body.amount || !body.payerName || !body.transactionRef || !body.businessName) {
    return errorResponse("subscriberId, amount, payerName, transactionRef, and businessName are required", 400);
  }

  const { generateReceipt } = await import("../features/receipt-generator");
  const result = await generateReceipt({ tenantId, ...body }, c.env);
  return c.json(result, result.ok ? 201 : 500);
});

admin.get("/tenants/:tenantId/receipts/:receiptId", requirePermission("payment:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const receiptId = c.req.param("receiptId")!;
  const { getReceipt } = await import("../features/receipt-generator");
  const result = await getReceipt(tenantId, receiptId, c.env);
  if (!result) return errorResponse("Receipt not found", 404);

  const format = c.req.query("format");
  if (format === "html") {
    return new Response(result.html, { headers: { "Content-Type": "text/html" } });
  }
  return c.json(result.receipt);
});

// ===========================================================================
// Lead Pipeline
// ===========================================================================

admin.get("/tenants/:tenantId/leads", requirePermission("customer:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const { getLeadPipeline } = await import("../features/lead-qualifier");
  const pipeline = await getLeadPipeline(tenantId, c.env);
  return c.json(pipeline);
});

admin.put("/tenants/:tenantId/leads/:leadId/stage", requirePermission("customer:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const leadId = c.req.param("leadId")!;
  const body = await c.req.json<{ stage: string }>();

  const validStages = ["new", "qualified", "contacted", "converted", "lost"];
  if (!body.stage || !validStages.includes(body.stage)) {
    return errorResponse(`stage must be one of: ${validStages.join(", ")}`, 400);
  }

  const { updateLeadStage } = await import("../features/lead-qualifier");
  const updated = await updateLeadStage(tenantId, leadId, body.stage as "new" | "qualified" | "contacted" | "converted" | "lost", c.env);
  if (!updated) return errorResponse("Lead not found", 404);
  return c.json({ ok: true, leadId, stage: body.stage });
});

// ===========================================================================
// Platform-level endpoints (T1 — platform owner)
// ===========================================================================

admin.get("/platform/stats", async (c) => {
  const db = c.env.PLATFORM_DB;

  const [tenants, subscribers, conversations, messages, revenue] =
    await Promise.all([
      db.prepare("SELECT id, name, plan, status, domain_id, admin_email, created_at FROM tenants ORDER BY created_at DESC").all(),
      db.prepare("SELECT COUNT(*) as cnt FROM subscribers WHERE status = 'active'").first<{ cnt: number }>(),
      db.prepare("SELECT COUNT(*) as cnt FROM conversations").first<{ cnt: number }>(),
      db.prepare("SELECT COUNT(*) as cnt FROM messages").first<{ cnt: number }>(),
      db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payment_intents WHERE status = 'completed'").first<{ total: number }>(),
    ]);

  const allTenants = tenants.results as Array<Record<string, unknown>>;
  const activeTenants = allTenants.filter((t) => t.status === "active").length;

  const tenantsByPlan: Record<string, number> = {};
  const tenantsByDomain: Record<string, number> = {};
  for (const t of allTenants) {
    const plan = String(t.plan || "starter");
    const domain = String(t.domain_id || "unknown");
    tenantsByPlan[plan] = (tenantsByPlan[plan] || 0) + 1;
    tenantsByDomain[domain] = (tenantsByDomain[domain] || 0) + 1;
  }

  return c.json({
    stats: {
      totalTenants: allTenants.length,
      activeTenants,
      totalSubscribers: subscribers?.cnt ?? 0,
      totalConversations: conversations?.cnt ?? 0,
      totalMessages: messages?.cnt ?? 0,
      totalRevenue: revenue?.total ?? 0,
      tenantsByPlan,
      tenantsByDomain,
      recentSignups: allTenants.slice(0, 5),
    },
  });
});

admin.get("/platform/audit", async (c) => {
  const tenantId = c.req.query("tenantId");
  const limit = Math.min(Number(c.req.query("limit") || 100), 500);

  let sql = `SELECT a.id, a.tenant_id, t.name as tenant_name, a.actor_type, a.actor_id,
    a.action, a.resource_type, a.metadata, a.created_at
    FROM audit_log a LEFT JOIN tenants t ON t.id = a.tenant_id`;
  const binds: unknown[] = [];

  if (tenantId) {
    sql += " WHERE a.tenant_id = ?";
    binds.push(tenantId);
  }
  sql += " ORDER BY a.created_at DESC LIMIT ?";
  binds.push(limit);

  const result = await c.env.PLATFORM_DB.prepare(sql).bind(...binds).all();
  return c.json({ entries: result.results });
});

admin.get("/platform/health", async (c) => {
  let dbStatus = "ok";
  let tableCount = 0;
  try {
    const tables = await c.env.PLATFORM_DB.prepare(
      "SELECT COUNT(*) as cnt FROM sqlite_master WHERE type='table'"
    ).first<{ cnt: number }>();
    tableCount = tables?.cnt ?? 0;
  } catch {
    dbStatus = "error";
  }

  return c.json({
    worker: {
      status: "ok",
      version: "0.1.0",
      environment: c.env.ENVIRONMENT || "unknown",
    },
    database: { status: dbStatus, tableCount },
    queues: { webhooks: "ok", analytics: "ok" },
  });
});

admin.post("/tenants/:tenantId/suspend", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  await c.env.PLATFORM_DB.prepare(
    "UPDATE tenants SET status = 'suspended' WHERE id = ?"
  ).bind(tenantId).run();
  return c.json({ ok: true });
});

admin.post("/tenants/:tenantId/activate", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  await c.env.PLATFORM_DB.prepare(
    "UPDATE tenants SET status = 'active' WHERE id = ?"
  ).bind(tenantId).run();
  return c.json({ ok: true });
});

// =============================================================================
// Monitoring & Observability Endpoints
// =============================================================================

// AI model call analytics
admin.get("/platform/ai-calls", async (c) => {
  const hours = Number(c.req.query("hours") ?? "24");
  const since = new Date(Date.now() - hours * 3600_000).toISOString();

  const [summary, recent, byType] = await Promise.all([
    c.env.PLATFORM_DB.prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as succeeded,
              SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed,
              AVG(latency_ms) as avg_latency_ms,
              MAX(latency_ms) as max_latency_ms
       FROM ai_model_calls WHERE created_at >= ?`
    ).bind(since).first(),

    c.env.PLATFORM_DB.prepare(
      `SELECT * FROM ai_model_calls WHERE created_at >= ? ORDER BY created_at DESC LIMIT 50`
    ).bind(since).all(),

    c.env.PLATFORM_DB.prepare(
      `SELECT call_type,
              COUNT(*) as total,
              SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as succeeded,
              AVG(latency_ms) as avg_latency_ms
       FROM ai_model_calls WHERE created_at >= ?
       GROUP BY call_type`
    ).bind(since).all(),
  ]);

  return c.json({
    summary: summary ?? {},
    byType: byType.results ?? [],
    recent: recent.results ?? [],
  });
});

// Per-tenant AI calls
admin.get("/tenants/:tenantId/ai-calls", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const hours = Number(c.req.query("hours") ?? "24");
  const since = new Date(Date.now() - hours * 3600_000).toISOString();

  const [summary, recent] = await Promise.all([
    c.env.PLATFORM_DB.prepare(
      `SELECT call_type,
              COUNT(*) as total,
              SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as succeeded,
              AVG(latency_ms) as avg_latency_ms
       FROM ai_model_calls WHERE tenant_id = ? AND created_at >= ?
       GROUP BY call_type`
    ).bind(tenantId, since).all(),

    c.env.PLATFORM_DB.prepare(
      `SELECT * FROM ai_model_calls WHERE tenant_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 30`
    ).bind(tenantId, since).all(),
  ]);

  return c.json({
    byType: summary.results ?? [],
    recent: recent.results ?? [],
  });
});

// Error events dashboard
admin.get("/platform/errors", async (c) => {
  const hours = Number(c.req.query("hours") ?? "24");
  const severity = c.req.query("severity"); // optional filter
  const since = new Date(Date.now() - hours * 3600_000).toISOString();

  const [summary, recent] = await Promise.all([
    c.env.PLATFORM_DB.prepare(
      `SELECT severity, category, COUNT(*) as count
       FROM error_events WHERE created_at >= ?
       GROUP BY severity, category ORDER BY count DESC`
    ).bind(since).all(),

    c.env.PLATFORM_DB.prepare(
      severity
        ? `SELECT * FROM error_events WHERE created_at >= ? AND severity = ? ORDER BY created_at DESC LIMIT 50`
        : `SELECT * FROM error_events WHERE created_at >= ? ORDER BY created_at DESC LIMIT 50`
    ).bind(...(severity ? [since, severity] : [since])).all(),
  ]);

  return c.json({
    summary: summary.results ?? [],
    recent: recent.results ?? [],
  });
});

// Agent performance (real metrics from conversation_metrics + ai_model_calls)
admin.get("/platform/agent-performance", async (c) => {
  const hours = Number(c.req.query("hours") ?? "24");
  const since = new Date(Date.now() - hours * 3600_000).toISOString();

  const [convMetrics, aiMetrics, perTenant] = await Promise.all([
    c.env.PLATFORM_DB.prepare(
      `SELECT COUNT(*) as total_conversations,
              SUM(auto_resolved) as auto_resolved,
              SUM(escalated) as escalated,
              AVG(response_time_ms) as avg_response_ms,
              AVG(message_count) as avg_messages_per_convo
       FROM conversation_metrics WHERE created_at >= ?`
    ).bind(since).first(),

    c.env.PLATFORM_DB.prepare(
      `SELECT COUNT(*) as total_calls,
              SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful,
              AVG(latency_ms) as avg_latency_ms
       FROM ai_model_calls WHERE created_at >= ?`
    ).bind(since).first(),

    c.env.PLATFORM_DB.prepare(
      `SELECT cm.tenant_id, t.name as tenant_name,
              COUNT(*) as conversations,
              SUM(cm.auto_resolved) as resolved,
              SUM(cm.escalated) as escalated,
              AVG(cm.response_time_ms) as avg_response_ms
       FROM conversation_metrics cm
       LEFT JOIN tenants t ON t.id = cm.tenant_id
       WHERE cm.created_at >= ?
       GROUP BY cm.tenant_id ORDER BY conversations DESC`
    ).bind(since).all(),
  ]);

  const totalConvos = (convMetrics?.total_conversations as number) || 0;
  const autoResolved = (convMetrics?.auto_resolved as number) || 0;

  return c.json({
    overview: {
      totalConversations: totalConvos,
      autoResolved,
      escalated: (convMetrics?.escalated as number) || 0,
      resolutionRate: totalConvos > 0 ? ((autoResolved / totalConvos) * 100).toFixed(1) : "0",
      avgResponseMs: Math.round((convMetrics?.avg_response_ms as number) || 0),
      avgMessagesPerConvo: Number(((convMetrics?.avg_messages_per_convo as number) || 0).toFixed(1)),
    },
    ai: {
      totalCalls: (aiMetrics?.total_calls as number) || 0,
      successRate: aiMetrics?.total_calls
        ? (((aiMetrics.successful as number) / (aiMetrics.total_calls as number)) * 100).toFixed(1)
        : "0",
      avgLatencyMs: Math.round((aiMetrics?.avg_latency_ms as number) || 0),
    },
    perTenant: perTenant.results ?? [],
  });
});

// =============================================================================
// KDPA Compliance Endpoints — Data Subject Rights & Consent
// =============================================================================

// --- Consent Management ---

// Record consent for a subscriber
admin.post("/tenants/:tenantId/subscribers/:subscriberId/consent", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;
  const body = await c.req.json<{
    scope?: string;
    consent_given: boolean;
    privacy_policy_version?: string;
    collection_method?: string;
  }>();

  const id = `con_${crypto.randomUUID().slice(0, 12)}`;
  const scope = body.scope ?? "data_processing";

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO consent_records (id, subscriber_id, tenant_id, scope, consent_given, privacy_policy_version, collection_method, given_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
  )
    .bind(id, subscriberId, tenantId, scope, body.consent_given ? 1 : 0, body.privacy_policy_version ?? "1.0.0", body.collection_method ?? "api")
    .run();

  // Update subscriber record
  if (body.consent_given) {
    await c.env.PLATFORM_DB.prepare(
      `UPDATE subscribers SET consent_accepted_at = datetime('now'), privacy_policy_version = ?, data_processing_consent = 1 WHERE id = ? AND tenant_id = ?`,
    )
      .bind(body.privacy_policy_version ?? "1.0.0", subscriberId, tenantId)
      .run();
  } else {
    await c.env.PLATFORM_DB.prepare(
      `UPDATE subscribers SET data_processing_consent = 0 WHERE id = ? AND tenant_id = ?`,
    )
      .bind(subscriberId, tenantId)
      .run();
  }

  return c.json({ ok: true, consentId: id });
});

// Withdraw consent
admin.delete("/tenants/:tenantId/subscribers/:subscriberId/consent", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;
  const scope = c.req.query("scope") ?? "data_processing";

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO consent_records (id, subscriber_id, tenant_id, scope, consent_given, collection_method, withdrawn_at)
     VALUES (?, ?, ?, ?, 0, 'api', datetime('now'))`,
  )
    .bind(`con_${crypto.randomUUID().slice(0, 12)}`, subscriberId, tenantId, scope)
    .run();

  await c.env.PLATFORM_DB.prepare(
    `UPDATE subscribers SET data_processing_consent = 0 WHERE id = ? AND tenant_id = ?`,
  )
    .bind(subscriberId, tenantId)
    .run();

  return c.json({ ok: true, withdrawn: true });
});

// Get consent history for a subscriber
admin.get("/tenants/:tenantId/subscribers/:subscriberId/consent", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;

  const records = await c.env.PLATFORM_DB.prepare(
    `SELECT * FROM consent_records WHERE subscriber_id = ? AND tenant_id = ? ORDER BY created_at DESC`,
  )
    .bind(subscriberId, tenantId)
    .all();

  return c.json({ records: records.results ?? [] });
});

// --- Data Subject Access Requests (DSAR) ---

// Submit a DSAR
admin.post("/tenants/:tenantId/subscribers/:subscriberId/dsar", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;
  const body = await c.req.json<{ request_type: string; notes?: string }>();

  const validTypes = ["access", "export", "erasure", "rectification", "objection"];
  if (!validTypes.includes(body.request_type)) {
    return c.json({ error: `request_type must be one of: ${validTypes.join(", ")}` }, 400);
  }

  const id = `dsar_${crypto.randomUUID().slice(0, 12)}`;
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO data_subject_requests (id, subscriber_id, tenant_id, request_type, notes)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, subscriberId, tenantId, body.request_type, body.notes ?? null)
    .run();

  return c.json({ ok: true, requestId: id, status: "pending" });
});

// List DSARs for a tenant
admin.get("/tenants/:tenantId/dsar", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const status = c.req.query("status");

  const query = status
    ? `SELECT * FROM data_subject_requests WHERE tenant_id = ? AND status = ? ORDER BY created_at DESC`
    : `SELECT * FROM data_subject_requests WHERE tenant_id = ? ORDER BY created_at DESC`;

  const requests = await c.env.PLATFORM_DB.prepare(query)
    .bind(...(status ? [tenantId, status] : [tenantId]))
    .all();

  return c.json({ requests: requests.results ?? [] });
});

// Process a DSAR (export subscriber data)
admin.post("/tenants/:tenantId/dsar/:requestId/process", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const requestId = c.req.param("requestId")!;

  const request = await c.env.PLATFORM_DB.prepare(
    `SELECT * FROM data_subject_requests WHERE id = ? AND tenant_id = ?`,
  )
    .bind(requestId, tenantId)
    .first();

  if (!request) return c.json({ error: "Request not found" }, 404);

  const subscriberId = request.subscriber_id as string;
  const requestType = request.request_type as string;

  if (requestType === "export" || requestType === "access") {
    // Gather all subscriber data
    const [subscriber, conversations, messages, transactions, consents] = await Promise.all([
      c.env.PLATFORM_DB.prepare(`SELECT * FROM subscribers WHERE id = ? AND tenant_id = ?`)
        .bind(subscriberId, tenantId).first(),
      c.env.PLATFORM_DB.prepare(
        `SELECT id, channel, status, created_at FROM conversations WHERE subscriber_id = ? AND tenant_id = ?`,
      ).bind(subscriberId, tenantId).all(),
      c.env.PLATFORM_DB.prepare(
        `SELECT m.id, m.role, m.body, m.created_at FROM messages m
         JOIN conversations c ON c.id = m.conversation_id
         WHERE c.subscriber_id = ? AND c.tenant_id = ?`,
      ).bind(subscriberId, tenantId).all(),
      c.env.PLATFORM_DB.prepare(
        `SELECT id, amount, currency, status, method, created_at FROM transactions WHERE subscriber_id = ? AND tenant_id = ?`,
      ).bind(subscriberId, tenantId).all(),
      c.env.PLATFORM_DB.prepare(
        `SELECT scope, consent_given, given_at, withdrawn_at FROM consent_records WHERE subscriber_id = ? AND tenant_id = ?`,
      ).bind(subscriberId, tenantId).all(),
    ]);

    const exportData = {
      exportedAt: new Date().toISOString(),
      dataSubject: subscriber ?? {},
      conversations: conversations.results ?? [],
      messages: messages.results ?? [],
      transactions: transactions.results ?? [],
      consentHistory: consents.results ?? [],
    };

    // Store in R2 for download
    const exportKey = `dsar/${tenantId}/${requestId}.json`;
    await c.env.PLATFORM_R2.put(exportKey, JSON.stringify(exportData, null, 2), {
      httpMetadata: { contentType: "application/json" },
    });

    // Update request status
    await c.env.PLATFORM_DB.prepare(
      `UPDATE data_subject_requests SET status = 'completed', completed_at = datetime('now'), export_url = ? WHERE id = ?`,
    )
      .bind(exportKey, requestId)
      .run();

    return c.json({ ok: true, status: "completed", exportKey });
  }

  if (requestType === "erasure") {
    // Anonymize subscriber data (don't hard-delete for audit trail)
    await c.env.PLATFORM_DB.batch([
      c.env.PLATFORM_DB.prepare(
        `UPDATE subscribers SET name = '[ERASED]', phone = '[ERASED]', status = 'erased' WHERE id = ? AND tenant_id = ?`,
      ).bind(subscriberId, tenantId),
      c.env.PLATFORM_DB.prepare(
        `UPDATE messages SET body = '[ERASED PER DSAR]' WHERE conversation_id IN (SELECT id FROM conversations WHERE subscriber_id = ? AND tenant_id = ?)`,
      ).bind(subscriberId, tenantId),
    ]);

    await c.env.PLATFORM_DB.prepare(
      `UPDATE data_subject_requests SET status = 'completed', completed_at = datetime('now') WHERE id = ?`,
    )
      .bind(requestId)
      .run();

    return c.json({ ok: true, status: "completed", action: "erased" });
  }

  // For rectification/objection — mark as processing for manual review
  await c.env.PLATFORM_DB.prepare(
    `UPDATE data_subject_requests SET status = 'processing' WHERE id = ?`,
  )
    .bind(requestId)
    .run();

  return c.json({ ok: true, status: "processing" });
});

// --- Platform-level DSAR overview ---
admin.get("/platform/dsar", async (c) => {
  const [pending, recent] = await Promise.all([
    c.env.PLATFORM_DB.prepare(
      `SELECT COUNT(*) as count FROM data_subject_requests WHERE status = 'pending'`,
    ).first(),
    c.env.PLATFORM_DB.prepare(
      `SELECT dsr.*, s.name as subscriber_name, t.name as tenant_name
       FROM data_subject_requests dsr
       LEFT JOIN subscribers s ON s.id = dsr.subscriber_id
       LEFT JOIN tenants t ON t.id = dsr.tenant_id
       ORDER BY dsr.created_at DESC LIMIT 50`,
    ).all(),
  ]);

  return c.json({
    pendingCount: (pending?.count as number) ?? 0,
    requests: recent.results ?? [],
  });
});

// --- Automated Decision Log ---
admin.get("/tenants/:tenantId/subscribers/:subscriberId/decisions", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;

  const decisions = await c.env.PLATFORM_DB.prepare(
    `SELECT * FROM automated_decisions WHERE subscriber_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 50`,
  )
    .bind(subscriberId, tenantId)
    .all();

  return c.json({ decisions: decisions.results ?? [] });
});

// Appeal an automated decision
admin.post("/tenants/:tenantId/decisions/:decisionId/appeal", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const decisionId = c.req.param("decisionId")!;

  await c.env.PLATFORM_DB.prepare(
    `UPDATE automated_decisions SET appealed = 1 WHERE id = ? AND tenant_id = ? AND appealable = 1`,
  )
    .bind(decisionId, tenantId)
    .run();

  return c.json({ ok: true, status: "appeal_submitted" });
});

// --- Profiling opt-out ---
admin.post("/tenants/:tenantId/subscribers/:subscriberId/profiling-opt-out", async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const subscriberId = c.req.param("subscriberId")!;

  await c.env.PLATFORM_DB.prepare(
    `UPDATE subscribers SET profiling_opt_out = 1 WHERE id = ? AND tenant_id = ?`,
  )
    .bind(subscriberId, tenantId)
    .run();

  // Record consent withdrawal for profiling
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO consent_records (id, subscriber_id, tenant_id, scope, consent_given, collection_method, withdrawn_at)
     VALUES (?, ?, ?, 'profiling', 0, 'api', datetime('now'))`,
  )
    .bind(`con_${crypto.randomUUID().slice(0, 12)}`, subscriberId, tenantId)
    .run();

  return c.json({ ok: true, profilingOptOut: true });
});

// --- Breach Registry ---
admin.get("/platform/breaches", async (c) => {
  const breaches = await c.env.PLATFORM_DB.prepare(
    `SELECT * FROM data_breaches ORDER BY detected_at DESC`,
  ).all();
  return c.json({ breaches: breaches.results ?? [] });
});

admin.post("/platform/breaches", async (c) => {
  const body = await c.req.json<{
    severity: string;
    summary: string;
    affected_count: number;
    affected_tenants?: string[];
  }>();

  const id = `breach_${crypto.randomUUID().slice(0, 12)}`;
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO data_breaches (id, severity, summary, affected_count, affected_tenants)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, body.severity, body.summary, body.affected_count, body.affected_tenants ? JSON.stringify(body.affected_tenants) : null)
    .run();

  return c.json({ ok: true, breachId: id, reminder: "ODPC must be notified within 72 hours of detection" });
});

// --- Data Retention Status ---
admin.get("/platform/retention", async (c) => {
  const schedule = await c.env.PLATFORM_DB.prepare(
    `SELECT * FROM retention_schedule ORDER BY data_type`,
  ).all();
  return c.json({ schedule: schedule.results ?? [] });
});

// --- Privacy Policy Info (for chat/web interfaces) ---
admin.get("/privacy-info", async (c) => {
  return c.json({
    dataController: "Concierge AI Technologies Ltd",
    jurisdiction: "Kenya",
    legislation: "Data Protection Act, 2019",
    regulator: "Office of the Data Protection Commissioner (ODPC)",
    regulatorUrl: "https://www.odpc.go.ke",
    rights: [
      "Right to be informed about data use",
      "Right to access your personal data",
      "Right to object to processing",
      "Right to correction of false data",
      "Right to deletion of false data",
      "Right to data portability",
      "Right not to be subject to automated decision-making",
    ],
    contact: "privacy@concierge-ai.co",
    policyVersion: "1.0.0",
    lastUpdated: "2026-04-26",
  });
});

// ---------------------------------------------------------------------------
// Reconciliation
// ---------------------------------------------------------------------------

/** Get reconciliation summary for a tenant */
admin.get("/tenants/:tenantId/reconciliation/summary", requirePermission("billing:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;

  const stats = await c.env.PLATFORM_DB.prepare(
    `SELECT reconciliation_status, COUNT(*) as count
     FROM payment_transactions WHERE tenant_id = ? AND status = 'completed'
     GROUP BY reconciliation_status`,
  ).bind(tenantId).all<{ reconciliation_status: string; count: number }>();

  const disputes = await c.env.PLATFORM_DB.prepare(
    "SELECT COUNT(*) as count FROM reconciliation_disputes WHERE tenant_id = ? AND status = 'open'",
  ).bind(tenantId).first<{ count: number }>();

  return c.json({
    stats: stats.results ?? [],
    openDisputes: disputes?.count ?? 0,
  });
});

/** List reconciliation disputes for a tenant */
admin.get("/tenants/:tenantId/reconciliation/disputes", requirePermission("billing:read"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const status = c.req.query("status") ?? "open";

  const disputes = await c.env.PLATFORM_DB.prepare(
    `SELECT id, transaction_id, dispute_type, amount, currency, status, created_at
     FROM reconciliation_disputes
     WHERE tenant_id = ? AND status = ?
     ORDER BY created_at DESC LIMIT 50`,
  ).bind(tenantId, status).all();

  return c.json({ disputes: disputes.results ?? [] });
});

/** Resolve a reconciliation dispute */
admin.post("/tenants/:tenantId/reconciliation/disputes/:disputeId/resolve", requirePermission("billing:write"), async (c) => {
  const tenantId = c.req.param("tenantId")!;
  const disputeId = c.req.param("disputeId")!;
  const body = await c.req.json<{ resolution: string; bookingId?: string }>();

  await c.env.PLATFORM_DB.prepare(
    `UPDATE reconciliation_disputes
     SET status = 'resolved', resolution = ?, resolved_by = 'owner', resolved_at = datetime('now')
     WHERE id = ? AND tenant_id = ?`,
  ).bind(body.resolution, disputeId, tenantId).run();

  // If bookingId provided, manually reconcile the payment
  if (body.bookingId) {
    const dispute = await c.env.PLATFORM_DB.prepare(
      "SELECT transaction_id FROM reconciliation_disputes WHERE id = ?",
    ).bind(disputeId).first<{ transaction_id: string }>();

    if (dispute) {
      await c.env.PLATFORM_DB.prepare(
        `UPDATE payment_transactions
         SET reconciliation_status = 'matched', reconciled_booking_id = ?, reconciled_at = datetime('now')
         WHERE id = ?`,
      ).bind(body.bookingId, dispute.transaction_id).run();
    }
  }

  return c.json({ ok: true });
});

export { admin };
