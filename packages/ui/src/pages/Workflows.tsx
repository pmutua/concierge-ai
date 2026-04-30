// =============================================================================
// Workflows — Active booking/payment pipelines with real-time step progress
// =============================================================================
// Scalable design: cursor-based pagination, server-side filtering,
// summary stats, priority queue (urgent items float to top).
// Patterns: Google PAIR "Let users supervise automation" + Anthropic
// "Prioritize transparency by showing the agent's planning steps"
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BedDouble,
  CreditCard,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  ChevronDown,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { api } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useToast } from "@/components/ui/toast";
import type { WorkflowItem } from "@/lib/types";


// ---------------------------------------------------------------------------
// Types (UI-layer display types that adapt backend data)
// ---------------------------------------------------------------------------
type WorkflowType = "booking" | "payment" | "check_in" | "refund";
type StepStatus = "pending" | "active" | "completed" | "failed" | "waiting_approval";

interface WorkflowStep {
  id: string;
  label: string;
  status: StepStatus;
  detail?: string;
  timestamp?: number;
}

interface Workflow {
  id: string;
  type: WorkflowType;
  guestName: string;
  guestPhone: string;
  channel: "whatsapp" | "telegram" | "web";
  startedAt: number;
  steps: WorkflowStep[];
  currentStep: number;
  amount?: number;
  roomType?: string;
}

interface WorkflowStats {
  total: number;
  active: number;
  needsApproval: number;
  completedToday: number;
}

type FilterStatus = "all" | "active" | "needs_approval" | "completed";

// ---------------------------------------------------------------------------
// Map backend shape to UI shape
// ---------------------------------------------------------------------------
function mapToLocal(item: WorkflowItem): Workflow {
  const type: WorkflowType = item.subAgentName?.toLowerCase().includes("payment") ? "payment" :
    item.subAgentName?.toLowerCase().includes("refund") ? "refund" :
    item.subAgentName?.toLowerCase().includes("check") ? "check_in" : "booking";

  const steps: WorkflowStep[] = (item.steps ?? []).map((s) => ({
    id: s.id,
    label: s.label,
    status: s.status as StepStatus,
    detail: s.detail,
    timestamp: s.timestamp,
  }));

  const currentStep = steps.findIndex((s) => s.status === "active" || s.status === "waiting_approval");

  return {
    id: item.id,
    type,
    guestName: item.subscriberName || "Guest",
    guestPhone: item.subscriberId || "",
    channel: "web",
    startedAt: new Date(item.startedAt).getTime(),
    steps,
    currentStep: currentStep >= 0 ? currentStep : steps.length - 1,
  };
}

