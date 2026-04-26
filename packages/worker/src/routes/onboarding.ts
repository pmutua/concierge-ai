import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { generateEntityId } from "../shared/utils/index";
import { errorResponse } from "../shared/utils/index";
import { resolveDomainType } from "../config/domains";

const onboarding = new Hono<{ Bindings: Env }>();

onboarding.post("/tenants", async (c) => {
  const body = (await c.req.json()) as Record<string, unknown>;
  const name = String(body.businessName ?? "");
  const adminEmail = String(body.adminEmail ?? "");
  const adminPhone = String(body.adminPhone ?? "");
  const plan = String(body.plan ?? "starter");
  // Accept both "domain" (new UI) and "domainId" (legacy) field names
  const rawDomain = String(body.domain ?? body.domainId ?? "");
  const domainType = resolveDomainType(rawDomain);

  if (!name || !adminEmail || !adminPhone || !rawDomain) {
    return errorResponse("Missing required onboarding fields", 400);
  }

  if (!domainType) {
    return errorResponse("Invalid domain: must be hotel, clinic, real_estate, landlord, or retail", 400);
  }

  const domainExists = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM domain_registry WHERE id = ?",
  )
    .bind(domainType)
    .first<{ id: string }>();

  if (!domainExists) {
    return errorResponse("Invalid domain: domain not found in registry", 400);
  }

  const tenantId = generateEntityId("ten");
  const config = {
    mpesaPaybill: body.mpesaPaybill ?? null,
    mpesaPasskey: body.mpesaPasskey ?? null,
    whatsappPhoneNumberId: body.whatsappPhoneNumberId ?? null,
    whatsappApiToken: body.whatsappApiToken ?? null,
    telegramBotToken: body.telegramBotToken ?? null,
    brandColor: body.brandColor ?? null,
    welcomeMessage: body.welcomeMessage ?? null,
    assistantName: body.assistantName ?? null,
    tone: body.tone ?? "friendly",
    language: body.language ?? "en",
  };

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO tenants (id, name, plan, status, domain_id, admin_email, admin_phone, config)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`
  )
    .bind(
      tenantId,
      name,
      plan,
      domainType,
      adminEmail,
      adminPhone,
      JSON.stringify(config),
    )
    .run();

  // --- Create channels ---

  // WhatsApp channel (if credentials provided)
  if (body.whatsappPhoneNumberId) {
    await c.env.PLATFORM_DB.prepare(
      `INSERT INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, webhook_secret)
       VALUES (?, ?, 'whatsapp', ?, ?, ?)`
    )
      .bind(
        generateEntityId("chan"),
        tenantId,
        String(body.whatsappPhoneNumberId),
        domainType,
        crypto.randomUUID(),
      )
      .run();
  }

  // Telegram channel (if bot token provided)
  if (body.telegramBotToken) {
    await c.env.PLATFORM_DB.prepare(
      `INSERT INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, webhook_secret)
       VALUES (?, ?, 'telegram', ?, ?, ?)`
    )
      .bind(
        generateEntityId("chan"),
        tenantId,
        `tg:${tenantId}`,
        domainType,
        crypto.randomUUID(),
      )
      .run();
  }

  // Web chat channel (always created — enables landing page widget)
  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, status, webhook_secret)
     VALUES (?, ?, 'web', ?, ?, 'active', ?)`
  )
    .bind(
      generateEntityId("chan"),
      tenantId,
      `web:${tenantId}`,
      domainType,
      crypto.randomUUID(),
    )
    .run();

  // --- Associate default sub-agents from domain registry ---

  const domain = await c.env.PLATFORM_DB.prepare(
    "SELECT default_sub_agents FROM domain_registry WHERE id = ?",
  )
    .bind(domainType)
    .first<{ default_sub_agents: string }>();

  if (domain?.default_sub_agents) {
    try {
      const subAgentIds = JSON.parse(domain.default_sub_agents) as string[];
      for (const subAgentId of subAgentIds) {
        await c.env.PLATFORM_DB.prepare(
          `INSERT INTO tenant_sub_agents (id, tenant_id, sub_agent_id, enabled)
           VALUES (?, ?, ?, 1)`
        )
          .bind(generateEntityId("tsa"), tenantId, subAgentId)
          .run();
      }
    } catch {
      // ignore malformed defaults
    }
  }

  return c.json({ ok: true, tenantId });
});

export { onboarding };
