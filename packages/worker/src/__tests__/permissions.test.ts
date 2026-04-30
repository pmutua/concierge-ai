// Concierge AI — Permission system & tenant isolation tests
import { describe, it, expect } from "vitest";
import {
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  ROLE_PERMISSIONS,
  mapLegacyRole,
} from "../shared/types/permissions";

describe("hasPermission", () => {
  it("grants tenant_owner all tenant permissions", () => {
    expect(hasPermission("tenant_owner", "tenant:write")).toBe(true);
    expect(hasPermission("tenant_owner", "billing:write")).toBe(true);
    expect(hasPermission("tenant_owner", "role:assign")).toBe(true);
  });

  it("denies tenant_member write access to billing", () => {
    expect(hasPermission("tenant_member", "billing:write")).toBe(false);
  });

  it("grants tenant_member customer read access", () => {
    expect(hasPermission("tenant_member", "customer:read")).toBe(true);
  });

  it("denies tenant_viewer write permissions", () => {
    expect(hasPermission("tenant_viewer", "tenant:write")).toBe(false);
    expect(hasPermission("tenant_viewer", "knowledge:write")).toBe(false);
  });

  it("grants tenant_viewer read-only permissions", () => {
    expect(hasPermission("tenant_viewer", "tenant:read")).toBe(true);
    expect(hasPermission("tenant_viewer", "dashboard:read")).toBe(true);
  });
});

describe("hasAllPermissions", () => {
  it("returns true when role has all listed permissions", () => {
    expect(hasAllPermissions("tenant_owner", ["tenant:read", "tenant:write", "billing:write"])).toBe(true);
  });

  it("returns false when role lacks one permission", () => {
    expect(hasAllPermissions("tenant_member", ["customer:read", "billing:write"])).toBe(false);
  });
});

describe("hasAnyPermission", () => {
  it("returns true when role has at least one permission", () => {
    expect(hasAnyPermission("tenant_member", ["billing:write", "customer:read"])).toBe(true);
  });

  it("returns false when role has none of the permissions", () => {
    expect(hasAnyPermission("tenant_viewer", ["billing:write", "role:assign"])).toBe(false);
  });
});

describe("mapLegacyRole", () => {
  it("maps owner flag to tenant_owner", () => {
    expect(mapLegacyRole("subscriber", true)).toBe("tenant_owner");
  });

  it("maps admin to tenant_admin", () => {
    expect(mapLegacyRole("admin", false)).toBe("tenant_admin");
  });

  it("maps operator to tenant_manager", () => {
    expect(mapLegacyRole("operator", false)).toBe("tenant_manager");
  });

  it("maps subscriber to tenant_member", () => {
    expect(mapLegacyRole("subscriber", false)).toBe("tenant_member");
  });
});

describe("role hierarchy sanity checks", () => {
  it("platform_admin has superset of tenant_owner permissions", () => {
    const ownerPerms = ROLE_PERMISSIONS["tenant_owner"];
    for (const perm of ownerPerms) {
      expect(hasPermission("platform_admin", perm)).toBe(true);
    }
  });

  it("tenant_admin has subset of tenant_owner permissions", () => {
    const adminPerms = ROLE_PERMISSIONS["tenant_admin"];
    for (const perm of adminPerms) {
      expect(hasPermission("tenant_owner", perm)).toBe(true);
    }
  });

  it("tenant_member cannot manage team or billing", () => {
    expect(hasPermission("tenant_member", "team:write")).toBe(false);
    expect(hasPermission("tenant_member", "role:assign")).toBe(false);
    expect(hasPermission("tenant_member", "billing:write")).toBe(false);
  });
});

describe("tenant isolation contract", () => {
  it("lower roles cannot escalate via role:assign", () => {
    expect(hasPermission("tenant_member", "role:assign")).toBe(false);
    expect(hasPermission("tenant_viewer", "role:assign")).toBe(false);
    expect(hasPermission("tenant_manager", "role:assign")).toBe(false);
    // Only owner and admin can assign roles
    expect(hasPermission("tenant_owner", "role:assign")).toBe(true);
    expect(hasPermission("tenant_admin", "role:assign")).toBe(true);
  });

  it("tenant_viewer has strictly fewer permissions than tenant_member", () => {
    const viewerPerms = ROLE_PERMISSIONS["tenant_viewer"];
    const memberPerms = ROLE_PERMISSIONS["tenant_member"];
    expect(memberPerms.length).toBeGreaterThan(viewerPerms.length);
  });
});
