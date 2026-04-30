// =============================================================================
// Concierge AI — Permission Middleware
// =============================================================================
// Hono middleware factory that gates admin routes by required permissions.
// Resolves user role from: CF Access JWT email → tenant membership lookup,
// or dev-mode token bypass (grants tenant_owner).
// =============================================================================

import type { Context, Next } from "hono";
import type { Env } from "../../shared/types";
import type { Permission, Role } from "../../shared/types/permissions";
import { hasAnyPermission, mapLegacyRole } from "../../shared/types/permissions";
import { errorResponse, log } from "../../shared/utils";
import { emitSecurityEvent, SecurityEventType } from "../../shared/security-events";

// ---------------------------------------------------------------------------
// Context key for resolved role (set by resolveRole, read by requirePermission)
// ---------------------------------------------------------------------------

const ROLE_KEY = "userRole" as never;
const TENANT_MEMBER_KEY = "tenantMembership" as never;

interface TenantMembership {
  userId: string;
  tenantId: string;
  role: Role;
  dbRole: string;
  isOwner: boolean;
}

// ---------------------------------------------------------------------------
// Role Resolution Middleware — resolves authenticated user's role for a tenant
// ---------------------------------------------------------------------------

/** Resolves user role within a tenant. Must run after cfAccessAuth. */
export async function resolveRole(c: Context<{ Bindings: Env }>, next: Next) {
  const adminEmail = c.get("adminEmail" as never) as string | undefined;
  const tenantId = extractTenantId(c);

  // Dev-mode: assign tenant_owner with full permissions
  if (c.env.ENVIRONMENT === "development") {
    const membership: TenantMembership = {
      userId: "dev_user",
      tenantId: tenantId ?? "dev_tenant",
      role: "tenant_owner",
      dbRole: "admin",
      isOwner: true,
    };
    c.set(ROLE_KEY, "tenant_owner" as never);
    c.set(TENANT_MEMBER_KEY, membership as never);
    return next();
  }

  if (!adminEmail) {
    return errorResponse("Authentication required", 401);
  }

  // If no tenantId in path, this is a platform-level route — check platform role
  if (!tenantId) {
    // For now, platform routes get tenant_owner (most permissive tenant role)
    // Platform roles will be resolved from a platform_users table in Phase 2
    const membership: TenantMembership = {
      userId: adminEmail,
      tenantId: "",
      role: "tenant_owner",
      dbRole: "admin",
      isOwner: true,
    };
    c.set(ROLE_KEY, "tenant_owner" as never);
    c.set(TENANT_MEMBER_KEY, membership as never);
    return next();
  }

  // Resolve: is this user the tenant owner?
  const tenant = await c.env.PLATFORM_DB.prepare(
    "SELECT id, admin_email FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ id: string; admin_email: string }>();

  if (!tenant) {
    return errorResponse("Tenant not found", 404);
  }

  const isOwner = tenant.admin_email === adminEmail;

  if (isOwner) {
    const membership: TenantMembership = {
      userId: adminEmail,
      tenantId,
      role: "tenant_owner",
      dbRole: "admin",
      isOwner: true,
    };
    c.set(ROLE_KEY, "tenant_owner" as never);
    c.set(TENANT_MEMBER_KEY, membership as never);
    return next();
  }

  // Check subscriber table for team membership
  const member = await c.env.PLATFORM_DB.prepare(
    `SELECT id, role, status FROM subscribers
     WHERE tenant_id = ? AND (phone = ? OR name = ?)
     AND status = 'active'
     LIMIT 1`,
  )
    .bind(tenantId, adminEmail, adminEmail)
    .first<{ id: string; role: string; status: string }>();

  if (!member) {
    // Not a member of this tenant — deny access
    await emitSecurityEvent(c.env, {
      type: SecurityEventType.TENANT_AUTHZ_DENIED,
      tenantId,
      actorType: "admin",
      actorId: adminEmail,
      metadata: { reason: "not_a_member", attemptedTenant: tenantId },
      timestamp: Date.now(),
    });
    return errorResponse("You do not have access to this tenant", 403);
  }

  const dbRole = member.role as "subscriber" | "admin" | "operator";
  const role = mapLegacyRole(dbRole, false);

  const membership: TenantMembership = {
    userId: member.id,
    tenantId,
    role,
    dbRole,
    isOwner: false,
  };
  c.set(ROLE_KEY, role as never);
  c.set(TENANT_MEMBER_KEY, membership as never);
  return next();
}

// ---------------------------------------------------------------------------
// Permission Gate Middleware Factory
// ---------------------------------------------------------------------------

/**
 * Creates middleware that requires the user to have at least one of the
 * specified permissions. Returns 403 if none are satisfied.
 *
 * Usage: admin.get("/path", requirePermission("payment:read"), handler)
 */
export function requirePermission(...permissions: Permission[]) {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    const role = c.get(ROLE_KEY) as Role | undefined;

    if (!role) {
      log("error", "requirePermission called without resolveRole", {
        path: c.req.path,
      });
      return errorResponse("Authentication required", 401);
    }

    if (!hasAnyPermission(role, permissions)) {
      const adminEmail = c.get("adminEmail" as never) as string | undefined;
      const tenantId = extractTenantId(c);

      log("warn", "Permission denied", {
        role,
        required: permissions,
        path: c.req.path,
        tenantId,
      });

      // Emit security event for permission denial
      await emitSecurityEvent(c.env, {
        type: SecurityEventType.ADMIN_PERMISSION_DENIED,
        tenantId: tenantId ?? null,
        actorType: "admin",
        actorId: adminEmail ?? "unknown",
        metadata: {
          role,
          requiredPermissions: permissions,
          path: c.req.path,
          method: c.req.method,
        },
        timestamp: Date.now(),
      });

      return errorResponse(
        `Insufficient permissions. Required: ${permissions.join(" or ")}`,
        403,
      );
    }

    return next();
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract tenantId from URL path params. */
function extractTenantId(c: Context): string | null {
  // Try explicit param first
  try {
    const id = c.req.param("tenantId");
    if (id) return id;
  } catch {
    // param() throws if route doesn't define :tenantId
  }

  // Fallback: parse from URL path /tenants/:id/...
  const match = c.req.path.match(/\/tenants\/([^/]+)/);
  return match ? match[1] : null;
}
