// =============================================================================
// Concierge AI — Webhook Routes
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { handleInboundWebhook } from "../ingress/router";
import { generateEntityId } from "../shared/utils";

const webhooks = new Hono<{ Bindings: Env }>();

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha512(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return hex(signature);
}

// WhatsApp verification (GET challenge)
webhooks.get("/whatsapp", async (c) => {
  return handleInboundWebhook(c.req.raw, "whatsapp", c.env);
});

// WhatsApp inbound messages (POST)
webhooks.post("/whatsapp", async (c) => {
  return handleInboundWebhook(c.req.raw, "whatsapp", c.env);
});

// Telegram webhook (POST only — no GET verification needed)
webhooks.post("/telegram", async (c) => {
  return handleInboundWebhook(c.req.raw, "telegram", c.env);
});

webhooks.post("/paystack", async (c) => {
  if (!c.env.PAYSTACK_WEBHOOK_SECRET || c.env.PAYSTACK_WEBHOOK_SECRET.trim().length === 0) {
    return c.json({ error: "Paystack webhook secret not configured" }, 500);
  }

  const rawBody = await c.req.raw.text();
  const providedSignature = String(c.req.header("x-paystack-signature") ?? "").toLowerCase();

  if (!providedSignature) {
    return c.json({ error: "Missing webhook signature" }, 401);
  }

  const expectedSignature = await hmacSha512(c.env.PAYSTACK_WEBHOOK_SECRET, rawBody);
  if (expectedSignature !== providedSignature) {
    return c.json({ error: "Invalid webhook signature" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return c.json({ error: "Invalid webhook payload" }, 400);
  }

  const eventName = String(body.event ?? "unknown");
  const data = (body.data as Record<string, unknown> | undefined) ?? {};
  const providerReference = String(
    data.subscription_code ?? data.reference ?? data.id ?? crypto.randomUUID(),
  );

  const existing = await c.env.PLATFORM_DB.prepare(
    `SELECT id
     FROM billing_events
     WHERE provider = 'paystack' AND provider_event = ? AND provider_reference = ?
     LIMIT 1`,
  )
    .bind(eventName, providerReference)
    .first<{ id: string }>();

  if (existing) {
    return c.json({ ok: true, status: "duplicate_ignored" });
  }

  const subscriptionCode = String(data.subscription_code ?? "");
  let subscription = null as null | { id: string; tenant_id: string };
  if (subscriptionCode) {
    subscription = await c.env.PLATFORM_DB.prepare(
      `SELECT id, tenant_id
       FROM billing_subscriptions
       WHERE provider_subscription_id = ?
       LIMIT 1`,
    )
      .bind(subscriptionCode)
      .first<{ id: string; tenant_id: string }>();
  }

  let nextStatus: string | null = null;
  if (eventName === "subscription.create") nextStatus = "active";
  if (eventName === "subscription.disable") nextStatus = "cancelled";
  if (eventName === "invoice.payment_failed") nextStatus = "failed";
  if (eventName === "charge.success") nextStatus = "active";

  // Handle billing plan upgrades via charge.success
  if (eventName === "charge.success") {
    const metadata = data.metadata as Record<string, unknown> | undefined;
    if (metadata?.type === "billing" && metadata?.tenantId && metadata?.plan) {
      await c.env.PLATFORM_DB.prepare("UPDATE tenants SET plan = ? WHERE id = ?")
        .bind(String(metadata.plan), String(metadata.tenantId)).run();
    }
  }

  if (subscription && nextStatus) {
    await c.env.PLATFORM_DB.prepare(
      "UPDATE billing_subscriptions SET status = ?, next_payment_at = ?, updated_at = datetime('now') WHERE id = ?",
    )
      .bind(nextStatus, String(data.next_payment_date ?? null), subscription.id)
      .run();
  }

  await c.env.PLATFORM_DB.prepare(
    `INSERT INTO billing_events
     (id, tenant_id, subscription_id, provider, provider_event, provider_reference, payload)
     VALUES (?, ?, ?, 'paystack', ?, ?, ?)`,
  )
    .bind(
      generateEntityId("bill_evt"),
      subscription?.tenant_id ?? null,
      subscription?.id ?? null,
      eventName,
      providerReference,
      JSON.stringify(body),
    )
    .run();

  return c.json({ ok: true });
});

// Inbound messages from any channel
webhooks.post("/:channelType", async (c) => {
  const channelType = c.req.param("channelType");
  return handleInboundWebhook(c.req.raw, channelType, c.env);
});

export { webhooks };
