// =============================================================================
// Kynes MAP — CopilotKit AG-UI SSE Endpoint
// =============================================================================
// Receives requests from the CopilotKit frontend and streams AG-UI events
// back via Server-Sent Events. Bridges the React admin portal to the
// Orchestrator Durable Object.
//
// Endpoint: POST /api/copilotkit
//
// This is a lightweight AG-UI adapter — it translates between the CopilotKit
// runtime protocol and our internal DO-based agent system.
// =============================================================================

import { Hono, type Context } from "hono";
import type { Env } from "../shared/types/index";
import { cfAccessAuth } from "../ingress/middleware/auth";
import { log } from "../shared/utils/index";
import { PaymentOrchestrator } from "../langopay/payment-orchestrator";

const copilot = new Hono<{ Bindings: Env }>();

copilot.use("*", cfAccessAuth);

// ---------------------------------------------------------------------------
// AG-UI /info endpoint — agent discovery
// ---------------------------------------------------------------------------

const agentInfoResponse = {
  agents: [
    {
      id: "orchestrator",
      name: "Kynes AI Orchestrator",
      description:
        "Primary AI agent for the Kynes MAP platform. Manages subscribers, payments, and domain-specific workflows.",
    },
  ],
};

copilot.get("/", (c) => c.json(agentInfoResponse));
copilot.get("/info", (c) => c.json(agentInfoResponse));

// ---------------------------------------------------------------------------
// AG-UI /run endpoint — main SSE stream
// ---------------------------------------------------------------------------

copilot.post("/", handleRun);
copilot.post("/run", handleRun);

interface CopilotToolEvent {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result: unknown;
}

interface CopilotInterrupt {
  type: "payment_approval" | "bulk_operation";
  title: string;
  description: string;
  amount?: number;
  subscriberCount?: number;
  risk: "low" | "medium" | "high";
}

interface CopilotExecutionResult {
  reply: string;
  toolEvents: CopilotToolEvent[];
  interrupt?: CopilotInterrupt;
}

interface PendingApproval {
  mode?: "single" | "bulk";
  tenantId: string;
  domainId: string;
  subscriberId: string;
  phone: string;
  amount: number;
  currency: string;
  description: string;
  createdAt: number;
  recipients?: Array<{ subscriberId: string; phone: string }>;
}

interface PaymentExecutionResult {
  ok: boolean;
  status: string;
  intentId?: string;
  transactionId?: string;
  error?: string;
}

interface PaymentExecutionRequest {
  tenantId: string;
  subscriberId: string;
  domainId: string;
  amount: number;
  currency: string;
  description: string;
  phone: string;
  workflowId: string;
}

type PaymentExecutor = (request: PaymentExecutionRequest) => Promise<PaymentExecutionResult>;
type CopilotEventEmitter = (eventType: string, payload: Record<string, unknown>) => Promise<void>;

interface ExecuteCopilotDeps {
  initiatePayment?: PaymentExecutor;
  emitEvent?: CopilotEventEmitter;
}

interface AgUiEvent {
  type: string;
  [key: string]: unknown;
}

interface SseEventPlanInput {
  runId: string;
  threadId: string;
  stepId: string;
  messageId: string;
  execution: CopilotExecutionResult;
  snapshot: Record<string, unknown>;
}

