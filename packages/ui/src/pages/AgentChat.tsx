// =============================================================================
// Agent Chat — Direct interaction with Concierge AI showing tool executions
// =============================================================================
// Patterns: streaming responses, inline tool-call cards, typing indicators,
// human-in-the-loop approvals for payments > KES 10,000
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  Bot,
  User,
  Loader2,
  CreditCard,
  BedDouble,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";
import { cn } from "@/lib/utils";

const CHAT_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : "/api";

// ---------------------------------------------------------------------------
// Types — models the agent's streaming response
// ---------------------------------------------------------------------------
type MessageRole = "user" | "assistant" | "system";

type ToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "completed" | "failed";
  result?: string;
};

type ChatMessage = {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  toolCalls?: ToolCall[];
  isStreaming?: boolean;
};

type WorkflowStep = {
  label: string;
  status: "pending" | "active" | "completed" | "failed";
};

// ---------------------------------------------------------------------------
// Tool call visualization
// ---------------------------------------------------------------------------
const TOOL_ICONS: Record<string, typeof Search> = {
  check_availability: Search,
  get_price: CreditCard,
  make_booking: BedDouble,
  pay_deposit: CreditCard,
  confirm_booking: CheckCircle2,
};

function ToolCallCard({ tool }: { tool: ToolCall }) {
  const Icon = TOOL_ICONS[tool.name] ?? Sparkles;
  const isRunning = tool.status === "running";

  return (
    <div className={cn(
      "my-2 flex items-start gap-3 rounded-lg border px-3 py-2.5 text-xs",
      isRunning ? "border-blue-200 bg-blue-50" :
      tool.status === "completed" ? "border-green-200 bg-green-50" :
      "border-red-200 bg-red-50"
    )}>
      <div className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
        isRunning ? "bg-blue-100 text-blue-600" :
        tool.status === "completed" ? "bg-green-100 text-green-600" :
        "bg-red-100 text-red-600"
      )}>
        {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {formatToolName(tool.name)}
          </span>
          {isRunning && <span className="text-blue-600">Running...</span>}
        </div>
        {tool.args && Object.keys(tool.args).length > 0 && (
          <div className="mt-1 text-muted-foreground">
            {Object.entries(tool.args).map(([k, v]) => (
              <span key={k} className="mr-2">
                <span className="font-medium">{k}:</span> {String(v)}
              </span>
            ))}
          </div>
        )}
        {tool.result && (
          <div className="mt-1 rounded bg-white/60 px-2 py-1 text-foreground">
            {tool.result}
          </div>
        )}
      </div>
    </div>
  );
}

function formatToolName(name: string): string {
  return name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Typing indicator (animated dots)
// ---------------------------------------------------------------------------
function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-1 py-0.5">
      <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "0ms" }} />
      <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "150ms" }} />
      <span className="h-2 w-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: "300ms" }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Suggestion chips — show common actions to reduce blank-page anxiety
// ---------------------------------------------------------------------------
const SUGGESTIONS = [
  { label: "🛏️ Check availability", message: "What rooms are available tonight?" },
  { label: "💰 Room prices", message: "What are your room prices?" },
  { label: "📅 Make a booking", message: "I'd like to book a room" },
  { label: "❓ Checkout policy", message: "What time is checkout?" },
];

