import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { generateEntityId } from "../shared/utils/index";
import { errorResponse } from "../shared/utils/index";

const onboarding = new Hono<{ Bindings: Env }>();

onboarding.post("/tenants", async (c) => {
  const body = (await c.req.json()) as Record<string, unknown>;
  const name = String(body.businessName ?? "");
  const adminEmail = String(body.adminEmail ?? "");
  const adminPhone = String(body.adminPhone ?? "");
  const plan = String(body.plan ?? "starter");
  const domainId = String(body.domainId ?? "");

  if (!name || !adminEmail || !adminPhone || !domainId) {
    return errorResponse("Missing required onboarding fields", 400);
  }

  const domainExists = await c.env.PLATFORM_DB.prepare(
    "SELECT id FROM domain_registry WHERE id = ?",
  )
    .bind(domainId)
    .first<{ id: string }>();

  if (!domainExists) {
    return errorResponse("Invalid domainId: domain not found", 400);
  }

  const tenantId = generateEntityId("ten");
  const config = {
    mpesaPaybill: body.mpesaPaybill ?? null,
    mpesaPasskey: body.mpesaPasskey ?? null,
    whatsappPhoneNumberId: body.whatsappPhoneNumberId ?? null,
    whatsappApiToken: body.whatsappApiToken ?? null,
    brandColor: body.brandColor ?? null,
    welcomeMessage: body.welcomeMessage ?? null,
  };

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO tenants (id, name, plan, status, domain_id, admin_email, admin_phone, config)
     VALUES (?, ?, ?, 'onboarding', ?, ?, ?, ?)`
  )
    .bind(
      tenantId,
      name,
      plan,
      domainId,
      adminEmail,
      adminPhone,
      JSON.stringify(config),
    )
    .run();

  if (body.whatsappPhoneNumberId) {
    await c.env.PLATFORM_DB.prepare(
      `INSERT INTO tenant_channels (id, tenant_id, channel_type, channel_identifier, domain_id, webhook_secret)
       VALUES (?, ?, 'whatsapp', ?, ?, ?)`
    )
      .bind(
        generateEntityId("chan"),
        tenantId,
        String(body.whatsappPhoneNumberId),
        domainId,
        crypto.randomUUID(),
      )
      .run();
  }

  const domain = await c.env.PLATFORM_DB.prepare(
    "SELECT default_sub_agents FROM domain_registry WHERE id = ?",
  )
    .bind(domainId)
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
