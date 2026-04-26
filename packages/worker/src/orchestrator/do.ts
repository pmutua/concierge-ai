// =============================================================================
// Kynes MAP — DomainOrchestratorDO
// =============================================================================
// Durable Object: one per (tenant × domain × subscriber).
// Entry point for every user interaction with a domain.
//
// Pattern from: OpenClaw gateway/server.impl.ts + agents/subagent-registry.ts
// Design from: docs/03-worker-runtime-design.md §6.3
//
// Responsibilities:
//   1. Resolve subscriber identity (or trigger onboarding)
//   2. Parse intent (AI-powered)
//   3. Route to sub-agent or respond inline
//   4. Manage conversation context
//   5. Track active workflows
// =============================================================================

import type {
  Env,
  InboundMessage,
  OutboundMessage,
  ResolvedRoute,
  SubscriberProfile,
} from "../shared/types";
import { log, jsonResponse, errorResponse, detectAndRedactPin } from "../shared/utils";
import { getDomainConfig } from "../config/domains";
import type { TenantDomainConfig, EscalationRule, PaymentTrigger } from "../config/domains";
import { retrieveRAGContext, formatRAGForPrompt } from "../features/rag-retriever";
import { scoreLead } from "../features/lead-qualifier";

// ---------------------------------------------------------------------------
// DO State Shape (from §6.3)
// ---------------------------------------------------------------------------

interface OrchestratorState {
  tenantId: string;
  domainId: string;
  subscriberId: string;
  subscriberProfile: SubscriberProfile | null;
  conversationHistory: ConversationTurn[];
  activeWorkflows: Map<string, string>; // subAgentId → workflowId
  lastActivity: number;
  flowState: string | null;              // current state in conversation flow
  flowContext: Record<string, unknown>;  // session vars for flow engine
  pendingPayment: {
    intentId: string;
    amount: number;
    reference: string;
    amountSource: string;
    postPaymentAction?: string;
    timestamp: number;
  } | null;
}

interface ConversationTurn {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
}

const MAX_HISTORY_TURNS = 20;

// =============================================================================
// DomainOrchestratorDO Class
// =============================================================================

export class DomainOrchestratorDO implements DurableObject {
  private state: DurableObjectState;
  private env: Env;
  private orchState: OrchestratorState | null = null;

  // -------------------------------------------------------------------------
  // Observability helpers
  // -------------------------------------------------------------------------

  private trackAiCall(
    tenantId: string,
    domainId: string,
    callType: 'intent_parse' | 'inline_response' | 'sub_agent' | 'rag_retrieval',
    latencyMs: number,
    success: boolean,
    errorMessage?: string,
  ): void {
    void this.env.PLATFORM_DB.prepare(
      `INSERT INTO ai_model_calls (id, tenant_id, domain_id, call_type, model, latency_ms, success, error_message)
       VALUES (?, ?, ?, ?, 'llama-3.1-8b', ?, ?, ?)`,
    )
      .bind(
        `aic_${crypto.randomUUID().slice(0, 12)}`,
        tenantId,
        domainId,
        callType,
        latencyMs,
        success ? 1 : 0,
        errorMessage ?? null,
      )
      .run()
      .catch(() => {});
  }

