// =============================================================================
// Concierge AI — Web Chat Route
// =============================================================================
// Synchronous HTTP chat endpoint for embeddable landing page widget.
//
// POST /api/chat/:tenantSlug
//   Body: { message, sessionId? }
//   Returns: { reply, sessionId, tenantName }
//
// GET /api/chat/:tenantSlug/info
//   Returns: { tenantName, domain, assistantName, tone, greeting }
//
// Flow:
//   1. Resolve tenant from slug/ID
//   2. Create or resume session (SESSION_KV)
//   3. Dispatch to DomainOrchestratorDO via /admin-chat
//   4. Return AI response synchronously
// =============================================================================

import { Hono } from "hono";
import type { Env } from "../shared/types/index";
import { log, generateCorrelationId } from "../shared/utils";

const chat = new Hono<{ Bindings: Env }>();

// ---------------------------------------------------------------------------
// Session helpers
// ---------------------------------------------------------------------------

interface WebSession {
  sessionId: string;
  tenantId: string;
  domainId: string;
  tenantName: string;
  subscriberId: string;
  startedAt: number;
  lastActivity: number;
  messageCount: number;
}

const SESSION_TTL = 60 * 60 * 2; // 2 hours for web chat
const WEB_SESSION_PREFIX = "web:session:";

async function getWebSession(sessionId: string, env: Env): Promise<WebSession | null> {
  return env.SESSION_KV.get(`${WEB_SESSION_PREFIX}${sessionId}`, "json");
}

async function setWebSession(session: WebSession, env: Env): Promise<void> {
  await env.SESSION_KV.put(
    `${WEB_SESSION_PREFIX}${session.sessionId}`,
    JSON.stringify(session),
    { expirationTtl: SESSION_TTL },
  );
}

// ---------------------------------------------------------------------------
// Tenant resolution
// ---------------------------------------------------------------------------

async function resolveTenant(
  slug: string,
  env: Env,
): Promise<{ tenantId: string; domainId: string; tenantName: string; config: string | null } | null> {
  const cacheKey = `web:tenant:${slug.toLowerCase()}`;
  const cached = await env.CACHE_KV.get(cacheKey, "json");
  if (cached) return cached as { tenantId: string; domainId: string; tenantName: string; config: string | null };

  const row = await env.PLATFORM_DB.prepare(
    `SELECT id, name, domain_id, config
     FROM tenants
     WHERE LOWER(REPLACE(REPLACE(name, ' ', '-'), '''', '')) = ?
        OR id = ?
     LIMIT 1`,
  )
    .bind(slug.toLowerCase(), slug)
    .first<{ id: string; name: string; domain_id: string; config: string | null }>();

  if (!row) return null;

  const result = { tenantId: row.id, domainId: row.domain_id, tenantName: row.name, config: row.config };
  await env.CACHE_KV.put(cacheKey, JSON.stringify(result), { expirationTtl: 300 });
  return result;
}

// ---------------------------------------------------------------------------
// GET /chat/:tenantSlug/info — Widget initialization
// ---------------------------------------------------------------------------

chat.get("/:tenantSlug/info", async (c) => {
  const slug = c.req.param("tenantSlug");
  const tenant = await resolveTenant(slug, c.env);

  if (!tenant) {
    return c.json({ error: "Business not found" }, 404);
  }

  let assistantName = "Concierge AI";
  let tone = "friendly";
  let greeting = `Hi! Welcome to ${tenant.tenantName}. How can I help you today?`;
  let language = "en";

  if (tenant.config) {
    try {
      const config = JSON.parse(tenant.config);
      if (config.assistantName) assistantName = config.assistantName;
      if (config.tone) tone = config.tone;
      if (config.language) language = config.language;
      if (config.greeting) greeting = config.greeting;
    } catch { /* ignore */ }
  }

  return c.json({
    tenantName: tenant.tenantName,
    domain: tenant.domainId,
    assistantName,
    tone,
    greeting,
    language,
  });
});

// ---------------------------------------------------------------------------
// POST /chat/:tenantSlug — Send message
// ---------------------------------------------------------------------------