async function handleRun(c: Context<{ Bindings: Env }>) {
  const body = await c.req.json();
  const {
    agentId = "orchestrator",
    messages = [],
    state = {},
    threadId = crypto.randomUUID(),
    runId = crypto.randomUUID(),
  } = body;

  log("info", "CopilotKit run request", {
    agentId,
    messageCount: messages.length,
    threadId,
    runId,
  });

  // Extract the latest user message
  const lastUserMessage = [...messages]
    .reverse()
    .find((m: { role: string }) => m.role === "user");

  if (!lastUserMessage) {
    return streamError(c, "No user message found in request");
  }

  // Extract tenant context from the request state or properties
  const tenantId = state.tenant?.id ?? body.properties?.tenantId ?? "default";
  const domainId = state.tenant?.domainId ?? state.tenant?.domain ?? body.properties?.domainId ?? "real-estate";
  const subscriberId = "admin"; // Admin portal user
  const userText = extractMessageContent(lastUserMessage.content);

  if (!userText) {
    return streamError(c, "Latest user message has no text content");
  }

  // Create an SSE stream
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (eventType: string, data: Record<string, unknown>) => {
    await writer.write(encoder.encode(formatSseEventPayload(eventType, data)));
  };

  // Process in the background
  c.executionCtx.waitUntil(
    (async () => {
      try {
        const stepId = crypto.randomUUID();

        // 3. Execute tools + orchestrator response path
        const execution = await executeCopilotRun(
          c.env,
          tenantId,
          domainId,
          subscriberId,
          threadId,
          userText,
          messages,
        );

        const eventPlan = buildSseEventSequence({
          runId,
          threadId,
          stepId,
          messageId: crypto.randomUUID(),
          execution,
          snapshot: {
            agentId,
            status: "healthy",
            lastActivity: Date.now(),
            tenantId,
            domainId,
            toolsInvoked: execution.toolEvents.map((tool) => tool.name),
            pendingInterrupt: Boolean(execution.interrupt),
          },
        });

        for (const event of eventPlan) {
          const { type, ...payload } = event;
          await sendEvent(type, payload);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log("error", "CopilotKit agent run error", { error: message });
        await sendEvent("RUN_ERROR", { error: message, runId, threadId });
      } finally {
        await writer.close();
      }
    })(),
  );

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// ---------------------------------------------------------------------------
// AI Response Generation (via Workers AI)
// ---------------------------------------------------------------------------

export async function executeCopilotRun(
  env: Env,
  tenantId: string,
  domainId: string,
  subscriberId: string,
  threadId: string,
  userMessage: string,
  _conversationHistory: Array<{ role: string; content: string }>,
  deps: ExecuteCopilotDeps = {},
): Promise<CopilotExecutionResult> {
  const lower = userMessage.toLowerCase();
  const toolEvents: CopilotToolEvent[] = [];
  const tenantCooldownSeconds = await loadTenantApprovalCooldownSeconds(env, tenantId);
  const cooldownSeconds = tenantCooldownSeconds ?? parsePositiveInt(env.COPILOT_APPROVAL_COOLDOWN_SECONDS, 5);
  const pendingApprovalKey = `copilot:approval:${tenantId}:${threadId}`;
  const initiatePayment = deps.initiatePayment ?? buildPaymentExecutor(env);
  const emitEvent = deps.emitEvent ?? ((eventType, payload) => emitCopilotEvent(env, eventType, payload));

  const addToolEvent = (
    name: string,
    args: Record<string, unknown>,
    result: unknown,
  ): void => {
    toolEvents.push({
      id: crypto.randomUUID(),
      name,
      args,
      result,
    });
  };

  // High-risk payment intent -> interrupt flow first.
  const amountMatch = lower.match(/(?:kes|ksh|sh)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)/);
  const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, "")) : null;
  const asksToSendMoney = /send|pay|bulk payroll|payout/.test(lower);
  const isBulkPayroll = /bulk payroll|bulk pay|payroll/.test(lower);
  const approvalReply = parseApprovalReply(lower);
  const pendingRaw = await env.SESSION_KV.get(pendingApprovalKey);
  const pending = pendingRaw ? (JSON.parse(pendingRaw) as PendingApproval) : null;
  const processedApprovalKey = `copilot:approval:processed:${tenantId}:${threadId}`;
  const approvalCooldownKey = `copilot:approval:cooldown:${tenantId}:${threadId}`;

  if (approvalReply) {
    const cooldown = await env.SESSION_KV.get(approvalCooldownKey);
    if (cooldown) {
      return {
        reply: "An approval command is already being processed for this thread. Please wait a few seconds.",
        toolEvents,
      };
    }

    await env.SESSION_KV.put(approvalCooldownKey, "1", { expirationTtl: cooldownSeconds });
  }

  if (approvalReply && !pending) {
    const processed = await env.SESSION_KV.get(processedApprovalKey);
    if (processed) {
      return {
        reply: "This approval was already processed. No duplicate action was executed.",
        toolEvents,
      };
    }

    return {
      reply: "There is no pending approval for this thread right now.",
      toolEvents,
    };
  }

  if (approvalReply && pending) {
    await env.SESSION_KV.put(processedApprovalKey, JSON.stringify({
      processedAt: Date.now(),
      decision: approvalReply,
    }), { expirationTtl: 15 * 60 });

    await env.SESSION_KV.delete(pendingApprovalKey);

    if (approvalReply === "reject") {
      await emitEvent("copilot:payment_rejected", {
        tenantId,
        domainId,
        subscriberId: pending.subscriberId,
        amount: pending.amount,
      });

      addToolEvent("initiate_payment", {
        subscriberId: pending.subscriberId,
        phone: pending.phone,
        amount: pending.amount,
        currency: pending.currency,
      }, {
        ok: false,
        status: "rejected",
      });

      return {
        reply: "Payment request rejected. I have not initiated any charge.",
        toolEvents,
      };
    }

    await emitEvent("copilot:payment_approved", {
      tenantId,
      domainId,
      subscriberId: pending.subscriberId,
      amount: pending.amount,
    });

    if (pending.mode === "bulk" && pending.recipients && pending.recipients.length > 0) {
      const results: Array<PaymentExecutionResult & { subscriberId: string; phone: string }> = [];
      for (const [index, recipient] of pending.recipients.entries()) {
        const result = await initiatePayment({
          tenantId: pending.tenantId,
          subscriberId: recipient.subscriberId,
          domainId: pending.domainId,
          amount: pending.amount,
          currency: pending.currency,
          description: `${pending.description} #${index + 1}`,
          phone: recipient.phone,
          workflowId: `copilot_bulk_${threadId}_${index + 1}`,
        });
        results.push({
          ...result,
          subscriberId: recipient.subscriberId,
          phone: recipient.phone,
        });
      }

      const successCount = results.filter((r) => r.ok).length;
      await emitEvent(successCount === results.length ? "copilot:bulk_payroll_initiated" : "copilot:bulk_payroll_partial", {
        tenantId,
        domainId,
        amountPerRecipient: pending.amount,
        recipients: pending.recipients.length,
        successful: successCount,
      });

      addToolEvent("bulk_payroll", {
        recipients: pending.recipients.length,
        amount: pending.amount,
        currency: pending.currency,
      }, {
        ok: successCount === results.length,
        status: successCount === results.length ? "completed" : "partial",
        successful: successCount,
        failed: results.length - successCount,
      });

      return {
        reply: `Bulk payroll processed for ${pending.recipients.length} recipients: ${successCount} succeeded, ${results.length - successCount} failed.`,
        toolEvents,
      };
    }

    const result = await initiatePayment({
      tenantId: pending.tenantId,
      subscriberId: pending.subscriberId,
      domainId: pending.domainId,
      amount: pending.amount,
      currency: pending.currency,
      description: pending.description,
      phone: pending.phone,
      workflowId: `copilot_approval_${threadId}`,
    });

    await emitEvent(result.ok ? "copilot:payment_initiated" : "copilot:payment_failed", {
      tenantId,
      domainId,
      subscriberId: pending.subscriberId,
      amount: pending.amount,
      status: result.status,
      intentId: result.intentId,
      transactionId: result.transactionId,
      error: result.error,
    });

    addToolEvent("initiate_payment", {
      subscriberId: pending.subscriberId,
      phone: pending.phone,
      amount: pending.amount,
      currency: pending.currency,
    }, {
      ok: result.ok,
      status: result.status,
      intentId: result.intentId,
      transactionId: result.transactionId,
      error: result.error,
    });

    return {
      reply: result.ok
        ? `Payment initiated successfully. Intent ${result.intentId ?? "created"}, status ${result.status}.`
        : `Payment could not be initiated: ${result.error ?? "unknown error"}.`,
      toolEvents,
    };
  }

  const phoneMatches = userMessage.match(/\+?[0-9]{9,15}/g) ?? [];
  const phoneMatch = phoneMatches[0] ?? null;

  if (isBulkPayroll && amount && phoneMatches.length >= 2) {
    const lookup = await env.PLATFORM_DB.prepare(
      `SELECT id, phone
       FROM subscribers
       WHERE tenant_id = ? AND domain_id = ? AND phone IN (${phoneMatches.map(() => "?").join(",")})`,
    )
      .bind(tenantId, domainId, ...phoneMatches)
      .all();

    const recipients = lookup.results.map((row) => ({
      subscriberId: String(row.id),
      phone: String(row.phone),
    }));

    if (recipients.length < 2) {
      return {
        reply: "I need at least two known subscriber phone numbers in this tenant for bulk payroll.",
        toolEvents,
      };
    }

    const pendingApproval: PendingApproval = {
      mode: "bulk",
      tenantId,
      domainId,
      subscriberId: "bulk",
      phone: "bulk",
      amount,
      currency: "KES",
      description: "Copilot bulk payroll",
      createdAt: Date.now(),
      recipients,
    };

    await env.SESSION_KV.put(pendingApprovalKey, JSON.stringify(pendingApproval), {
      expirationTtl: 15 * 60,
    });

    await emitEvent("copilot:approval_requested", {
      tenantId,
      domainId,
      amount,
      threadId,
      recipients: recipients.length,
      mode: "bulk",
    });

    return {
      reply: `I prepared bulk payroll for ${recipients.length} recipients at KES ${amount.toLocaleString()} each. Please approve or reject in the interrupt card.`,
      toolEvents,
      interrupt: {
        type: "bulk_operation",
        title: "Bulk Payroll Approval Required",
        description: "Approve to initiate payroll payouts for all listed recipients.",
        amount,
        subscriberCount: recipients.length,
        risk: amount >= 50000 ? "high" : "medium",
      },
    };
  }

  if (asksToSendMoney && amount && amount >= 10000 && phoneMatch) {
    const phone = phoneMatch;
    const row = await env.PLATFORM_DB.prepare(
      `SELECT id, phone
       FROM subscribers
       WHERE tenant_id = ? AND domain_id = ? AND phone = ?
       LIMIT 1`,
    )
      .bind(tenantId, domainId, phone)
      .first<{ id: string; phone: string }>();

    if (!row) {
      return {
        reply: "I need a known subscriber phone in this tenant before I can request payment approval.",
        toolEvents,
      };
    }

    const pendingApproval: PendingApproval = {
      tenantId,
      domainId,
      subscriberId: row.id,
      phone: row.phone,
      amount,
      currency: "KES",
      description: "Copilot-initiated payment",
      createdAt: Date.now(),
    };
    await env.SESSION_KV.put(pendingApprovalKey, JSON.stringify(pendingApproval), {
      expirationTtl: 15 * 60,
    });

    await emitEvent("copilot:approval_requested", {
      tenantId,
      domainId,
      subscriberId: row.id,
      amount,
      threadId,
    });

    const interrupt: CopilotInterrupt = {
      type: "payment_approval",
      title: "Payment Approval Required",
      description:
        "This payment appears high value. Approve in chat to continue with execution.",
      amount,
      subscriberCount: /bulk|payroll/.test(lower) ? 10 : 1,
      risk: amount >= 50000 ? "high" : "medium",
    };

    return {
      reply:
        "I prepared the payment request but paused execution for approval because it is high value. Please approve or reject in the interrupt card.",
      toolEvents,
      interrupt,
    };
  }

  if (asksToSendMoney && amount && amount > 0 && phoneMatch) {
    const phone = phoneMatch;
    const subscriber = await env.PLATFORM_DB.prepare(
      `SELECT id, phone
       FROM subscribers
       WHERE tenant_id = ? AND domain_id = ? AND phone = ?
       LIMIT 1`,
    )
      .bind(tenantId, domainId, phone)
      .first<{ id: string; phone: string }>();

    if (subscriber) {
      const result = await initiatePayment({
        tenantId,
        subscriberId: subscriber.id,
        domainId,
        amount,
        currency: "KES",
        description: "Copilot-initiated payment",
        phone: subscriber.phone,
        workflowId: `copilot_${crypto.randomUUID().slice(0, 8)}`,
      });

      await emitEvent(result.ok ? "copilot:payment_initiated" : "copilot:payment_failed", {
        tenantId,
        domainId,
        subscriberId: subscriber.id,
        amount,
        status: result.status,
        intentId: result.intentId,
        transactionId: result.transactionId,
        error: result.error,
      });

      addToolEvent("initiate_payment", {
        subscriberId: subscriber.id,
        phone: subscriber.phone,
        amount,
        currency: "KES",
      }, {
        ok: result.ok,
        status: result.status,
        intentId: result.intentId,
        transactionId: result.transactionId,
        error: result.error,
      });

      return {
        reply: result.ok
          ? `Done. I initiated an STK push for KES ${amount.toLocaleString()} to ${subscriber.phone}.`
          : `I could not initiate that payment: ${result.error ?? "unknown error"}.`,
        toolEvents,
      };
    }
  }

  if (lower.includes("failed payment") || lower.includes("failed transactions")) {
    const failedRows = await env.PLATFORM_DB.prepare(
      `SELECT id, amount, currency, mpesa_reference, created_at
       FROM payment_intents
       WHERE tenant_id = ? AND status IN ('failed', 'cancelled')
       ORDER BY created_at DESC
       LIMIT 10`,
    )
      .bind(tenantId)
      .all();

    const failedCount = failedRows.results.length;
    addToolEvent("filterTransactions", { status: "failed" }, { count: failedCount });

    const summary = failedRows.results
      .slice(0, 3)
      .map((row) => `${row.id} (${row.currency ?? "KES"} ${Number(row.amount ?? 0).toLocaleString()})`)
      .join(", ");

    return {
      reply:
        failedCount > 0
          ? `I found ${failedCount} recent failed payments. Top items: ${summary}. I can guide retry prioritization next.`
          : "I did not find recent failed payments for this tenant.",
      toolEvents,
    };
  }

  if (lower.includes("agent health") || lower.includes("agent status") || lower.includes("list agents")) {
    const agentRows = await env.PLATFORM_DB.prepare(
      `SELECT sar.id, sar.name,
        COUNT(aw.id) as active_workflows
       FROM sub_agent_registry sar
       JOIN tenant_sub_agents tsa ON tsa.sub_agent_id = sar.id
       LEFT JOIN active_workflows aw
        ON aw.sub_agent_id = sar.id
        AND aw.tenant_id = tsa.tenant_id
        AND aw.status IN ('running', 'awaiting_input')
       WHERE tsa.tenant_id = ? AND tsa.enabled = 1
       GROUP BY sar.id, sar.name
       ORDER BY sar.name ASC`,
    )
      .bind(tenantId)
      .all();

    const agents = agentRows.results.map((row) => ({
      name: String(row.name ?? row.id),
      activeWorkflows: Number(row.active_workflows ?? 0),
      status: Number(row.active_workflows ?? 0) > 20 ? "degraded" : "healthy",
    }));

    addToolEvent("getAgentHealth", {}, { agents });

    const preview = agents
      .slice(0, 4)
      .map((a) => `${a.name}: ${a.status}`)
      .join(", ");
    return {
      reply: agents.length
        ? `Current agent health looks stable overall. ${preview}.`
        : "I did not find enabled agents for this tenant.",
      toolEvents,
    };
  }

  const navMatch = lower.match(/(?:go to|open|navigate to)\s+(dashboard|agents|subscribers|payments|analytics|channels|team|billing|marketplace|settings)/);
  if (navMatch) {
    const page = navMatch[1];
    await emitEvent("copilot:navigate", {
      tenantId,
      domainId,
      page,
    });
    addToolEvent("navigateTo", { page }, { ok: true });
    return {
      reply: `Navigating context to ${page}. You can continue by asking for focused insights on that page.`,
      toolEvents,
    };
  }

  if (lower.includes("subscriber") && phoneMatch) {
    const phone = phoneMatch[0];
    const row = await env.PLATFORM_DB.prepare(
      `SELECT id, name, phone, status, plan_tier
       FROM subscribers
       WHERE tenant_id = ? AND domain_id = ? AND phone = ?
       LIMIT 1`,
    )
      .bind(tenantId, domainId, phone)
      .first<{ id: string; name: string | null; phone: string; status: string; plan_tier: string }>();

    addToolEvent("searchSubscribers", { query: phone }, {
      found: Boolean(row),
      subscriber: row ?? null,
    });

    return {
      reply: row
        ? `I found subscriber ${row.name ?? row.id} (${row.phone}), status ${row.status}, plan ${row.plan_tier}.`
        : "I could not find a subscriber with that phone number in this tenant/domain.",
      toolEvents,
    };
  }

  try {
    const doKey = `${tenantId}:${domainId}:${subscriberId}`;
    const doId = env.DOMAIN_ORCHESTRATOR.idFromName(doKey);
    const stub = env.DOMAIN_ORCHESTRATOR.get(doId);

    const res = await stub.fetch(
      new Request("https://do-orchestrator/admin-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          domainId,
          subscriberId,
          message: userMessage,
        }),
      }),
    );

    if (!res.ok) {
      const errorText = await res.text();
      log("warn", "Orchestrator admin-chat returned non-OK response", {
        status: res.status,
        tenantId,
        domainId,
        errorText,
      });
      return {
        reply: "I ran into an issue while contacting the orchestrator. Please try again in a moment.",
        toolEvents,
      };
    }

    const result = (await res.json()) as { ok?: boolean; reply?: string };
    if (result.ok && result.reply) {
      return {
        reply: result.reply,
        toolEvents,
      };
    }

    return {
      reply: "I could not generate a response right now. Please try again.",
      toolEvents,
    };
  } catch (err) {
    log("error", "Orchestrator admin-chat call failed", {
      error: err instanceof Error ? err.message : String(err),
      tenantId,
      domainId,
    });
    return {
      reply: "I am currently experiencing connectivity issues. Please try again shortly.",
      toolEvents,
    };
  }
}