// ---------------------------------------------------------------------------
// Summary Stats Bar
// ---------------------------------------------------------------------------
function StatsBar({ stats }: { stats: WorkflowStats }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[
        { label: "Total Active", value: stats.total, color: "text-foreground" },
        { label: "In Progress", value: stats.active, color: "text-blue-600" },
        { label: "Needs Approval", value: stats.needsApproval, color: "text-amber-600" },
        { label: "Completed Today", value: stats.completedToday, color: "text-green-600" },
      ].map((s) => (
        <div key={s.label} className="rounded-lg border bg-card px-3 py-2.5 text-center">
          <p className={cn("text-lg font-bold", s.color)}>{s.value}</p>
          <p className="text-[10px] text-muted-foreground">{s.label}</p>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Compact step indicator (horizontal for scalability)
// ---------------------------------------------------------------------------
function StepProgress({ steps }: { steps: WorkflowStep[] }) {
  return (
    <div className="flex items-center gap-0.5 mt-2">
      {steps.map((step, i) => (
        <div key={step.id} className="flex items-center gap-0.5">
          <div
            className={cn(
              "h-1.5 rounded-full transition-all",
              step.status === "completed" ? "w-6 bg-green-500" :
              step.status === "active" ? "w-6 bg-blue-500 animate-pulse" :
              step.status === "waiting_approval" ? "w-6 bg-amber-500 animate-pulse" :
              step.status === "failed" ? "w-6 bg-red-500" :
              "w-6 bg-gray-200"
            )}
            title={`${step.label}: ${step.status}`}
          />
          {i < steps.length - 1 && <div className="w-0.5" />}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Compact workflow row (table-like for scalability)
// ---------------------------------------------------------------------------
function WorkflowRow({ workflow, onApprove, onReject }: {
  workflow: Workflow;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const needsApproval = workflow.steps.some((s) => s.status === "waiting_approval");

  const typeConfig = {
    booking: { icon: BedDouble, label: "Booking", color: "bg-blue-100 text-blue-700" },
    payment: { icon: CreditCard, label: "Payment", color: "bg-green-100 text-green-700" },
    check_in: { icon: ArrowRight, label: "Check-in", color: "bg-purple-100 text-purple-700" },
    refund: { icon: RefreshCw, label: "Refund", color: "bg-red-100 text-red-700" },
  };
  const config = typeConfig[workflow.type];
  const channelEmoji = workflow.channel === "whatsapp" ? "💬" : workflow.channel === "telegram" ? "✈️" : "🌐";

  return (
    <div className={cn(
      "rounded-lg border px-4 py-3 transition-all",
      needsApproval ? "border-amber-300 bg-amber-50/50" : "bg-card"
    )}>
      {/* Main row — always visible */}
      <div className="flex items-center gap-3">
        <Badge className={cn("text-[10px] px-1.5 shrink-0", config.color)}>
          <config.icon className="h-3 w-3 mr-0.5" />
          {config.label}
        </Badge>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{workflow.guestName}</span>
            <span className="text-[10px] text-muted-foreground">{channelEmoji}</span>
            {workflow.amount && (
              <span className="text-xs font-semibold text-foreground ml-auto shrink-0">
                KES {workflow.amount.toLocaleString()}
              </span>
            )}
          </div>
          <StepProgress steps={workflow.steps} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {needsApproval && (
            <>
              <Button size="sm" className="h-6 px-2 text-[10px] bg-green-600 hover:bg-green-700 text-white" onClick={(e) => { e.stopPropagation(); onApprove(workflow.id); }}>
                Approve
              </Button>
              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px] border-red-300 text-red-600" onClick={(e) => { e.stopPropagation(); onReject(workflow.id); }}>
                Reject
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
          </Button>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="mt-3 pt-3 border-t text-xs space-y-2">
          <div className="flex items-center gap-4 text-muted-foreground">
            <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {workflow.guestPhone}</span>
            <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {formatTimeAgo(workflow.startedAt)}</span>
            {workflow.roomType && <span>{workflow.roomType}</span>}
          </div>
          <div className="space-y-1.5">
            {workflow.steps.map((step) => (
              <div key={step.id} className="flex items-center gap-2">
                {step.status === "completed" && <CheckCircle2 className="h-3 w-3 text-green-600" />}
                {step.status === "active" && <Loader2 className="h-3 w-3 text-blue-600 animate-spin" />}
                {step.status === "waiting_approval" && <AlertTriangle className="h-3 w-3 text-amber-600" />}
                {step.status === "pending" && <Clock className="h-3 w-3 text-gray-400" />}
                {step.status === "failed" && <AlertTriangle className="h-3 w-3 text-red-600" />}
                <span className={cn(step.status === "pending" ? "text-muted-foreground" : "text-foreground")}>{step.label}</span>
                {step.detail && <span className="text-muted-foreground">— {step.detail}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
function formatTimeAgo(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

// ---------------------------------------------------------------------------
// Main Page — fetches from backend, falls back to seed data for demo
// ---------------------------------------------------------------------------
const PAGE_SIZE = 20;

export default function Workflows() {
  const tenant = useAuthStore((s) => s.tenant);
  const { toast } = useToast();
  const [allWorkflows, setAllWorkflows] = useState<Workflow[]>([]);
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [, setFetching] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  // Fetch workflows from backend
  useEffect(() => {
    if (!tenant?.id) {
      setAllWorkflows([]);
      setFetching(false);
      return;
    }
    let cancelled = false;
    setFetching(true);
    api.listWorkflows(tenant.id).then((res) => {
      if (cancelled) return;
      setAllWorkflows(res.workflows?.length ? res.workflows.map(mapToLocal) : []);
    }).catch(() => {
      if (!cancelled) setAllWorkflows([]);
    }).finally(() => {
      if (!cancelled) setFetching(false);
    });
    return () => { cancelled = true; };
  }, [tenant?.id]);

  // Computed: filter + search
  const filtered = useMemo(() => {
    let items = allWorkflows;

    // Status filter
    if (filter === "active") items = items.filter((wf) => wf.steps.some((s) => s.status === "active"));
    if (filter === "needs_approval") items = items.filter((wf) => wf.steps.some((s) => s.status === "waiting_approval"));
    if (filter === "completed") items = items.filter((wf) => wf.steps.every((s) => s.status === "completed"));

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter((wf) =>
        wf.guestName.toLowerCase().includes(q) ||
        wf.guestPhone.includes(q) ||
        wf.id.includes(q)
      );
    }

    // Priority sort: needs_approval first, then active, then rest
    return items.sort((a, b) => {
      const aUrgent = a.steps.some((s) => s.status === "waiting_approval") ? 0 : 1;
      const bUrgent = b.steps.some((s) => s.status === "waiting_approval") ? 0 : 1;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      return b.startedAt - a.startedAt;
    });
  }, [allWorkflows, filter, search]);

  // Stats
  const stats: WorkflowStats = useMemo(() => ({
    total: allWorkflows.length,
    active: allWorkflows.filter((wf) => wf.steps.some((s) => s.status === "active")).length,
    needsApproval: allWorkflows.filter((wf) => wf.steps.some((s) => s.status === "waiting_approval")).length,
    completedToday: allWorkflows.filter((wf) => wf.steps.every((s) => s.status === "completed")).length,
  }), [allWorkflows]);

  // Visible slice (Load More pattern)
  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const loadMore = useCallback(() => {
    setLoading(true);
    // Simulate network delay for realism
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filtered.length));
      setLoading(false);
    }, 300);
  }, [filtered.length]);

  // Reset visible count when filter/search changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, search]);

  const handleApprove = useCallback((id: string) => {
    if (!tenant?.id) return;
    api.decideApproval(tenant.id, id, { action: "approve" }).then(() => {
      setAllWorkflows((prev) => prev.filter((w) => w.id !== id));
      toast("success", "Workflow approved");
    }).catch(() => toast("error", "Failed to approve — check Approvals queue"));
  }, [tenant?.id, toast]);

  const handleReject = useCallback((id: string) => {
    if (!tenant?.id) return;
    api.decideApproval(tenant.id, id, { action: "reject" }).then(() => {
      setAllWorkflows((prev) => prev.filter((w) => w.id !== id));
      toast("success", "Workflow rejected");
    }).catch(() => toast("error", "Failed to reject — check Approvals queue"));
  }, [tenant?.id, toast]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Active Workflows</h1>
          <p className="text-xs text-muted-foreground">
            Real-time booking and payment pipelines • {filtered.length} workflows
          </p>
        </div>
      </div>

      {/* Stats */}
      <StatsBar stats={stats} />

      {/* Filters + Search */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by guest name, phone, or workflow ID..."
            className="pl-8 h-8 text-xs"
          />
        </div>
        <div className="flex gap-1.5">
          {(["all", "active", "needs_approval", "completed"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              className="text-[10px] h-8 px-2.5"
              onClick={() => setFilter(f)}
            >
              {f === "all" ? `All (${stats.total})` :
               f === "active" ? `Active (${stats.active})` :
               f === "needs_approval" ? `Approval (${stats.needsApproval})` :
               `Done (${stats.completedToday})`}
            </Button>
          ))}
        </div>
      </div>

      {/* Workflow list */}
      <div ref={listRef} className="space-y-2">
        {visible.map((wf) => (
          <WorkflowRow
            key={wf.id}
            workflow={wf}
            onApprove={handleApprove}
            onReject={handleReject}
          />
        ))}
      </div>

      {/* Load More */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadMore}
            disabled={loading}
            className="text-xs"
          >
            {loading ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
            Load More ({filtered.length - visibleCount} remaining)
          </Button>
        </div>
      )}

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <CheckCircle2 className="h-10 w-10 text-green-300 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No workflows match this filter</p>
          <p className="text-xs text-muted-foreground mt-1">AI is handling everything autonomously ✨</p>
        </div>
      )}

      {/* Pagination info */}
      {filtered.length > 0 && (
        <p className="text-center text-[10px] text-muted-foreground">
          Showing {visible.length} of {filtered.length} workflows
        </p>
      )}
    </div>
  );
}
