// =============================================================================
// Concierge AI — Auth Middleware
// =============================================================================
// JWT verification for CF Access (admin routes) and subscriber session tokens.
// Pattern from: OpenClaw gateway/auth.ts + moltworker auth/jwt.ts
// =============================================================================

import type { Context, Next } from "hono";
import type { Env } from "../../shared/types";
import { errorResponse, log } from "../../shared/utils";

// ---------------------------------------------------------------------------
// CF Access JWT Verification (for admin routes)
// ---------------------------------------------------------------------------

interface JwtHeader {
  alg: string;
  kid: string;
}

interface JwtPayload {
  iss: string;
  sub: string;
  aud: string[];
  email?: string;
  exp: number;
  iat: number;
}

/** JWKS cache: team domain → keys. Refreshed every 5 minutes. */
const jwksCache = new Map<string, { keys: JsonWebKey[]; fetchedAt: number }>();
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

async function fetchJwks(teamDomain: string): Promise<JsonWebKey[]> {
  const cached = jwksCache.get(teamDomain);
  if (cached && Date.now() - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    return cached.keys;
  }

  const url = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch JWKS from ${url}: ${res.status}`);
  }

  const data = (await res.json()) as { keys: JsonWebKey[] };
  jwksCache.set(teamDomain, { keys: data.keys, fetchedAt: Date.now() });
  return data.keys;
}

function decodeJwtPart(part: string): string {
  // Base64url → Base64 → decode
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return atob(padded);
}

async function verifyCfAccessJwt(
  token: string,
  teamDomain: string,
  aud: string,
): Promise<JwtPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header: JwtHeader = JSON.parse(decodeJwtPart(parts[0]));
    const payload: JwtPayload = JSON.parse(decodeJwtPart(parts[1]));

    // Validate expiration
    if (payload.exp < Date.now() / 1000) return null;

    // Validate audience
    if (!payload.aud.includes(aud)) return null;

    // Fetch JWKS and find matching key
    const keys = await fetchJwks(teamDomain);
    const jwk = keys.find(
      (k) => (k as unknown as Record<string, unknown>).kid === header.kid,
    );
    if (!jwk) return null;

    // Import key and verify signature
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const signatureBytes = Uint8Array.from(
      atob(parts[2].replace(/-/g, "+").replace(/_/g, "/")),
      (c) => c.charCodeAt(0),
    );

    const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);

    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signatureBytes,
      dataBytes,
    );

    return valid ? payload : null;
  } catch (err) {
    log("error", "JWT verification failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Middleware: CF Access Admin Auth
// ---------------------------------------------------------------------------

export async function cfAccessAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const token =
    c.req.header("Cf-Access-Jwt-Assertion") ??
    c.req.header("Authorization")?.replace("Bearer ", "");

  if (!token) {
    return errorResponse("Missing authentication token", 401);
  }

  // Dev-mode bypass: skip CF Access JWT verification in development
  if (c.env.ENVIRONMENT === "development") {
    log("warn", "Dev-mode auth bypass active");
    c.set("adminEmail" as never, "dev@concierge.local");
    c.set("adminSub" as never, "dev");
    return next();
  }

  const teamDomain = c.env.CF_ACCESS_TEAM_DOMAIN;
  const aud = c.env.CF_ACCESS_AUD;

  if (!teamDomain || !aud) {
    log("error", "CF Access not configured: missing CF_ACCESS_TEAM_DOMAIN or CF_ACCESS_AUD");
    return errorResponse("Authentication not configured", 500);
  }

  const payload = await verifyCfAccessJwt(token, teamDomain, aud);
  if (!payload) {
    return errorResponse("Invalid or expired token", 401);
  }

  // Attach identity to context
  c.set("adminEmail" as never, payload.email ?? payload.sub);
  c.set("adminSub" as never, payload.sub);

  return next();
}

// ---------------------------------------------------------------------------
// Middleware: Concierge Internal Secret Auth
// ---------------------------------------------------------------------------

export async function conciergeInternalAuth(
  c: Context<{ Bindings: Env }>,
  next: Next,
) {
  const secret = c.req.header("X-Concierge-Internal-Secret");
  if (!secret) {
    return errorResponse("Missing internal secret", 401);
  }

  // Constant-time comparison
  const expected = c.env.CONCIERGE_INTERNAL_SECRET;
  const encoder = new TextEncoder();
  const a = encoder.encode(secret);
  const b = encoder.encode(expected);

  if (a.length !== b.length) {
    return errorResponse("Invalid internal secret", 403);
  }

  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a[i] ^ b[i];
  }

  if (mismatch !== 0) {
    return errorResponse("Invalid internal secret", 403);
  }

  return next();
}