chat.post("/:tenantSlug", async (c) => {
  const slug = c.req.param("tenantSlug");
  const body = await c.req.json<{
    message?: string;
    sessionId?: string;
    visitorName?: string;
  }>();

  const messageText = String(body.message ?? "").trim();
  if (!messageText) {
    return c.json({ error: "message is required" }, 400);
  }

  if (messageText.length > 2000) {
    return c.json({ error: "Message too long (max 2000 chars)" }, 400);
  }

  // Resolve tenant
  const tenant = await resolveTenant(slug, c.env);
  if (!tenant) {
    return c.json({ error: "Business not found" }, 404);
  }

  // Session management
  let session: WebSession | null = null;
  if (body.sessionId) {
    session = await getWebSession(body.sessionId, c.env);
  }

  if (!session) {
    // New session
    const sessionId = `ws_${crypto.randomUUID().slice(0, 16)}`;
    const subscriberId = `web_${crypto.randomUUID().slice(0, 12)}`;
    session = {
      sessionId,
      tenantId: tenant.tenantId,
      domainId: tenant.domainId,
      tenantName: tenant.tenantName,
      subscriberId,
      startedAt: Date.now(),
      lastActivity: Date.now(),
      messageCount: 0,
    };
  }

  session.lastActivity = Date.now();
  session.messageCount++;
  await setWebSession(session, c.env);

  // Dispatch to DomainOrchestratorDO (synchronous — uses /admin-chat)
  const doKey = `${session.tenantId}:${session.domainId}:${session.subscriberId}`;
  const doId = c.env.DOMAIN_ORCHESTRATOR.idFromName(doKey);
  const stub = c.env.DOMAIN_ORCHESTRATOR.get(doId);

  const correlationId = generateCorrelationId();

  try {
    const doRes = await stub.fetch(new Request("https://do-orchestrator/admin-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tenantId: session.tenantId,
        domainId: session.domainId,
        subscriberId: session.subscriberId,
        message: messageText,
        correlationId,
      }),
    }));

    const result = (await doRes.json()) as {
      ok: boolean;
      reply?: string;
      intent?: string;
    };

    if (!result.ok) {
      log("error", "Web chat DO response not ok", { correlationId });
      return c.json({
        reply: "I'm having trouble right now. Please try again in a moment.",
        sessionId: session.sessionId,
        tenantName: session.tenantName,
      });
    }

    // Queue analytics
    void c.env.ANALYTICS_QUEUE.send({
      type: "message:web_chat",
      correlationId,
      tenantId: session.tenantId,
      domainId: session.domainId,
      subscriberId: session.subscriberId,
      timestamp: Date.now(),
    }).catch(() => {});

    return c.json({
      reply: result.reply ?? "How can I help you?",
      sessionId: session.sessionId,
      tenantName: session.tenantName,
      intent: result.intent,
    });
  } catch (err) {
    log("error", "Web chat dispatch failed", {
      error: err instanceof Error ? err.message : String(err),
      correlationId,
    });
    return c.json({
      reply: "Something went wrong. Please try again.",
      sessionId: session.sessionId,
      tenantName: session.tenantName,
    }, 500);
  }
});

// ---------------------------------------------------------------------------
// Privacy info (KDPA compliance — public endpoint, no auth)
// ---------------------------------------------------------------------------

chat.get("/privacy", (c) => {
  return c.json({
    dataController: "Concierge AI Technologies Ltd",
    jurisdiction: "Kenya",
    legislation: "Data Protection Act, 2019",
    regulator: "Office of the Data Protection Commissioner (ODPC)",
    regulatorUrl: "https://www.odpc.go.ke",
    rights: [
      "Right to be informed about data use",
      "Right to access your personal data",
      "Right to object to processing",
      "Right to correction of false data",
      "Right to deletion of false data",
      "Right to data portability",
      "Right not to be subject to automated decision-making",
    ],
    aiDisclosure: "This service uses AI (Llama 3.1) for intent classification and response generation. Automated decisions include lead scoring, fraud detection, and churn analysis.",
    contact: "privacy@concierge-ai.co",
    policyVersion: "1.0.0",
  });
});

// ---------------------------------------------------------------------------
// POST /chat/:tenantSlug/pay — Initialize guest room payment via Paystack
// ---------------------------------------------------------------------------
chat.post("/:tenantSlug/pay", async (c) => {
  const slug = c.req.param("tenantSlug");
  const body = await c.req.json<{
    sessionId: string;
    amount: number;
    email?: string;
    description?: string;
    bookingRef?: string;
  }>();

  if (!body.sessionId || !body.amount || body.amount < 100) {
    return c.json({ error: "sessionId and amount (min 100 KES) required" }, 400);
  }

  const tenant = await resolveTenant(slug, c.env);
  if (!tenant) return c.json({ error: "Business not found" }, 404);

  // Verify session belongs to this tenant
  const session = await getWebSession(body.sessionId, c.env);
  if (!session || session.tenantId !== tenant.tenantId) {
    return c.json({ error: "Invalid session" }, 401);
  }

  // Get tenant Paystack config from settings
  let paystackKey: string | undefined;
  if (tenant.config) {
    try {
      const config = JSON.parse(tenant.config) as Record<string, unknown>;
      if (config.paystackEnabled && config.paystackSecretKey) {
        paystackKey = String(config.paystackSecretKey);
      }
    } catch { /* ignore */ }
  }

  if (!paystackKey) {
    return c.json({ error: "Card payments not configured for this business" }, 400);
  }

  const reference = `guest_${tenant.tenantId.slice(0, 8)}_${Date.now()}`;
  const email = body.email ?? `${session.subscriberId}@guest.concierge-ai.co`;
  const amountInKobo = body.amount * 100; // KES to smallest unit

  const baseUrl = c.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
  const resp = await fetch(`${baseUrl}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${paystackKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountInKobo,
      reference,
      currency: "KES",
      metadata: {
        tenantId: tenant.tenantId,
        subscriberId: session.subscriberId,
        sessionId: session.sessionId,
        bookingRef: body.bookingRef,
        type: "guest_room_payment",
      },
      callback_url: `${c.env.DASHBOARD_URL ?? "https://concierge-ai.pmutua.workers.dev"}/chat/${slug}?payment=success&ref=${reference}`,
    }),
  });

  const data = await resp.json() as {
    status: boolean;
    data?: { access_code: string; authorization_url: string; reference: string };
  };

  if (!data.status || !data.data) {
    return c.json({ error: "Payment initialization failed" }, 502);
  }

  return c.json({
    ok: true,
    accessCode: data.data.access_code,
    reference: data.data.reference,
    authorizationUrl: data.data.authorization_url,
  });
});

export { chat };
