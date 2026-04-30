// =============================================================================
// Concierge AI — Permission & Role Definitions
// =============================================================================
// Centralized RBAC system. Roles map to permission sets. Middleware uses
// hasPermission() to gate admin routes. Phase 1 uses in-code mapping;
// Phase 2 will add dynamic DB-backed role_permissions table.
// =============================================================================

// ---------------------------------------------------------------------------
// Permission literals — every gated action in the system
// ---------------------------------------------------------------------------

export const PERMISSIONS = [
  "tenant:read",
  "tenant:write",
  "tenant:suspend",
  "team:read",
  "team:write",
  "role:assign",
  "dashboard:read",
  "conversation:read",
  "conversation:write",
  "customer:read",
  "customer:write",
  "workflow:read",
  "workflow:write",
  "approval:read",
  "approval:decide",
  "payment:read",
  "payment:create",
  "payment:reverse",
  "payment:configure",
  "billing:read",
  "billing:write",
  "knowledge:read",
  "knowledge:write",
  "channel:read",
  "channel:write",
  "analytics:read",
  "export:create",
  "builder:read",
  "builder:write",
  "builder:publish",
  "marketplace:read",
  "marketplace:install",
  "marketplace:publish",
  "audit:read",
  "compliance:read",
  "compliance:write",
  "incident:read",
  "incident:write",
  "platform:read",
  "platform:write",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

// ---------------------------------------------------------------------------
// Role hierarchy
// ---------------------------------------------------------------------------

export type PlatformRole =
  | "platform_admin"
  | "platform_ops"
  | "platform_support"
  | "platform_compliance";

export type TenantRole =
  | "tenant_owner"
  | "tenant_admin"
  | "tenant_manager"
  | "tenant_member"
  | "tenant_viewer";

export type Role = PlatformRole | TenantRole;

// ---------------------------------------------------------------------------
// Role → Permission mapping
// ---------------------------------------------------------------------------

/** Permissions granted to each role. Checked by requirePermission() middleware. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  // --- Platform roles ---
  platform_admin: PERMISSIONS,

  platform_ops: [
    "platform:read",
    "incident:read",
    "incident:write",
    "audit:read",
    "tenant:read",
    "dashboard:read",
    "analytics:read",
  ],

  platform_support: [
    "tenant:read",
    "conversation:read",
    "customer:read",
    "workflow:read",
    "incident:write",
    "dashboard:read",
  ],

  platform_compliance: [
    "audit:read",
    "compliance:read",
    "compliance:write",
    "payment:read",
    "tenant:read",
    "customer:read",
  ],

  // --- Tenant roles ---
  tenant_owner: [
    "tenant:read",
    "tenant:write",
    "team:read",
    "team:write",
    "role:assign",
    "dashboard:read",
    "conversation:read",
    "conversation:write",
    "customer:read",
    "customer:write",
    "workflow:read",
    "workflow:write",
    "approval:read",
    "approval:decide",
    "payment:read",
    "payment:create",
    "payment:reverse",
    "payment:configure",
    "billing:read",
    "billing:write",
    "knowledge:read",
    "knowledge:write",
    "channel:read",
    "channel:write",
    "analytics:read",
    "export:create",
    "builder:read",
    "builder:write",
    "builder:publish",
    "marketplace:read",
    "marketplace:install",
    "marketplace:publish",
    "audit:read",
  ],

  tenant_admin: [
    "tenant:read",
    "tenant:write",
    "team:read",
    "team:write",
    "role:assign",
    "dashboard:read",
    "conversation:read",
    "conversation:write",
    "customer:read",
    "customer:write",
    "workflow:read",
    "workflow:write",
    "approval:read",
    "approval:decide",
    "payment:read",
    "payment:create",
    "payment:reverse",
    "billing:read",
    "billing:write",
    "knowledge:read",
    "knowledge:write",
    "channel:read",
    "channel:write",
    "analytics:read",
    "export:create",
    "builder:read",
    "builder:write",
    "marketplace:read",
    "marketplace:install",
    "audit:read",
  ],

  tenant_manager: [
    "tenant:read",
    "team:read",
    "dashboard:read",
    "conversation:read",
    "conversation:write",
    "customer:read",
    "customer:write",
    "workflow:read",
    "workflow:write",
    "approval:read",
    "approval:decide",
    "payment:read",
    "knowledge:read",
    "knowledge:write",
    "channel:read",
    "analytics:read",
    "builder:read",
    "marketplace:read",
  ],

  tenant_member: [
    "tenant:read",
    "dashboard:read",
    "conversation:read",
    "customer:read",
    "workflow:read",
    "approval:read",
    "payment:read",
    "knowledge:read",
    "channel:read",
    "analytics:read",
    "builder:read",
    "marketplace:read",
  ],

  tenant_viewer: [
    "tenant:read",
    "dashboard:read",
    "conversation:read",
    "customer:read",
    "payment:read",
    "analytics:read",
  ],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Check if a role has a specific permission. */
export function hasPermission(role: Role, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role];
  return perms?.includes(permission) ?? false;
}

/** Check if a role has ALL of the specified permissions. */
export function hasAllPermissions(role: Role, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p));
}

/** Check if a role has ANY of the specified permissions. */
export function hasAnyPermission(role: Role, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

// ---------------------------------------------------------------------------
// Legacy role mapping — maps existing DB roles to new Role system
// ---------------------------------------------------------------------------

/** Maps subscriber.role values from DB to our Role type. */
export function mapLegacyRole(
  dbRole: "subscriber" | "admin" | "operator",
  isOwner: boolean,
): TenantRole {
  if (isOwner) return "tenant_owner";
  switch (dbRole) {
    case "admin": return "tenant_admin";
    case "operator": return "tenant_manager";
    case "subscriber": return "tenant_member";
    default: return "tenant_viewer";
  }
}
