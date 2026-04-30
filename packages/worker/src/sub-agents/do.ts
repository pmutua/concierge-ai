// =============================================================================
// Concierge AI — WorkflowSubAgentDO
// =============================================================================
// Durable Object: one per active workflow instance.
// Executes workflow steps, calls tools (including LangoPay A2A), manages
// long-running state.
//
// Pattern from: OpenClaw agents/pi-embedded-runner + subagent-spawn.ts
// Design from: docs/03-worker-runtime-design.md §6.4
// =============================================================================

import type {
  Env,
  SubAgentRequest,
  SubAgentResponse,
  SubscriberProfile,
} from "../shared/types";
import { log, jsonResponse, errorResponse } from "../shared/utils";

// ---------------------------------------------------------------------------
// Workflow State
// ---------------------------------------------------------------------------

interface WorkflowState {
  workflowId: string;
  tenantId: string;
  domainId: string;
  subAgentId: string;
  subscriberProfile: SubscriberProfile;
  status: "running" | "awaiting_input" | "completed" | "error";
  steps: WorkflowStep[];
  context: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

interface WorkflowStep {
  id: string;
  instruction: string;
  result: string | null;
  status: "pending" | "running" | "completed" | "error";
  timestamp: number;
}

// =============================================================================
// WorkflowSubAgentDO Class
// =============================================================================

export class WorkflowSubAgentDO implements DurableObject {
  private state: DurableObjectState;
  private env: Env;
  private wfState: WorkflowState | null = null;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    switch (url.pathname) {
      case "/execute":
        return this.handleExecute(request);
      case "/status":
        return this.handleStatus();
      case "/cancel":
        return this.handleCancel();
      default:
        return errorResponse("Not found", 404);
    }
  }

  // ---------------------------------------------------------------------------
  // Execute / Resume Workflow
  // ---------------------------------------------------------------------------

  private async handleExecute(request: Request): Promise<Response> {
    const req = (await request.json()) as SubAgentRequest;

    // Load or initialize state
    await this.ensureState(req);

    const wf = this.wfState!;
    wf.updatedAt = Date.now();

    // Add new step
    const stepId = `step_${crypto.randomUUID().slice(0, 8)}`;
    const step: WorkflowStep = {
      id: stepId,
      instruction: req.instruction,
      result: null,
      status: "running",
      timestamp: Date.now(),
    };
    wf.steps.push(step);

    log("info", "Sub-agent executing step", {
      workflowId: wf.workflowId,
      stepId,
      subAgentId: wf.subAgentId,
    });

    try {
      // Execute the step using AI
      const result = await this.executeStep(step, wf);

      step.result = result.text;
      step.status = "completed";

      // Check if workflow needs payment
      if (result.needsPayment) {
        const paymentResult = await this.requestPayment(result.paymentDetails!, wf);
        step.result += `\n[Payment: ${paymentResult.status}]`;
      }

      // Determine workflow status
      if (result.awaitingInput) {
        wf.status = "awaiting_input";
      } else if (result.isComplete) {
        wf.status = "completed";
      }

      await this.persistState();

      const response: SubAgentResponse = {
        type: wf.status === "completed" ? "completed" : "awaiting_input",
        workflowId: wf.workflowId,
        result: step.result,
        reply: {
          to: wf.subscriberProfile.phone,
          body: result.userFacingText,
        },
      };

      return jsonResponse(response);
    } catch (err) {
      step.status = "error";
      step.result = err instanceof Error ? err.message : String(err);
      wf.status = "error";
      await this.persistState();

      log("error", "Sub-agent step failed", {
        workflowId: wf.workflowId,
        stepId,
        error: step.result,
      });

      const response: SubAgentResponse = {
        type: "error",
        workflowId: wf.workflowId,
        error: "Something went wrong. Please try again.",
        reply: {
          to: wf.subscriberProfile.phone,
          body: "I encountered an issue processing your request. Please try again or type 'help' for assistance.",
        },
      };

      return jsonResponse(response);
    }
  }

  // ---------------------------------------------------------------------------
  // Step Execution (AI-powered)
  // ---------------------------------------------------------------------------

