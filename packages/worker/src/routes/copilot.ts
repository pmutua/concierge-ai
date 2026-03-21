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
          userText,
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
  subscriberId: string,
  userMessage: string,
  _conversationHistory: Array<{ role: string; content: string }>,
): Promise<string> {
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
      return "I ran into an issue while contacting the orchestrator. Please try again in a moment.";
    }

    const result = (await res.json()) as { ok?: boolean; reply?: string };
    if (result.ok && result.reply) {
      return result.reply;
    }

    return "I could not generate a response right now. Please try again.";
  } catch (err) {
    log("error", "Orchestrator admin-chat call failed", {
      error: err instanceof Error ? err.message : String(err),
      tenantId,
      domainId,
    });
    return "I am currently experiencing connectivity issues. Please try again shortly.";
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

export { copilot };