export function buildAgUiExecutionEvents(execution: CopilotExecutionResult): AgUiEvent[] {
  const events: AgUiEvent[] = [];
  for (const tool of execution.toolEvents) {
    events.push({
      type: "TOOL_CALL_START",
      toolCallId: tool.id,
      toolCallName: tool.name,
      toolCallArgs: tool.args,
    });
    events.push({
      type: "TOOL_CALL_END",
      toolCallId: tool.id,
      toolCallName: tool.name,
      toolCallArgs: tool.args,
      toolCallResult: tool.result,
    });
  }

  if (execution.interrupt) {
    events.push({
      type: "INTERRUPT",
      value: execution.interrupt,
    });
  }

  return events;
}

export function buildSseEventSequence(input: SseEventPlanInput): AgUiEvent[] {
  const events: AgUiEvent[] = [
    { type: "RUN_STARTED", runId: input.runId },
    { type: "STEP_STARTED", stepId: input.stepId },
    ...buildAgUiExecutionEvents(input.execution),
    { type: "TEXT_MESSAGE_START", messageId: input.messageId },
  ];

  const chunks = chunkText(input.execution.reply, 20);
  for (const chunk of chunks) {
    events.push({ type: "TEXT_MESSAGE_CONTENT", content: chunk });
  }

  events.push({ type: "TEXT_MESSAGE_END" });
  events.push({ type: "STATE_SNAPSHOT", snapshot: input.snapshot });
  events.push({ type: "STEP_FINISHED", stepId: input.stepId });
  events.push({ type: "RUN_FINISHED", runId: input.runId, threadId: input.threadId });
  return events;
}

