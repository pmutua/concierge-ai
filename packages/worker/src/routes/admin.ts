// =============================================================================
// Kynes MAP — Admin API Routes (CF Access protected)
// =============================================================================
// Extracted from index.ts for modular route management.
// Each resource group can scale independently.
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { cfAccessAuth } from "../ingress/middleware/auth";
import { errorResponse } from "../shared/utils/index";

const admin = new Hono<{ Bindings: Env }>();

admin.use("*", cfAccessAuth);

// ---------------------------------------------------------------------------
// Tenants
// ---------------------------------------------------------------------------

admin.get("/tenants", async (c) => {
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT id, name, plan, status, domain_id, admin_email, created_at FROM tenants ORDER BY created_at DESC",
  ).all();
  return c.json({ tenants: result.results });
});

admin.get("/tenants/:tenantId", async (c) => {
  const tenantId = c.req.param("tenantId");
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT * FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first();

  if (!tenant) return errorResponse("Tenant not found", 404);
  return c.json(tenant);
});

admin.get("/tenants/:tenantId/settings", async (c) => {
  const tenantId = c.req.param("tenantId");
  const row = await c.env.PLATFORM_DB.prepare(
    "SELECT config FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ config: string | null }>();

  if (!row) return errorResponse("Tenant not found", 404);

  let config: Record<string, unknown> = {};
  try {
    config = row.config ? (JSON.parse(row.config) as Record<string, unknown>) : {};
  } catch {
    config = {};
  }

  return c.json({
    copilotApprovalCooldownSeconds: Number(config.copilotApprovalCooldownSeconds ?? 5),
  });
});

admin.put("/tenants/:tenantId/settings", async (c) => {
  const tenantId = c.req.param("tenantId");
  const body = (await c.req.json()) as { copilotApprovalCooldownSeconds?: number };

  const cooldownRaw = Number(body.copilotApprovalCooldownSeconds ?? NaN);
  if (!Number.isFinite(cooldownRaw) || cooldownRaw < 1 || cooldownRaw > 60) {
    return errorResponse("copilotApprovalCooldownSeconds must be between 1 and 60", 400);
  }
  const cooldown = Math.floor(cooldownRaw);

  const row = await c.env.PLATFORM_DB.prepare(
    "SELECT config FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ config: string | null }>();

  if (!row) return errorResponse("Tenant not found", 404);

  let config: Record<string, unknown> = {};
  try {
    config = row.config ? (JSON.parse(row.config) as Record<string, unknown>) : {};
  } catch {
    config = {};
  }

  const updatedConfig = {
    ...config,
    copilotApprovalCooldownSeconds: cooldown,
  };

  await c.env.PLATFORM_DB.prepare(
    "UPDATE tenants SET config = ?, updated_at = datetime('now') WHERE id = ?",
  )
    .bind(JSON.stringify(updatedConfig), tenantId)
    .run();

  const adminEmail = c.get("adminEmail" as never) as string | undefined;
  void c.env.WEBHOOK_QUEUE.send({
    type: "copilot:settings_updated",
    tenantId,
    actorType: "admin",
    actorId: adminEmail ?? "unknown",
    copilotApprovalCooldownSeconds: cooldown,
    timestamp: Date.now(),
  }).catch(() => {});

  return c.json({ ok: true, copilotApprovalCooldownSeconds: cooldown });
});

// ---------------------------------------------------------------------------
// Subscribers
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/subscribers", async (c) => {
  const tenantId = c.req.param("tenantId");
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

// ---------------------------------------------------------------------------
// Dashboard / Activity / Agents / Payments / Workflows / Channels / Analytics
// ---------------------------------------------------------------------------

admin.get("/tenants/:tenantId/dashboard", async (c) => {
  const tenantId = c.req.param("tenantId");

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
    professional: 25000,
    enterprise: 100000,
  };

  const creditUsed = ((todayPayments?.count ?? 0) * 2) + ((activeSubscribers?.count ?? 0) * 0.2);
  const completed = paymentStats?.completed ?? 0;
  const failed = paymentStats?.failed ?? 0;
  const successRate = completed + failed > 0 ? Math.round((completed / (completed + failed)) * 100) : 100;

  return c.json({
    activeSubscribers: activeSubscribers?.count ?? 0,
    subscriberGrowth: subscriberGrowth?.count ?? 0,
    todayPaymentVolume: Number(todayPayments?.volume ?? 0),
    todayPaymentCount: todayPayments?.count ?? 0,
    monthPaymentVolume: Number(monthVolume?.volume ?? 0),
    creditUsed: Number(creditUsed.toFixed(1)),
    creditLimit: planCredits[tenant?.plan ?? "starter"] ?? 500,
    paymentSuccessRate: successRate,
  });
});

admin.get("/tenants/:tenantId/activity", async (c) => {
  const tenantId = c.req.param("tenantId");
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
    if (action.includes("agent") || action.includes("copilot")) return "agent:decision";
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

admin.get("/tenants/:tenantId/agents", async (c) => {
  const tenantId = c.req.param("tenantId");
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
      avgResponseTime: status === "healthy" ? 1.2 : 2.8,
      accuracy: status === "healthy" ? 96 : 90,
      lastActivity: now,
    };
  });

  return c.json({ agents });
});

admin.get("/tenants/:tenantId/payments", async (c) => {
  const tenantId = c.req.param("tenantId");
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
    subscriberId: row.subscriber_id,
    subscriberName: row.subscriber_name ?? "Unknown",
    subscriberPhone: row.subscriber_phone ?? "",
    type: "stk-push",
    amount: Number(row.amount ?? 0),
    currency: row.currency ?? "KES",
    status: row.status,
    mpesaRef: row.mpesa_reference ?? undefined,
    description: row.description ?? "M-Pesa payment",
    createdAt: row.created_at,
  }));

  return c.json({ transactions });
});