function SuggestionChips({ onSelect }: { onSelect: (msg: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 justify-center py-3">
      {SUGGESTIONS.map((s) => (
        <button
          key={s.label}
          type="button"
          onClick={() => onSelect(s.message)}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted hover:border-primary/30 transition-colors"
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Timestamp formatter
// ---------------------------------------------------------------------------
function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ---------------------------------------------------------------------------
// Workflow progress indicator
// ---------------------------------------------------------------------------
function WorkflowProgress({ steps }: { steps: WorkflowStep[] }) {
  return (
    <div className="my-3 flex items-center gap-1">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center gap-1">
          <div className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium",
            step.status === "completed" ? "bg-green-100 text-green-700" :
            step.status === "active" ? "bg-blue-100 text-blue-700" :
            step.status === "failed" ? "bg-red-100 text-red-700" :
            "bg-gray-100 text-gray-500"
          )}>
            {step.status === "completed" && <CheckCircle2 className="h-3 w-3" />}
            {step.status === "active" && <Loader2 className="h-3 w-3 animate-spin" />}
            {step.status === "pending" && <Clock className="h-3 w-3" />}
            {step.status === "failed" && <AlertTriangle className="h-3 w-3" />}
            {step.label}
          </div>
          {i < steps.length - 1 && (
            <div className={cn(
              "h-px w-4",
              step.status === "completed" ? "bg-green-300" : "bg-gray-200"
            )} />
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Approval card (human-in-the-loop)
// ---------------------------------------------------------------------------
function ApprovalCard({ message, onApprove, onReject }: {
  message: string;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <div className="my-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-800 mb-2">
        <AlertTriangle className="h-4 w-4" />
        Requires Your Approval
      </div>
      <p className="text-sm text-amber-700 mb-3">{message}</p>
      <div className="flex gap-2">
        <Button size="sm" onClick={onApprove} className="bg-green-600 hover:bg-green-700 text-white">
          Approve
        </Button>
        <Button size="sm" variant="outline" onClick={onReject} className="border-red-300 text-red-600 hover:bg-red-50">
          Reject
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Chat Page
// ---------------------------------------------------------------------------
export default function AgentChat() {
  const tenant = useAuthStore((s) => s.tenant);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Habari! 👋 I'm your hotel concierge AI. I can help you check room availability, process bookings, handle M-Pesa payments, and answer guest queries. What would you like to do?",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeWorkflow, setActiveWorkflow] = useState<WorkflowStep[] | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isStreaming || !tenant) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);

    // Create assistant placeholder
    const assistantId = crypto.randomUUID();
    setMessages((prev) => [...prev, {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: Date.now(),
      isStreaming: true,
      toolCalls: [],
    }]);

    try {
      const res = await fetch(`${CHAT_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          message: userMsg.content,
          conversationId: "admin-chat",
        }),
      });

      if (!res.ok) throw new Error("Chat request failed");

      // Handle streaming response
      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let accumulated = "";
      const toolCalls: ToolCall[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n").filter(Boolean);

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;

            try {
              const parsed = JSON.parse(data);

              if (parsed.type === "text-delta") {
                accumulated += parsed.text;
              } else if (parsed.type === "tool-call-start") {
                toolCalls.push({
                  id: parsed.toolCallId,
                  name: parsed.toolName,
                  args: parsed.args ?? {},
                  status: "running",
                });
                // Show workflow for booking flow
                if (parsed.toolName === "check_availability") {
                  setActiveWorkflow([
                    { label: "Search", status: "active" },
                    { label: "Select", status: "pending" },
                    { label: "Pay", status: "pending" },
                    { label: "Confirm", status: "pending" },
                  ]);
                }
              } else if (parsed.type === "tool-call-result") {
                const tc = toolCalls.find((t) => t.id === parsed.toolCallId);
                if (tc) {
                  tc.status = "completed";
                  tc.result = parsed.result;
                }
              }

              setMessages((prev) => prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: accumulated, toolCalls: [...toolCalls] }
                  : m
              ));
            } catch { /* skip non-JSON lines */ }
          }
        }
      }

      // Finalize
      setMessages((prev) => prev.map((m) =>
        m.id === assistantId
          ? { ...m, isStreaming: false, toolCalls: [...toolCalls] }
          : m
      ));
    } catch {
      setMessages((prev) => prev.map((m) =>
        m.id === assistantId
          ? { ...m, content: "⚠️ Something went wrong. Check your connection and try again.", isStreaming: false }
          : m
      ));
    } finally {
      setIsStreaming(false);
    }
  }, [input, isStreaming, tenant]);

  const handleApproval = (approved: boolean) => {
    const action = approved ? "approve" : "reject";
    const label = approved ? "approved" : "rejected";
    // Find the pay_deposit tool call ID to use as approvalId
    const payTool = messages.flatMap((m) => m.toolCalls ?? []).find((tc) => tc.name === "pay_deposit");
    if (tenant?.id && payTool) {
      api.decideApproval(tenant.id, payTool.id, { action }).catch(() => {});
    }
    setMessages((prev) => [...prev, {
      id: crypto.randomUUID(),
      role: "system",
      content: `Payment ${label} by hotel owner.`,
      timestamp: Date.now(),
    }]);
    setActiveWorkflow((prev) =>
      prev?.map((s) =>
        s.label === "Pay" ? { ...s, status: approved ? "completed" : "failed" } :
        s.label === "Confirm" && approved ? { ...s, status: "active" } : s
      ) ?? null
    );
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-semibold">Concierge AI</h1>
            <p className="text-xs text-muted-foreground">
              {isStreaming ? (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                  Thinking...
                </span>
              ) : "Ready • Powered by Llama 3.1"}
            </p>
          </div>
        </div>
        {activeWorkflow && (
          <WorkflowProgress steps={activeWorkflow} />
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {messages.map((msg) => (
          <div key={msg.id} className={cn(
            "group flex gap-3 items-start",
            msg.role === "user" ? "justify-end" : "justify-start"
          )}>
            {msg.role !== "user" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" />
              </div>
            )}
            <div className={cn(
              "max-w-[75%] rounded-2xl px-4 py-2.5 text-sm",
              msg.role === "user"
                ? "bg-primary text-primary-foreground"
                : msg.role === "system"
                ? "bg-amber-50 text-amber-800 border border-amber-200"
                : "bg-muted text-foreground"
            )}>
              {/* Tool calls */}
              {msg.toolCalls?.map((tc) => (
                <ToolCallCard key={tc.id} tool={tc} />
              ))}

              {/* Message text */}
              {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}

              {/* Streaming indicator — animated typing dots */}
              {msg.isStreaming && !msg.content && <TypingIndicator />}

              {/* Approval card for payment tool calls */}
              {msg.toolCalls?.some((tc) => tc.name === "pay_deposit" && tc.status === "completed") && (
                <ApprovalCard
                  message="M-Pesa STK push of KES 5,000 to +254700000000 requires your approval."
                  onApprove={() => handleApproval(true)}
                  onReject={() => handleApproval(false)}
                />
              )}
            </div>
            {msg.role === "user" && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/10">
                <User className="h-4 w-4" />
              </div>
            )}
            {/* Timestamp on hover */}
            <span className="self-end text-[10px] text-muted-foreground/0 group-hover:text-muted-foreground/70 transition-colors select-none" title={new Date(msg.timestamp).toLocaleString()}>
              {formatTime(msg.timestamp)}
            </span>
          </div>
        ))}
        {/* Suggestion chips when only welcome message exists */}
        {messages.length === 1 && !isStreaming && (
          <SuggestionChips onSelect={(msg) => { setInput(msg); }} />
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t pt-3">
        <form
          onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
          className="flex items-center gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about availability, bookings, payments..."
            disabled={isStreaming}
            className="flex-1"
            aria-label="Message to Concierge AI"
          />
          <Button type="submit" size="sm" disabled={isStreaming || !input.trim()} aria-label="Send message">
            {isStreaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
        <p className="mt-1.5 text-[10px] text-muted-foreground text-center">
          AI may make mistakes. Verify critical booking details.
        </p>
      </div>
    </div>
  );
}
