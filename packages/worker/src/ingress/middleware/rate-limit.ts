// =============================================================================
// Concierge AI — Per-Tenant Rate Limiting Middleware
// =============================================================================
// KV-backed sliding-window rate limiter.
// Limits requests per tenant and per subscriber using Cloudflare KV counters.
//
// Design from: docs/05-technical-design.md §5 Token TTL Reference
// Counter TTL: 60s (per-minute) to 86400s (per-day)
// =============================================================================

import type { Context, Next } from "hono";
import type { Env } from "../../shared/types";
import { errorResponse, log } from "../../shared/utils";
import {
  emitSecurityEvent,
  SecurityEventType,
} from "../../shared/security-events";

// ---------------------------------------------------------------------------
// Rate Limit Configuration
// ---------------------------------------------------------------------------

interface RateLimitConfig {
  /** KV key prefix */
  prefix: string;
  /** Max requests in window */
  limit: number;
  /** Window duration in seconds */
  windowSeconds: number;
}

const TENANT_RATE_LIMITS: Record<string, RateLimitConfig> = {
  /** Per-tenant: 200 requests per minute */
  tenant_per_minute: { prefix: "rl:tenant:min", limit: 200, windowSeconds: 60 },
  /** Per-tenant: 5000 requests per hour */
  tenant_per_hour: { prefix: "rl:tenant:hr", limit: 5000, windowSeconds: 3600 },
};

const SUBSCRIBER_RATE_LIMITS: Record<string, RateLimitConfig> = {
  /** Per-subscriber: 30 requests per minute */
  subscriber_per_minute: { prefix: "rl:sub:min", limit: 30, windowSeconds: 60 },
};

const PAYMENT_RATE_LIMITS: Record<string, RateLimitConfig> = {
  /** Per-subscriber payment: 5 per 10 minutes */
  payment_per_10min: { prefix: "rl:pay", limit: 5, windowSeconds: 600 },
};

// ---------------------------------------------------------------------------
// Counter helpers
// ---------------------------------------------------------------------------

function windowKey(prefix: string, id: string, windowSeconds: number): string {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  return `${prefix}:${id}:${bucket}`;
}

async function incrementCounter(
  kv: KVNamespace,
  key: string,
  ttl: number,
): Promise<number> {
  const existing = await kv.get(key);
  const count = (existing ? parseInt(existing, 10) : 0) + 1;
  await kv.put(key, String(count), { expirationTtl: ttl });
  return count;
}

// ---------------------------------------------------------------------------
// Generic rate limit check
// ---------------------------------------------------------------------------

async function checkLimit(
  kv: KVNamespace,
  config: RateLimitConfig,
  id: string,
): Promise<{ allowed: boolean; current: number; limit: number }> {
  const key = windowKey(config.prefix, id, config.windowSeconds);
  const count = await incrementCounter(kv, key, config.windowSeconds + 10);
  return { allowed: count <= config.limit, current: count, limit: config.limit };
}

// ---------------------------------------------------------------------------
// Middleware: Tenant Rate Limiter (for webhook/channel ingress)
// ---------------------------------------------------------------------------

export async function tenantRateLimit(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const tenantId = c.get("tenantId" as never) as string | undefined;
  if (!tenantId) return next();

  for (const [name, config] of Object.entries(TENANT_RATE_LIMITS)) {
    const result = await checkLimit(c.env.CACHE_KV, config, tenantId);
    if (!result.allowed) {
      log("warn", "Rate limit exceeded", { tenantId, rule: name, current: result.current, limit: result.limit });

      await emitSecurityEvent(c.env, {
        type: SecurityEventType.TENANT_AUTHZ_DENIED,
        tenantId,
        actorType: "system",
        actorId: tenantId,
        metadata: {
          reason: "rate_limit_exceeded",
          rule: name,
          current: result.current,
          limit: result.limit,
        },
        timestamp: Date.now(),
      }).catch(() => {});

      c.header("Retry-After", String(config.windowSeconds));
      return errorResponse("Rate limit exceeded", 429);
    }
  }

  return next();
}

// ---------------------------------------------------------------------------
// Middleware: Subscriber Rate Limiter
// ---------------------------------------------------------------------------

export async function subscriberRateLimit(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  // Subscriber ID might be set by tenant resolver or auth middleware
  const subscriberId =
    (c.get("subscriberId" as never) as string | undefined) ??
    c.req.header("X-Subscriber-Id");
  if (!subscriberId) return next();

  for (const [name, config] of Object.entries(SUBSCRIBER_RATE_LIMITS)) {
    const result = await checkLimit(c.env.CACHE_KV, config, subscriberId);
    if (!result.allowed) {
      log("warn", "Subscriber rate limit exceeded", { subscriberId, rule: name });
      c.header("Retry-After", String(config.windowSeconds));
      return errorResponse("Rate limit exceeded", 429);
    }
  }

  return next();
}

// ---------------------------------------------------------------------------
// Middleware: Payment Rate Limiter (for MCP/A2A payment routes)
// ---------------------------------------------------------------------------

export async function paymentRateLimit(
  c: Context<{ Bindings: Env }>,
  next: Next,
): Promise<Response | void> {
  const tenantId = c.get("tenantId" as never) as string | undefined;
  if (!tenantId) return next();

  for (const [name, config] of Object.entries(PAYMENT_RATE_LIMITS)) {
    const result = await checkLimit(c.env.CACHE_KV, config, tenantId);
    if (!result.allowed) {
      log("warn", "Payment rate limit exceeded", { tenantId, rule: name });
      c.header("Retry-After", String(config.windowSeconds));
      return errorResponse("Payment rate limit exceeded", 429);
    }
  }

  return next();
}