admin.get("/tenants/:tenantId/workflows", async (c) => {
  const tenantId = c.req.param("tenantId");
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

admin.get("/tenants/:tenantId/channels", async (c) => {
  const tenantId = c.req.param("tenantId");
  const result = await c.env.PLATFORM_DB.prepare(
    `SELECT id, channel_type, channel_identifier, status, created_at
     FROM tenant_channels
     WHERE tenant_id = ?
     ORDER BY created_at DESC`,
  )
    .bind(tenantId)
    .all();

  const channels = result.results.map((row) => ({
    id: row.id,
    channelType: row.channel_type,
    identifier: row.channel_identifier,
    status: row.status,
    webhookHealthy: row.status === "active",
    messagesPerHour: row.status === "active" ? 12 : 0,
    lastActivity: row.status === "active" ? Date.now() - 10 * 60 * 1000 : undefined,
  }));

  return c.json({ channels });
});

admin.get("/tenants/:tenantId/analytics", async (c) => {
  const tenantId = c.req.param("tenantId");
  const domainId = c.req.query("domain") ?? "real-estate";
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

  const workflowStats = await c.env.PLATFORM_DB.prepare(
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

  const copilotExecutionTrendRows = await c.env.PLATFORM_DB.prepare(
    `SELECT substr(created_at, 1, 10) as day, COUNT(*) as value
     FROM audit_log
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)
       AND action IN ('copilot:payment_initiated', 'copilot:bulk_payroll_initiated')
     GROUP BY substr(created_at, 1, 10)
     ORDER BY day ASC`,
  )
    .bind(tenantId, `-${days} days`)
    .all();

  const copilotStats = await c.env.PLATFORM_DB.prepare(
    `SELECT
      SUM(CASE WHEN action = 'copilot:approval_requested' THEN 1 ELSE 0 END) as approvals_requested,
      SUM(CASE WHEN action = 'copilot:payment_approved' THEN 1 ELSE 0 END) as approvals_granted,
      SUM(CASE WHEN action = 'copilot:payment_rejected' THEN 1 ELSE 0 END) as approvals_rejected,
      SUM(CASE WHEN action IN ('copilot:payment_initiated', 'copilot:bulk_payroll_initiated') THEN 1 ELSE 0 END) as successful_executions
     FROM audit_log
     WHERE tenant_id = ?
       AND created_at >= date('now', ?)`,
  )
    .bind(tenantId, `-${days} days`)
    .first<{
      approvals_requested: number;
      approvals_granted: number;
      approvals_rejected: number;
      successful_executions: number;
    }>();

  const completed = paymentStats?.completed ?? 0;
  const failed = paymentStats?.failed ?? 0;
  const total = paymentStats?.total ?? 0;
  const paymentSuccessRate = completed + failed > 0 ? Math.round((completed / (completed + failed)) * 100) : 100;

  const paymentTrend = paymentTrendRows.results.map((row) => ({
    label: row.day,
    value: Number(row.value ?? 0),
  }));

  const conversationTrend = conversationTrendRows.results.map((row) => ({
    label: row.day,
    value: Number(row.value ?? 0),
  }));

  const copilotExecutionTrend = copilotExecutionTrendRows.results.map((row) => ({
    label: row.day,
    value: Number(row.value ?? 0),
  }));

  const approvalsRequested = Number(copilotStats?.approvals_requested ?? 0);
  const approvalsGranted = Number(copilotStats?.approvals_granted ?? 0);
  const approvalsRejected = Number(copilotStats?.approvals_rejected ?? 0);
  const successfulExecutions = Number(copilotStats?.successful_executions ?? 0);
  const approvalRate = approvalsRequested > 0
    ? Math.round((approvalsGranted / approvalsRequested) * 100)
    : 0;
  const conversionRate = approvalsGranted > 0
    ? Math.round((successfulExecutions / approvalsGranted) * 100)
    : 0;

  return c.json({
    domainId,
    period,
    paymentSuccessRate,
    avgResponseTime: 1.4,
    subscriberGrowth: subscriberGrowth?.count ?? 0,
    totalConversations: conversationTrend.reduce((sum, row) => sum + Number(row.value), 0),
    avgSessionTurns: total > 0 ? 3.2 : 0,
    intentAccuracy: 94,
    domainSpecific: {
      workflowCompletionRate: workflowStats?.total ? Math.min(100, Math.round((completed / workflowStats.total) * 100)) : 0,
    },
    copilot: {
      approvalsRequested,
      approvalsGranted,
      approvalsRejected,
      successfulExecutions,
      approvalRate,
      conversionRate,
    },
    paymentTrend,
    conversationTrend,
    copilotExecutionTrend,
  });
});

admin.get("/tenants/:tenantId/team", async (c) => {
  const tenantId = c.req.param("tenantId");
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
      email: tenant?.admin_email ?? "owner@kynes.local",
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

admin.get("/marketplace/agents", async (c) => {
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
    author: row.source === "marketplace" ? "Community" : "Kynes Labs",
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

// ---------------------------------------------------------------------------
// Domains
// ---------------------------------------------------------------------------

admin.get("/domains", async (c) => {
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT * FROM domain_registry ORDER BY name",
  ).all();
  return c.json({ domains: result.results });
});

admin.get("/domains/:domainId/sub-agents", async (c) => {
  const domainId = c.req.param("domainId");
  const result = await c.env.PLATFORM_DB.prepare(
    "SELECT * FROM sub_agent_registry WHERE domain_id = ?",
  )
    .bind(domainId)
    .all();
  return c.json({ subAgents: result.results });
});

export { admin };
