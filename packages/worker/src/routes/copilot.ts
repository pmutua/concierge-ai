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
  const domainId = state.tenant?.domain ?? "real-estate";
  const subscriberId = "admin"; // Admin portal user

  // Create an SSE stream
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (eventType: string, data: Record<string, unknown>) => {
    const event = { type: eventType, ...data };
    await writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
  };

  // Process in the background
  c.executionCtx.waitUntil(
    (async () => {
      try {
        // 1. Run started
        await sendEvent("RUN_STARTED", { runId });

        // 2. Step started
        const stepId = crypto.randomUUID();
        await sendEvent("STEP_STARTED", { stepId });

        // 3. Call the Orchestrator DO via Workers AI for the response
        const response = await generateAgentResponse(
          c.env,
          tenantId,
          domainId,
          subscriberId,
          lastUserMessage.content,
          messages,
        );

        // 4. Stream the text response
        await sendEvent("TEXT_MESSAGE_START", { messageId: crypto.randomUUID() });

        // Stream in chunks for a natural typing feel
        const chunks = chunkText(response, 20);
        for (const chunk of chunks) {
          await sendEvent("TEXT_MESSAGE_CONTENT", { content: chunk });
        }

        await sendEvent("TEXT_MESSAGE_END", {});

        // 5. Send state snapshot with current agent context
        await sendEvent("STATE_SNAPSHOT", {
          snapshot: {
            agentId,
            status: "healthy",
            lastActivity: Date.now(),
            tenantId,
            domainId,
          },
        });

        // 6. Step + run finished
        await sendEvent("STEP_FINISHED", { stepId });
        await sendEvent("RUN_FINISHED", { runId, threadId });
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

async function generateAgentResponse(
  env: Env,
  tenantId: string,
  domainId: string,
  _subscriberId: string,
  userMessage: string,
  conversationHistory: Array<{ role: string; content: string }>,
): Promise<string> {
  // Build system prompt with tenant context
  const systemPrompt = `You are Kynes AI, the intelligent assistant for the Kynes MAP (Multi-Agent Platform) admin dashboard.
You help East African SME business owners manage their operations through an AI-powered platform.

Current context:
- Tenant ID: ${tenantId}
- Domain: ${domainId}
- Platform: Kynes MAP Admin Portal

Your capabilities:
- Answer questions about subscribers, payments, and agent performance
- Provide business insights and recommendations
- Help configure agent workflows and channel settings
- Explain platform features and billing
- Summarize daily/weekly business metrics

Be concise, professional, and action-oriented. Use KES (Kenyan Shillings) for currency.
When discussing payments, always mention M-Pesa as the primary payment rail.`;

  // Use the last few turns for context
  const recentHistory = conversationHistory.slice(-6).map((m) => ({
    role: m.role as "user" | "assistant" | "system",
    content: m.content,
  }));

  const messages = [
    { role: "system" as const, content: systemPrompt },
    ...recentHistory,
    { role: "user" as const, content: userMessage },
  ];

  try {
    const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fp8", {
      messages,
      max_tokens: 1024,
      temperature: 0.7,
    });

    // Workers AI returns { response: string } for text generation
    if (typeof result === "object" && result !== null && "response" in result) {
      return (result as { response: string }).response;
    }

    return "I apologize, but I'm having trouble processing your request right now. Please try again.";
  } catch (err) {
    log("error", "Workers AI call failed", { error: String(err) });
    return "I'm currently experiencing connectivity issues with the AI service. Please try again in a moment.";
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

function streamError(c: { json: (data: unknown, status: number) => Response }, message: string) {
  return c.json({ error: message }, 400);
}

export { copilot };
