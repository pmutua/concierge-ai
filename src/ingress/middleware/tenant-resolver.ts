// =============================================================================
// Kynes MAP — Tenant Resolver Middleware
// =============================================================================
// Resolves channel surface identifiers to tenant + domain configuration.
// Pattern from: OpenClaw routing/resolve-route.ts + moltworker auth/middleware.ts
//
// Flow: channelIdentifier → KV lookup (fast) → D1 fallback → cache miss → 404
// =============================================================================

import type { Env, ChannelType, TenantChannelConfig, KynesInternalChannelConfig, ResolvedRoute } from "../../shared/types.js";
import { buildSessionKey } from "../../shared/types.js";
import { log } from "../../shared/utils.js";

const KV_TTL_SECONDS = 60;

function channelCacheKey(channelType: ChannelType, identifier: string): string {
  return `ch:${channelType}:${identifier}`;
}

/**
 * Resolve a channel surface to a route (tenant or Kynes-internal).
 *
 * 1. Check KV cache (fast path, ~1ms)
 * 2. Fallback to D1 query (~5ms)
 * 3. Cache result in KV for next request
 */
export async function resolveRoute(
  channelType: ChannelType,
  channelIdentifier: string,
  senderId: string,
  env: Env,
): Promise<ResolvedRoute | null> {
  const cacheKey = channelCacheKey(channelType, channelIdentifier);

  // 1. Try KV cache
  const cached = await env.CACHE_KV.get(cacheKey, "json");
  if (cached) {
    const config = cached as TenantChannelConfig | KynesInternalChannelConfig;
    return buildRoute(config, channelType, senderId);
  }

  // 2. Try tenant_channels in D1
  const tenantRow = await env.PLATFORM_DB.prepare(
    `SELECT id, tenant_id, channel_type, channel_identifier, domain_id, status, webhook_secret
     FROM tenant_channels
     WHERE channel_type = ? AND channel_identifier = ? AND status = 'active'
     LIMIT 1`,
  )
    .bind(channelType, channelIdentifier)
    .first<TenantChannelConfig>();

  if (tenantRow) {
    // Cache for next time
    await env.CACHE_KV.put(cacheKey, JSON.stringify(tenantRow), {
      expirationTtl: KV_TTL_SECONDS,
    });
    return buildRoute(tenantRow, channelType, senderId);
  }

  // 3. Try kynes_internal_channels
  const internalRow = await env.PLATFORM_DB.prepare(
    `SELECT id, channel_type, channel_identifier, target_agent, status
     FROM kynes_internal_channels
     WHERE channel_type = ? AND channel_identifier = ? AND status = 'active'
     LIMIT 1`,
  )
    .bind(channelType, channelIdentifier)
    .first<KynesInternalChannelConfig>();

  if (internalRow) {
    await env.CACHE_KV.put(cacheKey, JSON.stringify(internalRow), {
      expirationTtl: KV_TTL_SECONDS,
    });
    return buildRoute(internalRow, channelType, senderId);
  }

  log("warn", "No channel config found", { channelType, channelIdentifier });
  return null;
}

function isTenantConfig(
  config: TenantChannelConfig | KynesInternalChannelConfig,
): config is TenantChannelConfig {
  return "tenantId" in config || "tenant_id" in config;
}

function buildRoute(
  config: TenantChannelConfig | KynesInternalChannelConfig,
  channelType: ChannelType,
  senderId: string,
): ResolvedRoute {
  if (isTenantConfig(config)) {
    const tenantConfig = config as TenantChannelConfig;
    // Handle both camelCase (runtime) and snake_case (D1 raw)
    const tenantId = tenantConfig.tenantId ?? (tenantConfig as unknown as Record<string, string>).tenant_id;
    const domainId = tenantConfig.domainId ?? (tenantConfig as unknown as Record<string, string>).domain_id;

    return {
      type: "tenant",
      tenantId,
      domainId,
      targetAgent: null,
      channelConfig: tenantConfig,
      sessionKey: buildSessionKey({
        tenantId,
        domainId,
        channelType,
        subscriberId: senderId,
      }),
    };
  }

  const internalConfig = config as KynesInternalChannelConfig;
  const targetAgent = internalConfig.targetAgent ?? (internalConfig as unknown as Record<string, string>).target_agent;

  return {
    type: "kynes-internal",
    tenantId: null,
    domainId: null,
    targetAgent,
    channelConfig: internalConfig,
    sessionKey: `kynes-internal:${targetAgent}:${senderId}`,
  };
}

/**
 * Invalidate cached channel config (called when tenant admin updates config).
 */
export async function invalidateChannelCache(
  channelType: ChannelType,
  channelIdentifier: string,
  env: Env,
): Promise<void> {
  const cacheKey = channelCacheKey(channelType, channelIdentifier);
  await env.CACHE_KV.delete(cacheKey);
}