export function parseApprovalReply(text: string): "approve" | "reject" | null {
  if (/\b(approve|confirm|yes|proceed)\b/.test(text)) {
    return "approve";
  }
  if (/\b(reject|decline|cancel|no)\b/.test(text)) {
    return "reject";
  }
  return null;
}

function buildPaymentExecutor(env: Env): PaymentExecutor {
  const orchestrator = new PaymentOrchestrator(env);
  return (request) => orchestrator.initiateStkPush(request);
}

async function emitCopilotEvent(
  env: Env,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const queue = (env as unknown as { WEBHOOK_QUEUE?: { send: (value: unknown) => Promise<void> } }).WEBHOOK_QUEUE;
  if (!queue) {
    return;
  }

  try {
    await queue.send({
      type: eventType,
      timestamp: Date.now(),
      ...payload,
    });
  } catch (err) {
    log("warn", "Failed to emit copilot event", {
      eventType,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function chunkText(text: string, maxChunkSize: number): string[] {
  const chunks: string[] = [];
  const words = text.split(" ");
  let current = "";

  for (const word of words) {
    if (current.length + word.length + 1 > maxChunkSize && current.length > 0) {
      chunks.push(current + " ");
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function extractMessageContent(content: unknown): string {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join(" ")
      .trim();
  }

  if (content && typeof content === "object" && "text" in (content as Record<string, unknown>)) {
    const text = (content as { text?: unknown }).text;
    return typeof text === "string" ? text.trim() : "";
  }

  return "";
}

function streamError(c: { json: (data: unknown, status: number) => Response }, message: string) {
  return c.json({ error: message }, 400);
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

export function formatSseEventPayload(
  eventType: string,
  data: Record<string, unknown>,
): string {
  const event = { type: eventType, ...data };
  return `data: ${JSON.stringify(event)}\n\n`;
}

async function loadTenantApprovalCooldownSeconds(
  env: Env,
  tenantId: string,
): Promise<number | null> {
  const row = await env.PLATFORM_DB.prepare(
    "SELECT config FROM tenants WHERE id = ?",
  )
    .bind(tenantId)
    .first<{ config: string | null }>();

  if (!row?.config) return null;

  try {
    const config = JSON.parse(row.config) as Record<string, unknown>;
    const fromConfig = Number(config.copilotApprovalCooldownSeconds ?? NaN);
    if (Number.isFinite(fromConfig) && fromConfig > 0) {
      return Math.floor(fromConfig);
    }
  } catch {
    // ignore malformed config and fall back to env default
  }

  return null;
}

export { copilot };
