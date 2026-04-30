// =============================================================================
// Concierge AI — A2A / MCP OAuth2 Bearer Token Middleware
// =============================================================================
// Validates JWT bearer tokens on A2A and MCP routes.
// Uses LANGOPAY_A2A_SECRET as HMAC-SHA256 symmetric signing key.
//
// JWT claims enforced:
//   - exp: must be in the future
//   - iat: must be in the past, and token age ≤ 900s
//   - aud: must include "langopay"
//   - tenant_id: must be present
//   - scope: comma-separated scopes, validated per-operation
//
// Design from: docs/05-technical-design.md §5
// =============================================================================

import type { Context, Next } from "hono";
import type { Env } from "../../shared/types";
import { errorResponse, log } from "../../shared/utils";
import {
  emitSecurityEvent,
  SecurityEventType,
} from "../../shared/security-events";

// ---------------------------------------------------------------------------
// Scope Definitions
// ---------------------------------------------------------------------------

/** Maps operation identifiers to required scopes. */
const OPERATION_SCOPES: Record<string, string> = {
  // A2A skills
  "stk-push": "payment:write",
  b2c: "payment:write",
  reversal: "payment:write",
  "bill-manager": "payment:write",
  bill_manager: "payment:write",
  balance: "payment:read",
  status: "payment:read",
  // MCP tools
  send_mpesa: "payment:write",
  pay_bill: "payment:write",
  b2c_disburse: "payment:write",
  reverse_transaction: "payment:write",
  send_invoice: "payment:write",
  schedule_payment: "payment:write",
  create_subscription: "payment:write",
  pause_subscription: "payment:write",
  resume_subscription: "payment:write",
  cancel_subscription: "payment:write",
  check_balance: "payment:read",
  check_transaction: "payment:read",
  bulk_payroll: "payment:write",
};

// ---------------------------------------------------------------------------
// JWT Claims
// ---------------------------------------------------------------------------

export interface A2AJwtClaims {
  sub: string;
  aud: string | string[];
  tenant_id: string;
  scope: string;
  iat: number;
  exp: number;
}

// ---------------------------------------------------------------------------
// Base64url decoder
// ---------------------------------------------------------------------------

function base64UrlDecode(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// HMAC-SHA256 JWT verifier
// ---------------------------------------------------------------------------

async function verifyHmacJwt(
  token: string,
  secret: string,
): Promise<A2AJwtClaims | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    // Verify header algorithm
    const headerJson = new TextDecoder().decode(base64UrlDecode(parts[0]));
    const header = JSON.parse(headerJson) as { alg?: string; typ?: string };
    if (header.alg !== "HS256") return null;

    // Import secret as HMAC key
    const keyData = new TextEncoder().encode(secret);
    const key = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    // Verify signature
    const signatureBytes = base64UrlDecode(parts[2]);
    const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify("HMAC", key, signatureBytes, dataBytes);
    if (!valid) return null;

    // Decode payload
    const payloadJson = new TextDecoder().decode(base64UrlDecode(parts[1]));
    const payload = JSON.parse(payloadJson) as A2AJwtClaims;

    const now = Math.floor(Date.now() / 1000);

    // Validate expiration
    if (!payload.exp || payload.exp < now) return null;

    // Validate issued-at (must be in the past, token age ≤ 900s)
    if (!payload.iat || payload.iat > now || now - payload.iat > 900) return null;

    // Validate audience
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes("langopay")) return null;

    // Validate required claims
    if (!payload.tenant_id || !payload.scope) return null;

    return payload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Scope checker
// ---------------------------------------------------------------------------

function hasScope(grantedScopes: string, requiredScope: string): boolean {
  const scopes = grantedScopes.split(",").map((s) => s.trim());
  return scopes.includes(requiredScope) || scopes.includes("*");
}

// ---------------------------------------------------------------------------
// Middleware: A2A Bearer Auth
// ---------------------------------------------------------------------------

export async function a2aBearerAuth(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    await emitA2AAuthFailure(c, "missing_token", null);
    return errorResponse("Missing Bearer token", 401);
  }

  const token = authHeader.slice(7);
  const secret = c.env.LANGOPAY_A2A_SECRET;
  if (!secret) {
    log("error", "LANGOPAY_A2A_SECRET not configured");
    return errorResponse("Authentication not configured", 500);
  }

  const claims = await verifyHmacJwt(token, secret);
  if (!claims) {
    await emitA2AAuthFailure(c, "invalid_token", null);
    return errorResponse("Invalid or expired token", 401);
  }

  // Attach claims to context for downstream use
  c.set("a2aClaims" as never, claims);
  c.set("tenantId" as never, claims.tenant_id);

  return next();
}

// ---------------------------------------------------------------------------
// Middleware: MCP Bearer Auth (same JWT, adds scope check per tool)
// ---------------------------------------------------------------------------

export async function mcpBearerAuth(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    await emitMcpScopeDenied(c, "missing_token", "", "");
    return errorResponse("Missing Bearer token", 401);
  }

  const token = authHeader.slice(7);
  const secret = c.env.LANGOPAY_A2A_SECRET;
  if (!secret) {
    log("error", "LANGOPAY_A2A_SECRET not configured");
    return errorResponse("Authentication not configured", 500);
  }

  const claims = await verifyHmacJwt(token, secret);
  if (!claims) {
    await emitMcpScopeDenied(c, "invalid_token", "", "");
    return errorResponse("Invalid or expired token", 401);
  }

  // Attach claims to context
  c.set("a2aClaims" as never, claims);
  c.set("tenantId" as never, claims.tenant_id);

  return next();
}

// ---------------------------------------------------------------------------
// Scope enforcement (call inside route handler after parsing tool/skill)
// ---------------------------------------------------------------------------

export function checkOperationScope(
  claims: A2AJwtClaims,
  operation: string,
): { allowed: boolean; requiredScope: string; grantedScopes: string } {
  const requiredScope = OPERATION_SCOPES[operation] ?? "payment:write";
  const allowed = hasScope(claims.scope, requiredScope);
  return { allowed, requiredScope, grantedScopes: claims.scope };
}

// ---------------------------------------------------------------------------
// Security event helpers
// ---------------------------------------------------------------------------

async function emitA2AAuthFailure(
  c: Context<{ Bindings: Env }>,
  reason: string,
  clientId: string | null,
): Promise<void> {
  try {
    await emitSecurityEvent(c.env, {
      type: SecurityEventType.A2A_AUTH_FAILURE,
      tenantId: null,
      actorType: "system",
      actorId: clientId ?? c.req.header("X-Client-Id") ?? "unknown",
      correlationId: c.req.header("X-Correlation-Id") ?? undefined,
      metadata: {
        endpoint: c.req.url,
        reason,
        ip: c.req.header("CF-Connecting-IP") ?? "unknown",
      },
      timestamp: Date.now(),
    });
  } catch {
    // Non-fatal
  }
}

async function emitMcpScopeDenied(
  c: Context<{ Bindings: Env }>,
  reason: string,
  requiredScope: string,
  grantedScope: string,
): Promise<void> {
  try {
    await emitSecurityEvent(c.env, {
      type: SecurityEventType.MCP_SCOPE_DENIED,
      tenantId: null,
      actorType: "system",
      actorId: c.req.header("X-Client-Id") ?? "unknown",
      correlationId: c.req.header("X-Correlation-Id") ?? undefined,
      metadata: {
        endpoint: c.req.url,
        reason,
        requiredScope,
        grantedScope,
      },
      timestamp: Date.now(),
    });
  } catch {
    // Non-fatal
  }
}

export { emitMcpScopeDenied };