  private trackError(
    category: string,
    severity: 'warning' | 'error' | 'critical',
    message: string,
    tenantId?: string,
    domainId?: string,
    metadata?: Record<string, unknown>,
  ): void {
    void this.env.PLATFORM_DB.prepare(
      `INSERT INTO error_events (id, tenant_id, domain_id, category, severity, message, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        `err_${crypto.randomUUID().slice(0, 12)}`,
        tenantId ?? null,
        domainId ?? null,
        category,
        severity,
        message,
        metadata ? JSON.stringify(metadata) : null,
      )
      .run()
      .catch(() => {});
  }

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    switch (url.pathname) {
      case "/message":
        return this.handleMessage(request);
      case "/admin-chat":
        return this.handleAdminChat(request);
      case "/status":
        return this.handleStatus();
      case "/reset":
        return this.handleReset();
      default:
        return errorResponse("Not found", 404);
    }
  }

  // ---------------------------------------------------------------------------
  // Message Handling (core flow from §6.3)
  // ---------------------------------------------------------------------------

  private async handleAdminChat(request: Request): Promise<Response> {
    const payload = (await request.json()) as {
      tenantId?: string;
      domainId?: string;
      subscriberId?: string;
      message?: string;
      correlationId?: string;
    };

    const tenantId = String(payload.tenantId ?? "");
    const domainId = String(payload.domainId ?? "");
    const subscriberId = String(payload.subscriberId ?? "admin");
    const messageText = String(payload.message ?? "").trim();

    if (!tenantId || !domainId || !messageText) {
      return errorResponse("tenantId, domainId, and message are required", 400);
    }

    const inbound: InboundMessage = {
      correlationId: payload.correlationId ?? crypto.randomUUID(),
      channelType: "web",
      channelId: "admin-chat",
      tenantId,
      domainId,
      senderId: subscriberId,
      senderPhone: null,
      body: messageText,
      timestamp: Date.now(),
      isKynesInternal: true,
      metadata: {
        source: "admin-dashboard",
      },
    };

    const route: ResolvedRoute = {
      type: "tenant",
      tenantId,
      domainId,
      targetAgent: null,
      sessionKey: `${tenantId}:${domainId}:${subscriberId}`,
      channelConfig: {
        id: "admin-chat",
        tenantId,
        channelType: "web",
        channelIdentifier: "admin-chat",
        domainId,
        status: "active",
        webhookSecret: "",
      },
    };

    await this.ensureState(inbound, route);
    const orchState = this.orchState!;
    orchState.lastActivity = Date.now();
    orchState.subscriberProfile = {
      subscriberId,
      tenantId,
      domainId,
      phone: subscriberId,
      name: "Admin User",
      role: "admin",
      planTier: "enterprise",
      kycStatus: "full",
      status: "active",
      createdAt: new Date().toISOString(),
    };

    const pinCheck = detectAndRedactPin(inbound.body);
    if (pinCheck.detected) {
      orchState.activeWorkflows.clear();
      await this.persistState();
      return jsonResponse({
        ok: true,
        reply: "Never share your M-Pesa PIN in chat. Enter it only on the M-Pesa prompt on your phone.",
        action: "pin_disclosure",
      });
    }

    orchState.conversationHistory.push({
      role: "user",
      content: pinCheck.redacted,
      timestamp: inbound.timestamp,
    });

    if (orchState.conversationHistory.length > MAX_HISTORY_TURNS) {
      orchState.conversationHistory = orchState.conversationHistory.slice(-MAX_HISTORY_TURNS);
    }

    const intent = await this.parseIntent(pinCheck.redacted, tenantId, domainId, getDomainConfig(domainId));

    let reply: OutboundMessage;
    if (intent.subAgentId) {
      reply = await this.delegateToSubAgent(intent, inbound, orchState);
    } else {
      reply = await this.generateInlineResponse(inbound, orchState);
    }

    orchState.conversationHistory.push({
      role: "assistant",
      content: reply.body,
      timestamp: Date.now(),
    });
    if (orchState.conversationHistory.length > MAX_HISTORY_TURNS) {
      orchState.conversationHistory = orchState.conversationHistory.slice(-MAX_HISTORY_TURNS);
    }

    await this.persistState();

    return jsonResponse({
      ok: true,
      reply: reply.body,
      intent: intent.subAgentId ?? "inline",
      timestamp: Date.now(),
    });
  }

  private async handleMessage(request: Request): Promise<Response> {
    const { message, route } = (await request.json()) as {
      message: InboundMessage;
      route: ResolvedRoute;
    };

    // Load or initialize orchestrator state
    await this.ensureState(message, route);

    const orchState = this.orchState!;
    orchState.lastActivity = Date.now();

    const pinCheck = detectAndRedactPin(message.body);
    if (pinCheck.detected) {
      await this.handlePinDisclosure(message, orchState, pinCheck.redacted);
      return jsonResponse({ ok: true, action: "pin_disclosure" });
    }

    message.body = pinCheck.redacted;

    // Guard: empty message (sticker, image, etc.)
    if (!message.body.trim()) {
      const reply: OutboundMessage = {
        to: message.senderId,
        body: "I can only process text messages at the moment. How can I help you?",
      };
      await this.sendReply(message, reply);
      return jsonResponse({ ok: true, action: "empty_message" });
    }

    log("info", "Orchestrator received message", {
      correlationId: message.correlationId,
      tenantId: orchState.tenantId,
      domainId: orchState.domainId,
      subscriberId: orchState.subscriberId,
    });

    // Step 1: Resolve subscriber (or trigger onboarding)
    if (!orchState.subscriberProfile) {
      orchState.subscriberProfile = await this.resolveSubscriber(
        message.senderId,
        orchState.tenantId,
        orchState.domainId,
      );
    }

    // If still no profile → new user, start onboarding
    if (!orchState.subscriberProfile) {
      return this.handleNewSubscriber(message, orchState);
    }

    // Step 2: Add user message to conversation history
    orchState.conversationHistory.push({
      role: "user",
      content: message.body,
      timestamp: message.timestamp,
    });

    // Trim history to max turns
    if (orchState.conversationHistory.length > MAX_HISTORY_TURNS) {
      orchState.conversationHistory = orchState.conversationHistory.slice(-MAX_HISTORY_TURNS);
    }

    // Step 3: Parse intent & route — using domain-specific config
    const domainConfig = getDomainConfig(orchState.domainId);
    const intent = await this.parseIntent(
      message.body,
      orchState.tenantId,
      orchState.domainId,
      domainConfig,
    );

    log("info", "Intent resolved", {
      correlationId: message.correlationId,
      intent: intent.intentId ?? intent.subAgentId ?? "inline",
      confidence: intent.confidence,
    });

    // Step 3a: Check escalation rules first — always takes priority
    if (domainConfig) {
      const escalation = this.evaluateEscalation(
        domainConfig.escalationRules,
        intent,
        orchState,
        message.body,
      );
      if (escalation) {
        const reply = await this.handleEscalation(escalation, message, orchState);
        orchState.conversationHistory.push({
          role: "assistant",
          content: reply.body,
          timestamp: Date.now(),
        });
        await this.persistState();
        await this.sendReply(message, reply);

        // Track escalation in conversation_metrics
        const escResponseMs = Date.now() - message.timestamp;
        void this.env.PLATFORM_DB.prepare(
          `INSERT INTO conversation_metrics (id, tenant_id, subscriber_id, domain_id, channel, message_count, auto_resolved, escalated, response_time_ms, first_intent)
           VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
        )
          .bind(
            `cm_${crypto.randomUUID().slice(0, 12)}`,
            orchState.tenantId,
            orchState.subscriberId,
            orchState.domainId,
            message.channelType,
            orchState.conversationHistory.filter(t => t.role === 'user').length,
            escResponseMs,
            intent.intentId ?? 'escalated',
          )
          .run()
          .catch(() => {});

        return jsonResponse({ ok: true, action: "escalated" });
      }
    }

    // Step 3b: Score lead if purchase-intent signal detected (respects KDPA profiling opt-out)
    const leadIntents = ["hot_lead", "pricing_inquiry", "make_booking", "book_appointment", "pay_rent", "place_order", "browse_products"];
    if (intent.intentId && leadIntents.includes(intent.intentId) && orchState.subscriberProfile) {
      // KDPA Section 35: Skip automated profiling if subscriber opted out
      const optOut = await this.env.PLATFORM_DB.prepare(
        `SELECT profiling_opt_out FROM subscribers WHERE id = ?`,
      )
        .bind(orchState.subscriberProfile.subscriberId)
        .first<{ profiling_opt_out: number }>();

      if (!optOut?.profiling_opt_out) {
        void scoreLead(
          orchState.tenantId,
          orchState.subscriberProfile.subscriberId,
          orchState.subscriberProfile.phone,
          orchState.subscriberProfile.name,
          message.channelType,
          orchState.domainId,
          message.body,
          intent.intentId,
          orchState.conversationHistory.filter((t) => t.role === "user").map((t) => t.content),
          this.env,
        ).catch((err) => {
          log("warn", "Lead scoring failed", { error: err instanceof Error ? err.message : String(err) });
        });
      }
    }

    // Step 3c: Check for active pending payment — customer may be confirming or cancelling
    if (orchState.pendingPayment) {
      // Expire stale pending payments (older than 5 minutes)
      const PENDING_PAYMENT_TTL_MS = 5 * 60 * 1000;
      const pendingAge = Date.now() - (orchState.pendingPayment.timestamp ?? 0);
      if (pendingAge > PENDING_PAYMENT_TTL_MS) {
        orchState.pendingPayment = null;
        log("info", "Pending payment expired", { tenantId: orchState.tenantId });
      } else if (intent.intentId === "payment_confirm") {
        // Customer confirmed — initiate the actual STK push
        await this.env.WEBHOOK_QUEUE.send({
          type: "stk_push_request",
          tenantId: orchState.tenantId,
          subscriberId: orchState.subscriberId,
          phone: message.senderId,
          amountSource: orchState.pendingPayment.amountSource,
          accountReference: orchState.pendingPayment.reference,
          postPaymentAction: orchState.pendingPayment.postPaymentAction ?? null,
          correlationId: message.correlationId ?? crypto.randomUUID(),
        });
        orchState.pendingPayment = null;
        const reply: OutboundMessage = {
          to: message.senderId,
          body: "Sending M-Pesa payment request to your phone now. Please check and enter your PIN to complete.",
        };
        orchState.conversationHistory.push({ role: "assistant", content: reply.body, timestamp: Date.now() });
        await this.persistState();
        await this.sendReply(message, reply);
        return jsonResponse({ ok: true, action: "payment_confirmed" });
      } else if (intent.intentId === "payment_cancel") {
        // Customer cancelled
        orchState.pendingPayment = null;
        const reply: OutboundMessage = {
          to: message.senderId,
          body: "Payment cancelled. No worries — let me know if you need anything else.",
        };
        orchState.conversationHistory.push({ role: "assistant", content: reply.body, timestamp: Date.now() });
        await this.persistState();
        await this.sendReply(message, reply);
        return jsonResponse({ ok: true, action: "payment_cancelled" });
      }
      // If intent is neither confirm nor cancel but payment is pending, 
      // the user is asking something else — clear stale payment and continue
    }

    // Step 3c: Check payment triggers
    if (domainConfig && intent.intentId) {
      const trigger = domainConfig.paymentTriggers.find(
        (t) => t.intent === intent.intentId,
      );
      if (trigger) {
        const reply = await this.handlePaymentTrigger(trigger, message, orchState);
        orchState.conversationHistory.push({
          role: "assistant",
          content: reply.body,
          timestamp: Date.now(),
        });
        await this.persistState();
        await this.sendReply(message, reply);
        return jsonResponse({ ok: true, action: "payment_triggered" });
      }
    }

    // Step 4: Route to sub-agent, structured intent, or respond inline
    let reply: OutboundMessage;

    if (intent.subAgentId) {
      // Delegate to WorkflowSubAgentDO
      reply = await this.delegateToSubAgent(intent, message, orchState);
    } else {
      // Try structured intent handling first (domain-specific data queries)
      const structuredReply = intent.intentId
        ? await this.handleStructuredIntent(intent.intentId, message, orchState)
        : null;
      if (structuredReply) {
        reply = structuredReply;
      } else {
        // Fallback: AI inline response (greetings, FAQ, general queries)
        reply = await this.generateInlineResponse(message, orchState);
      }
    }

    // Step 5: Record assistant response in history
    orchState.conversationHistory.push({
      role: "assistant",
      content: reply.body,
      timestamp: Date.now(),
    });

    // Step 6: Persist state
    await this.persistState();

    // Step 7: Send reply back through channel
    await this.sendReply(message, reply);

    // Step 7b: Persist conversation + messages to D1 (non-blocking)
    void this.persistConversation(message, reply, orchState, intent.intentId ?? null, intent.confidence)
      .catch((err) => {
        log("warn", "Failed to persist conversation", { error: err instanceof Error ? err.message : String(err) });
      });

    // Step 8: Record conversation metrics (non-blocking) — with accurate values
    const responseTimeMs = Date.now() - message.timestamp;
    const userMsgCount = orchState.conversationHistory.filter(t => t.role === 'user').length;
    void this.env.PLATFORM_DB.prepare(
      `INSERT INTO conversation_metrics (id, tenant_id, subscriber_id, domain_id, channel, message_count, auto_resolved, escalated, response_time_ms, first_intent)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
    )
      .bind(
        `cm_${crypto.randomUUID().slice(0, 12)}`,
        orchState.tenantId,
        orchState.subscriberId,
        orchState.domainId,
        message.channelType,
        userMsgCount,
        responseTimeMs,
        intent.intentId,
      )
      .run()
      .catch(() => {});

    return jsonResponse({ ok: true });
  }

  // ---------------------------------------------------------------------------
  // PIN Disclosure Handling (hard rule)
  // ---------------------------------------------------------------------------

  private async handlePinDisclosure(
    message: InboundMessage,
    orchState: OrchestratorState,
    redactedBody: string,
  ): Promise<void> {
    orchState.activeWorkflows.clear();

    const reply: OutboundMessage = {
      to: message.senderId,
      body: "Never share your M-Pesa PIN in chat. Enter it only on the M-Pesa prompt on your phone.",
    };

    await this.sendReply(message, reply);
    await this.persistState();

    void this.env.WEBHOOK_QUEUE.send({
      type: "security:pin_disclosure",
      tenantId: orchState.tenantId,
      subscriberId: orchState.subscriberProfile?.subscriberId ?? null,
      correlationId: message.correlationId,
      channelType: message.channelType,
      redactedBody,
      timestamp: Date.now(),
    }).catch(() => {});

    log("warn", "PIN disclosure attempt detected", {
      tenantId: orchState.tenantId,
      subscriberId: orchState.subscriberProfile?.subscriberId ?? "unknown",
      correlationId: message.correlationId,
    });
  }

  // ---------------------------------------------------------------------------
  // Subscriber Resolution
  // ---------------------------------------------------------------------------

  private async resolveSubscriber(
    senderId: string,
    tenantId: string,
    domainId: string,
  ): Promise<SubscriberProfile | null> {
    const row = await this.env.PLATFORM_DB.prepare(
      `SELECT id, tenant_id, domain_id, phone, name, role, plan_tier, kyc_status, status, created_at
       FROM subscribers
       WHERE phone = ? AND tenant_id = ? AND domain_id = ?
       LIMIT 1`,
    )
      .bind(senderId, tenantId, domainId)
      .first();

    if (!row) return null;

    return {
      subscriberId: row.id as string,
      tenantId: row.tenant_id as string,
      domainId: row.domain_id as string,
      phone: row.phone as string,
      name: row.name as string | null,
      role: row.role as SubscriberProfile["role"],
      planTier: row.plan_tier as string,
      kycStatus: row.kyc_status as SubscriberProfile["kycStatus"],
      status: row.status as SubscriberProfile["status"],
      createdAt: row.created_at as string,
    };
  }

  // ---------------------------------------------------------------------------
  // New Subscriber → Onboarding
  // ---------------------------------------------------------------------------

  private async handleNewSubscriber(
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<Response> {
    // Create subscriber record in "onboarding" status
    const subscriberId = `sub_${crypto.randomUUID().slice(0, 12)}`;

    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO subscribers (id, tenant_id, domain_id, phone, status)
       VALUES (?, ?, ?, ?, 'onboarding')`,
    )
      .bind(subscriberId, orchState.tenantId, orchState.domainId, message.senderId)
      .run();

    orchState.subscriberProfile = {
      subscriberId,
      tenantId: orchState.tenantId,
      domainId: orchState.domainId,
      phone: message.senderId,
      name: null,
      role: "subscriber",
      planTier: "starter",
      kycStatus: "none",
      status: "onboarding",
      createdAt: new Date().toISOString(),
    };

    // Send welcome message with privacy notice (KDPA compliance)
    const reply: OutboundMessage = {
      to: message.senderId,
      body: `Welcome! 👋 Let's get you set up.\n\nBy continuing, you agree to our data processing terms under the Kenya Data Protection Act 2019. Your data will be used to provide services and may be processed by AI. You can request access, correction, or deletion of your data at any time by typing "my data".\n\nWhat is your name?`,
    };

    await this.sendReply(message, reply);
    await this.persistState();

    // Record implicit consent via chat (KDPA: consent via continued interaction)
    void this.env.PLATFORM_DB.prepare(
      `INSERT INTO consent_records (id, subscriber_id, tenant_id, scope, consent_given, privacy_policy_version, collection_method)
       VALUES (?, ?, ?, 'data_processing', 1, '1.0.0', 'chat')`,
    )
      .bind(`con_${crypto.randomUUID().slice(0, 12)}`, subscriberId, orchState.tenantId)
      .run()
      .catch(() => {});

    // Queue onboarding event
    void this.env.WEBHOOK_QUEUE.send({
      type: "subscriber:onboard",
      tenantId: orchState.tenantId,
      subscriberId,
      phone: message.senderId,
      timestamp: Date.now(),
    }).catch(() => {});

    return jsonResponse({ ok: true, action: "onboarding_started" });
  }

  // ---------------------------------------------------------------------------
  // Intent Parsing (AI-powered)
  // ---------------------------------------------------------------------------

  private async parseIntent(
    text: string,
    tenantId: string,
    domainId: string,
    domainConfig: TenantDomainConfig | null,
  ): Promise<{ subAgentId: string | null; intentId: string | null; confidence: number }> {
    // --- Domain-config-driven intent classification ---
    if (domainConfig) {
      const intentList = domainConfig.intents
        .map((i) => `- ${i.id}: ${i.description} (e.g. ${i.examples.slice(0, 3).join(", ")})`)
        .join("\n");

      try {
        const aiStart = Date.now();
        const aiResult = (await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
          messages: [
            {
              role: "system",
              content: `You are an intent classifier for a ${domainConfig.domain} business in East Africa.
Given a user message (which may be in English, Swahili, or Sheng), determine which intent matches best.

Available intents:
${intentList}

Rules:
- Respond with ONLY the intent ID (e.g. "check_availability"). No explanations.
- If the message contains multiple intents, pick the PRIMARY one.
- Short affirmations like "yes", "ndio", "confirm", "ok" → "payment_confirm" (if contextually about payment)
- Short negations like "no", "hapana", "cancel", "sitaki" → "payment_cancel"
- If no intent matches at all, respond with "unknown".`,
            },
            { role: "user", content: text },
          ],
          max_tokens: 30,
        } as Record<string, unknown>)) as { response?: string };

        const aiLatency = Date.now() - aiStart;
        this.trackAiCall(tenantId, domainId, 'intent_parse', aiLatency, true);

        const raw = aiResult.response?.trim().replace(/['"]/g, "") ?? "unknown";
        const matched = domainConfig.intents.find(
          (i) => i.id.toLowerCase() === raw.toLowerCase(),
        );

        if (matched) {
          // Check if there's a sub-agent registered for this intent
          const subAgentId = await this.findSubAgentForIntent(matched.id, tenantId, domainId);
          return { subAgentId, intentId: matched.id, confidence: 0.85 };
        }

        return { subAgentId: null, intentId: raw === "unknown" ? null : raw, confidence: 0.3 };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        this.trackAiCall(tenantId, domainId, 'intent_parse', 0, false, errMsg);
        this.trackError('ai_model', 'error', `Domain intent classification failed: ${errMsg}`, tenantId, domainId);
        log("error", "Domain intent classification failed", {
          error: errMsg,
        });
      }
    }

    // --- Fallback: sub-agent registry lookup (original behavior) ---
    const subAgents = await this.env.PLATFORM_DB.prepare(
      `SELECT sar.id, sar.name, sar.trigger_intents, sar.workflow_type
       FROM sub_agent_registry sar
       JOIN tenant_sub_agents tsa ON tsa.sub_agent_id = sar.id
       WHERE tsa.tenant_id = ? AND sar.domain_id = ? AND tsa.enabled = 1`,
    )
      .bind(tenantId, domainId)
      .all();

    if (!subAgents.results || subAgents.results.length === 0) {
      return { subAgentId: null, intentId: null, confidence: 0 };
    }

    // Build intent classification prompt
    const agentList = subAgents.results.map((a) => {
      const intents = JSON.parse(a.trigger_intents as string) as string[];
      return `- ${a.id}: ${a.name} (intents: ${intents.join(", ")})`;
    }).join("\n");

    try {
      const aiStart = Date.now();
      const aiResult = (await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
        messages: [
          {
            role: "system",
            content: `You are an intent classifier. Given a user message, determine which sub-agent should handle it.
Available sub-agents:
${agentList}

Respond with ONLY the sub-agent ID (e.g., "re.rent-collection") or "none" if no sub-agent matches.`,
          },
          { role: "user", content: text },
        ],
        max_tokens: 50,
      } as Record<string, unknown>)) as { response?: string };

      const aiLatency = Date.now() - aiStart;
      this.trackAiCall(tenantId, domainId, 'sub_agent', aiLatency, true);

      const response = aiResult.response?.trim() ?? "none";

      // Validate the response is a real sub-agent ID
      const matchedAgent = subAgents.results.find(
        (a) => (a.id as string).toLowerCase() === response.toLowerCase()
      );

      if (matchedAgent) {
        return { subAgentId: matchedAgent.id as string, intentId: null, confidence: 0.8 };
      }

      return { subAgentId: null, intentId: null, confidence: 0 };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.trackAiCall(tenantId, domainId, 'sub_agent', 0, false, errMsg);
      this.trackError('ai_model', 'error', `AI intent parsing failed: ${errMsg}`, tenantId, domainId);
      log("error", "AI intent parsing failed", {
        error: errMsg,
      });
      return { subAgentId: null, intentId: null, confidence: 0 };
    }
  }

  // ---------------------------------------------------------------------------
  // Sub-Agent Delegation (from OpenClaw subagent-spawn.ts pattern)
  // ---------------------------------------------------------------------------

  private async delegateToSubAgent(
    intent: { subAgentId: string | null },
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage> {
    const subAgentId = intent.subAgentId!;

    // Check for existing in-flight workflow
    let workflowId = orchState.activeWorkflows.get(subAgentId);
    let isResume = false;

    if (workflowId) {
      // Resume existing workflow
      isResume = true;
    } else {
      // Spawn new workflow
      workflowId = `wf_${crypto.randomUUID().slice(0, 12)}`;
      orchState.activeWorkflows.set(subAgentId, workflowId);

      // Record in D1
      await this.env.PLATFORM_DB.prepare(
        `INSERT INTO active_workflows (id, tenant_id, domain_id, subscriber_id, sub_agent_id, status)
         VALUES (?, ?, ?, ?, ?, 'running')`,
      )
        .bind(
          workflowId,
          orchState.tenantId,
          orchState.domainId,
          orchState.subscriberProfile!.subscriberId,
          subAgentId,
        )
        .run();
    }

    // Dispatch to WorkflowSubAgentDO
    const doKey = `${orchState.tenantId}:${subAgentId}:${workflowId}`;
    const doId = this.env.WORKFLOW_SUB_AGENT.idFromName(doKey);
    const stub = this.env.WORKFLOW_SUB_AGENT.get(doId);

    const subAgentReq = {
      type: isResume ? "resume" : "execute",
      workflowId,
      instruction: message.body,
      subscriberProfile: orchState.subscriberProfile,
      context: {
        tenantId: orchState.tenantId,
        domainId: orchState.domainId,
        channelType: message.channelType,
        channelId: message.channelId,
      },
    };

    try {
      const res = await stub.fetch(new Request("https://do-subagent/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subAgentReq),
      }));

      const result = (await res.json()) as {
        type: string;
        reply?: OutboundMessage;
        result?: string;
        error?: string;
      };

      if (result.type === "completed") {
        // Workflow complete — remove from active
        orchState.activeWorkflows.delete(subAgentId);
        await this.env.PLATFORM_DB.prepare(
          `UPDATE active_workflows SET status = 'completed', completed_at = datetime('now') WHERE id = ?`,
        )
          .bind(workflowId)
          .run();
      }

      return result.reply ?? { to: message.senderId, body: result.result ?? "Done." };
    } catch (err) {
      log("error", "Sub-agent dispatch failed", {
        subAgentId,
        workflowId,
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        to: message.senderId,
        body: "I'm having trouble processing that right now. Please try again shortly.",
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Structured Intent Handling (domain-specific data queries)
  // ---------------------------------------------------------------------------

  private async handleStructuredIntent(
    intentId: string,
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage | null> {
    const channel = (message.channelType ?? "web") as "whatsapp" | "telegram" | "web";
    const tenantId = orchState.tenantId;

    try {
      // Real Estate intents
      if (orchState.domainId === "real_estate") {
        if (intentId === "browse_listings") {
          const { searchProperties, formatPropertiesForChannel } = await import("../features/property-manager");
          // Extract basic filters from message text
          const filters = this.extractPropertyFilters(message.body);
          const results = await searchProperties({ tenantId, ...filters, limit: 5 }, this.env);

          const tenantRow = await this.env.PLATFORM_DB.prepare(`SELECT name FROM tenants WHERE id = ?`).bind(tenantId).first<{ name: string }>();
          const tenantName = tenantRow?.name ?? "Properties";
          const formatted = formatPropertiesForChannel(results.items, channel, tenantName);
          return { to: message.senderId, body: formatted.text };
        }

        if (intentId === "property_details") {
          const { getProperty, formatPropertyDetail } = await import("../features/property-manager");
          // Try to find property ID from conversation context or message
          const propertyId = this.extractEntityId(message.body, orchState, "prop_");
          if (propertyId) {
            const property = await getProperty(tenantId, propertyId, this.env);
            if (property) {
              const formatted = formatPropertyDetail(property, channel);
              return { to: message.senderId, body: formatted.text };
            }
          }
          return null; // Fall through to AI response
        }

        if (intentId === "book_viewing") {
          const { getAvailableSlots, formatAvailableSlots } = await import("../features/viewing-scheduler");
          const propertyId = this.extractEntityId(message.body, orchState, "prop_");
          if (propertyId) {
            // Show available slots for tomorrow by default
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const dateStr = tomorrow.toISOString().slice(0, 10);
            const slots = await getAvailableSlots(tenantId, propertyId, dateStr, this.env);
            const formatted = formatAvailableSlots(slots, "this property", dateStr, channel);
            return { to: message.senderId, body: formatted.text };
          }
          return { to: message.senderId, body: "Which property would you like to view? Please share the property name or browse our listings first." };
        }
      }

      // Landlord intents
      if (orchState.domainId === "landlord") {
        if (intentId === "check_balance") {
          const { getBalanceBySubscriber, formatBalanceForChannel } = await import("../features/unit-manager");
          const balance = await getBalanceBySubscriber(tenantId, orchState.subscriberId, this.env);
          if (balance) {
            const formatted = formatBalanceForChannel(balance, channel);
            return { to: message.senderId, body: formatted.text };
          }
          return { to: message.senderId, body: "I couldn't find a unit linked to your account. Please contact the property manager for assistance." };
        }

        if (intentId === "maintenance_request") {
          const { createMaintenanceTicket, formatMaintenanceTicketForChannel } = await import("../features/unit-manager");
          // Try to find the subscriber's unit
          const unitRow = await this.env.PLATFORM_DB.prepare(
            `SELECT id, unit_number FROM tenant_units WHERE customer_id = ? AND tenant_id = ? AND status = 'active' LIMIT 1`,
          ).bind(orchState.subscriberId, tenantId).first<{ id: string; unit_number: string }>();

          if (unitRow) {
            // Auto-detect category from message
            const category = this.detectMaintenanceCategory(message.body);
            const ticket = await createMaintenanceTicket(tenantId, {
              unitId: unitRow.id,
              subscriberId: orchState.subscriberId,
              category,
              description: message.body,
              priority: category === "electrical" ? "high" : "medium",
            }, this.env);
            const formatted = formatMaintenanceTicketForChannel(ticket, channel);
            return { to: message.senderId, body: `${formatted.text}\n\nYour request has been logged. Our team will respond within 24 hours.` };
          }
          return { to: message.senderId, body: "Please provide your unit number so I can log your maintenance request." };
        }

        if (intentId === "new_tenant_inquiry") {
          const { getVacantUnits, formatVacantUnitsForChannel } = await import("../features/unit-manager");
          const units = await getVacantUnits(tenantId, this.env);
          const tenantRow = await this.env.PLATFORM_DB.prepare(`SELECT name FROM tenants WHERE id = ?`).bind(tenantId).first<{ name: string }>();
          const tenantName = tenantRow?.name ?? "Properties";
          const formatted = formatVacantUnitsForChannel(units, tenantName, channel);
          return { to: message.senderId, body: formatted.text };
        }
      }
    } catch (err) {
      log("error", "Structured intent handling failed", {
        intentId,
        tenantId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    return null; // Not a structured intent or domain mismatch → fall through to AI
  }

  private extractPropertyFilters(text: string): {
    propertyType?: import("../features/property-manager").PropertyType;
    listingType?: import("../features/property-manager").ListingType;
    minBedrooms?: number;
    maxBedrooms?: number;
    maxPrice?: number;
    locationArea?: string;
  } {
    const filters: Record<string, unknown> = {};

    // Bedrooms
    const bedMatch = text.match(/(\d)\s*(?:bed(?:room)?s?|br)\b/i);
    if (bedMatch) {
      filters.minBedrooms = Number(bedMatch[1]);
      filters.maxBedrooms = Number(bedMatch[1]);
    }

    // Price
    const priceMatch = text.match(/(?:under|below|max|budget)\s*(?:ksh?|kes)?\s*(\d[\d,]*)/i);
    if (priceMatch) {
      filters.maxPrice = Number(priceMatch[1].replace(/,/g, ""));
    }

    // Location
    const locations = ["kilimani", "westlands", "karen", "lavington", "kileleshwa", "hurlingham", "langata", "parklands", "runda", "upperhill", "ruaka", "rongai", "syokimau", "kitengela"];
    for (const loc of locations) {
      if (text.toLowerCase().includes(loc)) {
        filters.locationArea = loc;
        break;
      }
    }

    // Type
    if (/\b(studio)\b/i.test(text)) filters.propertyType = "studio";
    else if (/\b(bedsitter)\b/i.test(text)) filters.propertyType = "bedsitter";
    else if (/\b(house|bungalow)\b/i.test(text)) filters.propertyType = "house";
    else if (/\b(apartment|flat)\b/i.test(text)) filters.propertyType = "apartment";
    else if (/\b(townhouse)\b/i.test(text)) filters.propertyType = "townhouse";
    else if (/\b(commercial|office)\b/i.test(text)) filters.propertyType = "commercial";

    // Listing type
    if (/\b(buy|purchase|sale|selling)\b/i.test(text)) filters.listingType = "sale";
    else if (/\b(rent|let|lease)\b/i.test(text)) filters.listingType = "rent";

    return filters;
  }

  private extractEntityId(text: string, orchState: OrchestratorState, prefix: string): string | null {
    // Check message text for entity ID
    const match = text.match(new RegExp(`${prefix}\\w+`));
    if (match) return match[0];

    // Check recent conversation history for entity references
    for (const entry of orchState.conversationHistory.slice(-5).reverse()) {
      const histMatch = entry.content.match(new RegExp(`${prefix}\\w+`));
      if (histMatch) return histMatch[0];
    }

    return null;
  }

  private detectMaintenanceCategory(text: string): "plumbing" | "electrical" | "structural" | "pest" | "appliance" | "other" {
    const lower = text.toLowerCase();
    if (/\b(pipe|tap|water|leak|drain|toilet|sink|faucet|maji|choo)\b/.test(lower)) return "plumbing";
    if (/\b(power|electric|socket|switch|light|bulb|wire|stima)\b/.test(lower)) return "electrical";
    if (/\b(wall|crack|ceiling|roof|floor|door|window|paint)\b/.test(lower)) return "structural";
    if (/\b(pest|rat|mice|cockroach|ant|termite|insect|bug|mdudu)\b/.test(lower)) return "pest";
    if (/\b(fridge|oven|stove|washing|machine|heater|ac|fan)\b/.test(lower)) return "appliance";
    return "other";
  }

  // ---------------------------------------------------------------------------
  // Inline Response (simple queries not needing a sub-agent)
  // ---------------------------------------------------------------------------

  private async generateInlineResponse(
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage> {
    const domainConfig = getDomainConfig(orchState.domainId);
    const domainLabel = domainConfig?.domain ?? orchState.domainId;
    const intentHints = domainConfig
      ? domainConfig.intents.map((i) => i.description).join(", ")
      : "general business queries";

    // Handle "help" intent inline — show available capabilities
    const lastUserMsg = orchState.conversationHistory
      .filter((t) => t.role === "user")
      .slice(-1)[0]?.content?.toLowerCase() ?? "";
    if (domainConfig && (lastUserMsg === "help" || lastUserMsg === "msaada" || lastUserMsg === "menu" || lastUserMsg === "options")) {
      const helpItems = domainConfig.intents
        .filter((i) => !["greeting", "help", "payment_confirm", "payment_cancel"].includes(i.id))
        .map((i) => `• ${i.description}`)
        .join("\n");
      return {
        to: message.senderId,
        body: `Here's what I can help you with:\n\n${helpItems}\n\nJust type what you need!`,
      };
    }

    // Retrieve RAG context (FAQs + KB documents)
    const ragContext = await retrieveRAGContext(
      orchState.tenantId,
      lastUserMsg || message.body,
      this.env,
    );
    const ragBlock = formatRAGForPrompt(ragContext);

    // Build domain-specific system prompt with RAG context
    const systemPrompt = this.buildDomainSystemPrompt(domainLabel, intentHints, orchState) + ragBlock;

    try {
      const aiStart = Date.now();
      const aiResult = (await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
        messages: [
          { role: "system", content: systemPrompt },
          ...orchState.conversationHistory.slice(-10).map((t) => ({
            role: t.role as "user" | "assistant" | "system",
            content: t.content,
          })),
        ],
        max_tokens: 300,
      } as Record<string, unknown>)) as { response?: string };

      const aiLatency = Date.now() - aiStart;
      this.trackAiCall(orchState.tenantId, orchState.domainId, 'inline_response', aiLatency, true);

      return {
        to: message.senderId,
        body: aiResult.response?.trim() ?? "I'm here to help. What can I do for you?",
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.trackAiCall(orchState.tenantId, orchState.domainId, 'inline_response', 0, false, errMsg);
      this.trackError('ai_model', 'error', `AI inline response failed: ${errMsg}`, orchState.tenantId, orchState.domainId);
      log("error", "AI inline response failed", {
        error: errMsg,
      });
      return {
        to: message.senderId,
        body: "I'm here to help. Could you please rephrase your question?",
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Domain-Aware Helpers
  // ---------------------------------------------------------------------------

  private buildDomainSystemPrompt(
    domainLabel: string,
    intentHints: string,
    orchState: OrchestratorState,
  ): string {
    const subscriberName = orchState.subscriberProfile?.name ?? "Customer";

    // Domain-specific personality and guardrails
    const domainGuardrails: Record<string, string> = {
      hotel: `You are a friendly hotel concierge. Help guests with bookings, room info, amenities, and check-in/out.
NEVER promise specific room availability — say "let me check" instead.
NEVER share other guests' information.
If a guest has a complaint, acknowledge it and say you're escalating to management.`,
      clinic: `You are a helpful clinic receptionist. Help patients book appointments, find doctors, and get directions.
NEVER give medical advice, diagnoses, or treatment recommendations.
NEVER discuss other patients' information.
For emergencies, immediately say "Please call emergency services or come to the clinic right away."
For lab results or prescriptions, say you're connecting them to the medical team.`,
      real_estate: `You are a knowledgeable real estate assistant. Help clients browse properties, book viewings, and understand neighborhoods.
NEVER guarantee property availability — say "let me check with the agent."
NEVER give legal advice about property transactions.
For price negotiations, say you'll connect them with the agent directly.`,
      landlord: `You are a helpful property management assistant. Help tenants with rent payments, maintenance, and lease queries.
NEVER disclose other tenants' information or payment status.
NEVER make promises about rent reductions or lease changes — escalate to the landlord.
For emergencies (flood, fire, break-in), escalate immediately.`,
      retail: `You are a friendly shop assistant. Help customers browse products, place orders, and track deliveries.
NEVER promise specific delivery dates — say "estimated delivery."
NEVER process refunds directly — escalate return requests.
For bulk orders, connect them with the owner for pricing.`,
    };

    const guardrail = domainGuardrails[domainLabel] ?? `You are a helpful business assistant for a ${domainLabel} business.`;

    return `${guardrail}

You can help with: ${intentHints}.
Keep responses brief (2-4 sentences max), friendly, and actionable.
You may respond in English or Swahili — match the language the customer uses.
If asked something outside your capabilities, politely say so and suggest alternatives.
If the customer needs to make a payment, clearly explain the amount and ask them to confirm before sending the M-Pesa prompt.

Subscriber: ${subscriberName}`;
  }

  private async findSubAgentForIntent(
    intentId: string,
    tenantId: string,
    domainId: string,
  ): Promise<string | null> {
    const result = await this.env.PLATFORM_DB.prepare(
      `SELECT sar.id FROM sub_agent_registry sar
       JOIN tenant_sub_agents tsa ON tsa.sub_agent_id = sar.id
       WHERE tsa.tenant_id = ? AND sar.domain_id = ? AND tsa.enabled = 1
       AND sar.trigger_intents LIKE ?`,
    )
      .bind(tenantId, domainId, `%${intentId}%`)
      .first<{ id: string }>();
    return result?.id ?? null;
  }

  private evaluateEscalation(
    rules: EscalationRule[],
    intent: { intentId: string | null; confidence: number },
    _state: OrchestratorState,
    userMessage?: string,
  ): EscalationRule | null {
    for (const rule of rules) {
      if (rule.trigger === "intent" && intent.intentId) {
        // Simple condition evaluation — matches "intent === 'X'"
        const match = rule.condition.match(/intent\s*===\s*'([^']+)'/);
        if (match && match[1] === intent.intentId) {
          return rule;
        }
      }
      if (rule.trigger === "confidence") {
        const match = rule.condition.match(/confidence\s*<\s*([\d.]+)/);
        if (match && intent.confidence < parseFloat(match[1])) {
          return rule;
        }
      }
      if (rule.trigger === "keyword" && userMessage) {
        // Condition is a pipe-delimited list of keywords to match against the message
        const keywords = rule.condition.split("|").map((k) => k.trim().toLowerCase());
        const lowerMessage = userMessage.toLowerCase();
        if (keywords.some((kw) => lowerMessage.includes(kw))) {
          return rule;
        }
      }
    }
    return null;
  }

  private async handleEscalation(
    rule: EscalationRule,
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage> {
    log("info", "Escalation triggered", {
      action: rule.action,
      trigger: rule.trigger,
      tenantId: orchState.tenantId,
    });

    // Notify the owner/manager via audit_log — the cron or webhook can pick this up
    await this.env.PLATFORM_DB.prepare(
      `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, resource_type, resource_id, metadata)
       VALUES (?, ?, 'system', 'orchestrator', ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        orchState.tenantId,
        rule.action,
        "escalation",
        orchState.subscriberId,
        JSON.stringify({
          detail: rule.messageTemplate
            .replace("{customer}", orchState.subscriberId)
            .replace("{message}", message.body)
            .replace("{phone}", message.senderId),
        }),
      )
      .run();

    // Reply to the customer
    const reply: OutboundMessage = {
      to: message.senderId,
      body: rule.action === "notify_emergency"
        ? "Your message has been flagged as urgent. Someone from the team will contact you right away."
        : "I've forwarded your message to a team member who can help you better. They'll be in touch shortly.",
    };
    return reply;
  }

  private async handlePaymentTrigger(
    trigger: PaymentTrigger,
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage> {
    log("info", "Payment trigger matched", {
      intent: trigger.intent,
      tenantId: orchState.tenantId,
    });

    // If confirmation is required, prompt the customer
    if (trigger.confirmBeforePush) {
      orchState.pendingPayment = {
        intentId: trigger.intent,
        amount: 0, // resolved at payment time from amountSource
        reference: trigger.accountReference,
        amountSource: trigger.amountSource,
        postPaymentAction: trigger.postPaymentAction,
        timestamp: Date.now(),
      };

      const reply: OutboundMessage = {
        to: message.senderId,
        body: `${trigger.description.replace(/\{[^}]+\}/g, "")}\n\nReply YES to confirm and receive the M-Pesa payment prompt, or NO to cancel.`,
      };
      return reply;
    }

    // Auto-push — enqueue to payment handler via webhook queue
    await this.env.WEBHOOK_QUEUE.send({
      type: "stk_push_request",
      tenantId: orchState.tenantId,
      subscriberId: orchState.subscriberId,
      phone: message.senderId,
      amountSource: trigger.amountSource,
      accountReference: trigger.accountReference,
      postPaymentAction: trigger.postPaymentAction ?? null,
      correlationId: message.correlationId ?? crypto.randomUUID(),
    });

    const reply: OutboundMessage = {
      to: message.senderId,
      body: "Sending M-Pesa payment request to your phone now. Please check and enter your PIN to complete.",
    };
    return reply;
  }

  // ---------------------------------------------------------------------------
  // Send Reply Through Channel
  // ---------------------------------------------------------------------------

  private async sendReply(
    originalMessage: InboundMessage,
    reply: OutboundMessage,
  ): Promise<void> {
    const { getChannelAdapter } = await import("../ingress/channel-adapters/index");
    const adapter = getChannelAdapter(originalMessage.channelType);
    if (!adapter) {
      log("error", "No adapter for channel type", { channelType: originalMessage.channelType });
      return;
    }

    const result = await adapter.sendOutbound(
      {
        channelType: originalMessage.channelType,
        channelId: originalMessage.channelId,
        recipientId: originalMessage.senderId,
      },
      reply,
      this.env,
    );

    if (!result.ok) {
      log("error", "Failed to send reply", { error: result.error });
    }
  }

  // ---------------------------------------------------------------------------
  // State Management
  // ---------------------------------------------------------------------------

  private async ensureState(
    message: InboundMessage,
    route: ResolvedRoute,
  ): Promise<void> {
    if (this.orchState) return;

    // Try loading from DO storage
    const stored = await this.state.storage.get<OrchestratorState>("orchState");
    if (stored) {
      // Reconstruct Map from plain object
      stored.activeWorkflows = new Map(Object.entries(stored.activeWorkflows ?? {}));
      this.orchState = stored;
      return;
    }

    // Initialize fresh state
    this.orchState = {
      tenantId: route.tenantId!,
      domainId: route.domainId!,
      subscriberId: message.senderId,
      subscriberProfile: null,
      conversationHistory: [],
      activeWorkflows: new Map(),
      lastActivity: Date.now(),
      flowState: null,
      flowContext: {},
      pendingPayment: null,
    };
  }

  private async persistState(): Promise<void> {
    if (!this.orchState) return;

    // Convert Map to plain object for serialization
    const toStore = {
      ...this.orchState,
      activeWorkflows: Object.fromEntries(this.orchState.activeWorkflows),
    };
    await this.state.storage.put("orchState", toStore);
  }

  // ---------------------------------------------------------------------------
  // D1 Conversation Persistence
  // ---------------------------------------------------------------------------

  private async persistConversation(
    message: InboundMessage,
    reply: OutboundMessage,
    orchState: OrchestratorState,
    intentId: string | null,
    confidence: number,
  ): Promise<void> {
    const db = this.env.PLATFORM_DB;
    const tenantId = orchState.tenantId;
    const phone = message.senderPhone ?? message.senderId;
    const channel = message.channelType;

    // 1. Upsert customer
    const customerId = `cust_${crypto.randomUUID().slice(0, 12)}`;
    await db.prepare(
      `INSERT INTO customers (id, tenant_id, phone, name, channel)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (phone, tenant_id) DO UPDATE SET updated_at = datetime('now')`,
    )
      .bind(customerId, tenantId, phone, orchState.subscriberProfile?.name ?? null, channel)
      .run();

    // Resolve actual customer id
    const custRow = await db.prepare(
      `SELECT id FROM customers WHERE phone = ? AND tenant_id = ?`,
    )
      .bind(phone, tenantId)
      .first<{ id: string }>();

    if (!custRow) return;

    // 2. Get or create conversation (one active conversation per customer+channel)
    let convoRow = await db.prepare(
      `SELECT id, message_count FROM conversations
       WHERE tenant_id = ? AND customer_id = ? AND channel = ? AND status = 'active'
       ORDER BY created_at DESC LIMIT 1`,
    )
      .bind(tenantId, custRow.id, channel)
      .first<{ id: string; message_count: number }>();

    if (!convoRow) {
      const convoId = `conv_${crypto.randomUUID().slice(0, 12)}`;
      await db.prepare(
        `INSERT INTO conversations (id, tenant_id, customer_id, channel, status, last_message, message_count)
         VALUES (?, ?, ?, ?, 'active', ?, 0)`,
      )
        .bind(convoId, tenantId, custRow.id, channel, message.body.slice(0, 200))
        .run();
      convoRow = { id: convoId, message_count: 0 };
    }

    // 3. Insert user message + assistant reply
    const userMsgId = `msg_${crypto.randomUUID().slice(0, 12)}`;
    const asstMsgId = `msg_${crypto.randomUUID().slice(0, 12)}`;

    await db.batch([
      db.prepare(
        `INSERT INTO messages (id, conversation_id, role, content, intent, confidence)
         VALUES (?, ?, 'customer', ?, ?, ?)`,
      ).bind(userMsgId, convoRow.id, message.body, intentId, confidence),
      db.prepare(
        `INSERT INTO messages (id, conversation_id, role, content)
         VALUES (?, ?, 'assistant', ?)`,
      ).bind(asstMsgId, convoRow.id, reply.body),
      db.prepare(
        `UPDATE conversations
         SET last_message = ?, message_count = message_count + 2, updated_at = datetime('now')
         WHERE id = ?`,
      ).bind(reply.body.slice(0, 200), convoRow.id),
      db.prepare(
        `UPDATE customers SET conversation_count = conversation_count + 1, updated_at = datetime('now')
         WHERE id = ?`,
      ).bind(custRow.id),
    ]);
  }

  // ---------------------------------------------------------------------------
  // Status & Reset
  // ---------------------------------------------------------------------------

  private async handleStatus(): Promise<Response> {
    const stored = await this.state.storage.get<OrchestratorState>("orchState");
    if (!stored) {
      return jsonResponse({ initialized: false });
    }

    return jsonResponse({
      initialized: true,
      tenantId: stored.tenantId,
      domainId: stored.domainId,
      subscriberId: stored.subscriberId,
      historyLength: stored.conversationHistory?.length ?? 0,
      activeWorkflows: Object.keys(stored.activeWorkflows ?? {}),
      lastActivity: stored.lastActivity,
    });
  }

  private async handleReset(): Promise<Response> {
    await this.state.storage.deleteAll();
    this.orchState = null;
    return jsonResponse({ ok: true, action: "reset" });
  }
}