  private async executeStep(
    step: WorkflowStep,
    wf: WorkflowState,
  ): Promise<StepResult> {
    // Build step history for context
    const stepHistory = wf.steps
      .filter((s) => s.status === "completed")
      .map((s) => `Step: ${s.instruction}\nResult: ${s.result}`)
      .join("\n\n");

    const aiResult = (await this.env.AI.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
      messages: [
        {
          role: "system",
          content: `You are a workflow sub-agent for the "${wf.domainId}" domain.
You are executing a specific task for subscriber: ${wf.subscriberProfile.name ?? wf.subscriberProfile.phone}.

Previous steps in this workflow:
${stepHistory || "(none)"}

Respond with a helpful, actionable message for the user. If you need more information from the user, end with a clear question.
If the task requires a payment, include [PAYMENT_NEEDED: amount_in_KES] in your response.
If the task is complete, include [WORKFLOW_COMPLETE] in your response.`,
        },
        { role: "user", content: step.instruction },
      ],
      max_tokens: 500,
    } as Record<string, unknown>)) as { response?: string };

    const responseText = aiResult.response?.trim() ?? "";

    // Parse directives from response
    const needsPayment = responseText.includes("[PAYMENT_NEEDED:");
    const isComplete = responseText.includes("[WORKFLOW_COMPLETE]");
    const awaitingInput = !isComplete && !needsPayment;

    // Extract payment amount if needed
    let paymentDetails: PaymentDetails | undefined;
    if (needsPayment) {
      const match = responseText.match(/\[PAYMENT_NEEDED:\s*(\d+)\]/);
      if (match) {
        paymentDetails = {
          amount: parseInt(match[1], 10),
          currency: "KES",
          description: `${wf.domainId} workflow: ${step.instruction}`,
          subscriberPhone: wf.subscriberProfile.phone,
        };
      }
    }

    // Clean directives from user-facing text
    const userFacingText = responseText
      .replace(/\[PAYMENT_NEEDED:\s*\d+\]/g, "")
      .replace(/\[WORKFLOW_COMPLETE\]/g, "")
      .trim();

    return {
      text: responseText,
      userFacingText: userFacingText || "Task processed.",
      needsPayment,
      paymentDetails,
      isComplete,
      awaitingInput,
    };
  }

  // ---------------------------------------------------------------------------
  // LangoPay A2A Payment Request
  // ---------------------------------------------------------------------------

  private async requestPayment(
    details: PaymentDetails,
    wf: WorkflowState,
  ): Promise<{ status: string; transactionId?: string }> {
    try {
      // Import LangoPay A2A client
      const { langoPayA2AClient } = await import("../langopay/a2a-client");

      const result = await langoPayA2AClient.requestPayment({
        tenantId: wf.tenantId,
        subscriberId: wf.subscriberProfile.subscriberId,
        domainId: wf.domainId,
        subscriberPhone: details.subscriberPhone,
        amount: details.amount,
        currency: details.currency,
        description: details.description,
        workflowId: wf.workflowId,
        env: this.env,
      });

      // Queue payment event
      void this.env.WEBHOOK_QUEUE.send({
        type: result.ok ? "payment:initiated" : "payment:failed",
        tenantId: wf.tenantId,
        workflowId: wf.workflowId,
        amount: details.amount,
        currency: details.currency,
        timestamp: Date.now(),
      }).catch(() => {});

      return {
        status: result.ok ? "initiated" : "failed",
        transactionId: result.transactionId,
      };
    } catch (err) {
      log("error", "LangoPay payment request failed", {
        error: err instanceof Error ? err.message : String(err),
        workflowId: wf.workflowId,
      });
      return { status: "error" };
    }
  }

  // ---------------------------------------------------------------------------
  // State Management
  // ---------------------------------------------------------------------------

  private async ensureState(req: SubAgentRequest): Promise<void> {
    if (this.wfState) return;

    const stored = await this.state.storage.get<WorkflowState>("wfState");
    if (stored) {
      this.wfState = stored;
      return;
    }

    // Parse subAgentId from DO name (tenantId:subAgentId:workflowId)
    const doName = this.state.id.toString();

    this.wfState = {
      workflowId: req.workflowId,
      tenantId: (req.context.tenantId as string) ?? "",
      domainId: (req.context.domainId as string) ?? "",
      subAgentId: doName.split(":")[1] ?? "unknown",
      subscriberProfile: req.subscriberProfile,
      status: "running",
      steps: [],
      context: req.context,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  private async persistState(): Promise<void> {
    if (!this.wfState) return;
    await this.state.storage.put("wfState", this.wfState);

    // Sync state to D1 so admin dashboard shows live progress
    await this.syncToD1();
  }

  /** Syncs workflow state to active_workflows D1 table for dashboard visibility */
  private async syncToD1(): Promise<void> {
    const wf = this.wfState;
    if (!wf) return;

    const currentStep = wf.steps.length > 0
      ? wf.steps[wf.steps.length - 1].instruction.slice(0, 100)
      : null;
    const stepsJson = JSON.stringify(
      wf.steps.map((s) => ({ id: s.id, status: s.status, ts: s.timestamp })),
    );

    try {
      await this.env.PLATFORM_DB.prepare(
        `UPDATE active_workflows
         SET status = ?, current_step = ?, steps_json = ?, updated_at = datetime('now')
         WHERE id = ? AND tenant_id = ?`,
      )
        .bind(wf.status, currentStep, stepsJson, wf.workflowId, wf.tenantId)
        .run();
    } catch {
      log("warn", "Failed to sync workflow to D1", { workflowId: wf.workflowId });
    }
  }

  // ---------------------------------------------------------------------------
  // Status & Cancel
  // ---------------------------------------------------------------------------

  private async handleStatus(): Promise<Response> {
    const stored = await this.state.storage.get<WorkflowState>("wfState");
    if (!stored) return jsonResponse({ initialized: false });

    return jsonResponse({
      workflowId: stored.workflowId,
      status: stored.status,
      steps: stored.steps.length,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
    });
  }

  private async handleCancel(): Promise<Response> {
    if (this.wfState) {
      this.wfState.status = "error";
      await this.persistState();
    }
    return jsonResponse({ ok: true, action: "cancelled" });
  }
}

// ---------------------------------------------------------------------------
// Supporting Types
// ---------------------------------------------------------------------------

interface StepResult {
  text: string;
  userFacingText: string;
  needsPayment: boolean;
  paymentDetails?: PaymentDetails;
  isComplete: boolean;
  awaitingInput: boolean;
}

interface PaymentDetails {
  amount: number;
  currency: string;
  description: string;
  subscriberPhone: string;
}
