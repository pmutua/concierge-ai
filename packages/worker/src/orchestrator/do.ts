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
      channelId: "copilot-admin",
      tenantId,
      domainId,
      senderId: subscriberId,
      senderPhone: null,
      body: messageText,
      timestamp: Date.now(),
      isKynesInternal: true,
      metadata: {
        source: "copilotkit",
      },
    };

    const route: ResolvedRoute = {
      type: "tenant",
      tenantId,
      domainId,
      targetAgent: null,
      sessionKey: `${tenantId}:${domainId}:${subscriberId}`,
      channelConfig: {
        id: "copilot-admin",
        tenantId,
        channelType: "web",
        channelIdentifier: "copilot-admin",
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

    const intent = await this.parseIntent(pinCheck.redacted, tenantId, domainId);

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

    // Step 3: Parse intent & route
    const intent = await this.parseIntent(
      message.body,
      orchState.tenantId,
      orchState.domainId,
    );

    log("info", "Intent resolved", {
      correlationId: message.correlationId,
      intent: intent.subAgentId ?? "inline",
    });

    // Step 4: Route to sub-agent or respond inline
    let reply: OutboundMessage;

    if (intent.subAgentId) {
      // Delegate to WorkflowSubAgentDO
      reply = await this.delegateToSubAgent(intent, message, orchState);
    } else {
      // Simple inline response (greetings, FAQ, status checks)
      reply = await this.generateInlineResponse(message, orchState);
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

    // Send welcome message
    const reply: OutboundMessage = {
      to: message.senderId,
      body: `Welcome! 👋 Let's get you set up. What is your name?`,
    };

    await this.sendReply(message, reply);
    await this.persistState();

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
  ): Promise<{ subAgentId: string | null; confidence: number }> {
    // Load available sub-agents for this tenant + domain
    const subAgents = await this.env.PLATFORM_DB.prepare(
      `SELECT sar.id, sar.name, sar.trigger_intents, sar.workflow_type
       FROM sub_agent_registry sar
       JOIN tenant_sub_agents tsa ON tsa.sub_agent_id = sar.id
       WHERE tsa.tenant_id = ? AND sar.domain_id = ? AND tsa.enabled = 1`,
    )
      .bind(tenantId, domainId)
      .all();

    if (!subAgents.results || subAgents.results.length === 0) {
      return { subAgentId: null, confidence: 0 };
    }

    // Build intent classification prompt
    const agentList = subAgents.results.map((a) => {
      const intents = JSON.parse(a.trigger_intents as string) as string[];
      return `- ${a.id}: ${a.name} (intents: ${intents.join(", ")})`;
    }).join("\n");

    try {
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

      const response = aiResult.response?.trim() ?? "none";

      // Validate the response is a real sub-agent ID
      const matchedAgent = subAgents.results.find(
        (a) => (a.id as string).toLowerCase() === response.toLowerCase()
      );

      if (matchedAgent) {
        return { subAgentId: matchedAgent.id as string, confidence: 0.8 };
      }

      return { subAgentId: null, confidence: 0 };
    } catch (err) {
      log("error", "AI intent parsing failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      return { subAgentId: null, confidence: 0 };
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
  // Inline Response (simple queries not needing a sub-agent)
  // ---------------------------------------------------------------------------

  private async generateInlineResponse(
    message: InboundMessage,
    orchState: OrchestratorState,
  ): Promise<OutboundMessage> {
    try {
      const aiResult = (await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
        messages: [
          {
            role: "system",
            content: `You are a helpful business assistant for ${orchState.domainId} domain. 
Keep responses brief and actionable. If the user needs a specific service (payment, booking, etc.), say you're connecting them to the right department.
Subscriber: ${orchState.subscriberProfile?.name ?? "Customer"}`,
          },
          ...orchState.conversationHistory.slice(-10).map((t) => ({
            role: t.role as "user" | "assistant" | "system",
            content: t.content,
          })),
        ],
        max_tokens: 300,
      } as Record<string, unknown>)) as { response?: string };

      return {
        to: message.senderId,
        body: aiResult.response?.trim() ?? "I'm here to help. What can I do for you?",
      };
    } catch (err) {
      log("error", "AI inline response failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        to: message.senderId,
        body: "I'm here to help. Could you please rephrase your question?",
      };
    }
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
