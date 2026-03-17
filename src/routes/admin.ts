// =============================================================================
// Kynes MAP — Admin API Routes (CF Access protected)
// =============================================================================
// Extracted from index.ts for modular route management.
// Each resource group can scale independently.
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index.js";
import { cfAccessAuth } from "../ingress/middleware/auth.js";
import { errorResponse } from "../shared/utils/index.js";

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
  return c.json({ subscribers: result.results });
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
