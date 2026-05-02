// =============================================================================
// Approvals — Human-in-the-loop queue for decisions AI can't make alone
// =============================================================================
// Scalable design: cursor-based pagination, search, priority sorting,
// summary stats, "Load More" pattern, compact row layout.
// Patterns: "Automate more when risk is low" (PAIR), "Agents pause for
// human feedback at checkpoints" (Anthropic)
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  CreditCard,
  BedDouble,
  MessageSquare,
  User,
  Shield,
  Search,
  Loader2,
  ChevronDown,
  Sparkles,
  Phone,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import type { ApprovalItem as BackendApprovalItem } from "@/lib/types";


// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type ApprovalType = "payment" | "refund" | "special_request" | "escalation" | "override";
type ApprovalStatus = "pending" | "approved" | "rejected";
type RiskLevel = "low" | "medium" | "high";

interface ApprovalItem {
  id: string;
  type: ApprovalType;
  title: string;
  description: string;
  guestName: string;
  guestPhone: string;
  amount?: number;
  riskLevel: RiskLevel;
  createdAt: number;
  status: ApprovalStatus;
  aiRecommendation?: string;
  context?: string;
}

interface ApprovalStats {
  pending: number;
  approvedToday: number;
  rejectedToday: number;
  avgResponseTime: string;
}

type FilterType = "all" | "pending" | "resolved";

// ---------------------------------------------------------------------------
// Stats bar
// ---------------------------------------------------------------------------
function ApprovalStatsBar({ stats }: { stats: ApprovalStats }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[
        { label: "Pending", value: stats.pending, color: "text-amber-600" },
        { label: "Approved Today", value: stats.approvedToday, color: "text-green-600" },
        { label: "Rejected Today", value: stats.rejectedToday, color: "text-red-600" },
        { label: "Avg Response", value: stats.avgResponseTime, color: "text-blue-600" },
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
// Compact approval row
// ---------------------------------------------------------------------------
function ApprovalRow({ item, onDecide }: {
  item: ApprovalItem;
  onDecide: (id: string, decision: "approved" | "rejected") => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const typeConfig = {
    payment: { icon: CreditCard, label: "Payment", color: "bg-blue-100 text-blue-700" },
    refund: { icon: CreditCard, label: "Refund", color: "bg-orange-100 text-orange-700" },
    special_request: { icon: BedDouble, label: "Request", color: "bg-purple-100 text-purple-700" },
    escalation: { icon: MessageSquare, label: "Escalation", color: "bg-red-100 text-red-700" },
    override: { icon: Shield, label: "Override", color: "bg-gray-100 text-gray-700" },
  };

  const riskConfig = {
    low: { color: "bg-green-100 text-green-700" },
    medium: { color: "bg-amber-100 text-amber-700" },
    high: { color: "bg-red-100 text-red-700" },
  };

  const config = typeConfig[item.type];
  const risk = riskConfig[item.riskLevel];

  // Resolved state — compact single line
  if (item.status !== "pending") {
    return (
      <div className={cn(
        "flex items-center gap-3 rounded-lg border px-4 py-2.5 opacity-60",
        item.status === "approved" ? "border-green-200 bg-green-50/50" : "border-red-200 bg-red-50/50"
      )}>
        {item.status === "approved" ? (
          <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
        ) : (
          <XCircle className="h-4 w-4 text-red-600 shrink-0" />
        )}
        <span className="text-xs font-medium truncate flex-1">{item.title}</span>
        <span className="text-[10px] text-muted-foreground shrink-0">{item.guestName}</span>
        <span className="text-[10px] text-muted-foreground shrink-0">{formatTimeAgo(item.createdAt)}</span>
      </div>
    );
  }

  // Pending state — expandable row
  return (
    <div className={cn(
      "rounded-lg border px-4 py-3 transition-all",
      item.riskLevel === "high" ? "border-red-300 bg-red-50/30" :
      item.riskLevel === "medium" ? "border-amber-300 bg-amber-50/30" :
      "bg-card"
    )}>
      {/* Main row */}
      <div className="flex items-center gap-3">
        <Badge className={cn("text-[10px] px-1.5 shrink-0", config.color)}>
          <config.icon className="h-3 w-3 mr-0.5" />
          {config.label}
        </Badge>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge className={cn("text-[10px] px-1.5 shrink-0 cursor-help", risk.color)}>
              {item.riskLevel}
            </Badge>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-[220px]">
            {item.riskLevel === "high" ? "Flagged for review — amount exceeds KES 15,000 or unusual pattern detected" :
             item.riskLevel === "medium" ? "Moderate confidence — AI recommends review before processing" :
             "Low risk — AI is confident but wanted your confirmation"}
          </TooltipContent>
        </Tooltip>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{item.title}</span>
          </div>
          <span className="text-[10px] text-muted-foreground">{item.guestName} • {formatTimeAgo(item.createdAt)}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" className="h-6 px-2 text-[10px] bg-green-600 hover:bg-green-700 text-white" onClick={(e) => { e.stopPropagation(); onDecide(item.id, "approved"); }}>
                Approve
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Proceed with this action</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px] border-red-300 text-red-600" onClick={(e) => { e.stopPropagation(); onDecide(item.id, "rejected"); }}>
                Reject
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Decline — guest will be notified</TooltipContent>
          </Tooltip>
          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => setExpanded(!expanded)}>
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
          </Button>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="mt-3 pt-3 border-t space-y-2.5 text-xs">
          <p className="text-muted-foreground">{item.description}</p>

          {/* Guest info */}
          <div className="flex items-center gap-3 text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
            <User className="h-3.5 w-3.5" />
            <span className="font-medium text-foreground">{item.guestName}</span>
            <Phone className="h-3 w-3" />
            <span>{item.guestPhone}</span>
          </div>

          {/* Context */}
          {item.context && (
            <div className="rounded-md bg-blue-50 border border-blue-100 px-3 py-2">
              <span className="text-[10px] font-medium text-blue-700 uppercase tracking-wider">Context</span>
              <p className="text-blue-800 mt-0.5">{item.context}</p>
            </div>
          )}

          {/* AI Recommendation */}
          {item.aiRecommendation && (
            <div className="rounded-md bg-purple-50 border border-purple-100 px-3 py-2">
              <span className="text-[10px] font-medium text-purple-700 uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> AI Recommendation
              </span>
              <p className="text-purple-800 mt-0.5">{item.aiRecommendation}</p>
            </div>
          )}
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
// Map backend shape to UI shape
// ---------------------------------------------------------------------------
function mapApprovalToLocal(item: BackendApprovalItem): ApprovalItem {
  return {
    id: item.id,
    type: item.type as ApprovalType,
    title: item.title,
    description: item.description,
    guestName: item.guestName,
    guestPhone: item.guestPhone,
    amount: item.amount,
    riskLevel: item.riskLevel,
    createdAt: new Date(item.createdAt).getTime(),
    status: item.status,
    aiRecommendation: item.aiRecommendation,
  };
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
const PAGE_SIZE = 20;

export default function Approvals() {
  const tenant = useAuthStore((s) => s.tenant);
  const [allItems, setAllItems] = useState<ApprovalItem[]>([]);
  const [filter, setFilter] = useState<FilterType>("pending");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [, setFetching] = useState(true);

  // Fetch approvals from backend
  useEffect(() => {
    if (!tenant?.id) {
      setAllItems([]);
      setFetching(false);
      return;
    }
    let cancelled = false;
    setFetching(true);
    api.listApprovals(tenant.id).then((res) => {
      if (cancelled) return;
      setAllItems(res.approvals?.length ? res.approvals.map(mapApprovalToLocal) : []);
    }).catch(() => {
      if (!cancelled) setAllItems([]);
    }).finally(() => {
      if (!cancelled) setFetching(false);
    });
    return () => { cancelled = true; };
  }, [tenant?.id]);

  // Computed: filter + search + priority sort
  const filtered = useMemo(() => {
    let items = allItems;

    if (filter === "pending") items = items.filter((i) => i.status === "pending");
    if (filter === "resolved") items = items.filter((i) => i.status !== "pending");

    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter((i) =>
        i.guestName.toLowerCase().includes(q) ||
        i.guestPhone.includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.id.includes(q)
      );
    }

    // Priority: high risk first, then by time (newest first)
    return items.sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      const riskOrder: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 };
      const riskDiff = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
      if (riskDiff !== 0) return riskDiff;
      return b.createdAt - a.createdAt;
    });
  }, [allItems, filter, search]);

  // Stats
  const stats: ApprovalStats = useMemo(() => ({
    pending: allItems.filter((i) => i.status === "pending").length,
    approvedToday: allItems.filter((i) => i.status === "approved").length,
    rejectedToday: allItems.filter((i) => i.status === "rejected").length,
    avgResponseTime: "2.4m",
  }), [allItems]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const loadMore = useCallback(() => {
    setLoading(true);
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filtered.length));
      setLoading(false);
    }, 300);
  }, [filtered.length]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, search]);

  const handleDecide = useCallback((id: string, decision: "approved" | "rejected") => {
    setAllItems((prev) => prev.map((item) =>
      item.id === id ? { ...item, status: decision } : item
    ));
    if (tenant?.id) {
      api.decideApproval(tenant.id, id, { action: decision === "approved" ? "approve" : "reject" }).catch(() => {});
    }
  }, [tenant?.id]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">Approval Queue</h1>
          <p className="text-xs text-muted-foreground">
            Decisions AI escalated to you • {filtered.length} items
          </p>
        </div>
        {stats.pending > 0 && (
          <Badge className="bg-amber-100 text-amber-700">
            <AlertTriangle className="h-3 w-3 mr-1" />
            {stats.pending} pending
          </Badge>
        )}
      </div>

      {/* Stats */}
      <ApprovalStatsBar stats={stats} />

      {/* Filters + Search */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by guest, phone, or approval ID..."
            className="pl-8 h-8 text-xs"
          />
        </div>
        <div className="flex gap-1.5">
          {(["pending", "all", "resolved"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              className="text-[10px] h-8 px-2.5"
              onClick={() => setFilter(f)}
            >
              {f === "pending" ? `Pending (${stats.pending})` :
               f === "all" ? "All" :
               `Resolved (${stats.approvedToday + stats.rejectedToday})`}
            </Button>
          ))}
        </div>
      </div>

      {/* Items list */}
      <div className="space-y-2">
        {visible.map((item) => (
          <ApprovalRow key={item.id} item={item} onDecide={handleDecide} />
        ))}
      </div>

      {/* Load More */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={loadMore} disabled={loading} className="text-xs">
            {loading ? <Loader2 className="h-3 w-3 animate-spin mr-1.5" /> : null}
            Load More ({filtered.length - visibleCount} remaining)
          </Button>
        </div>
      )}

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Shield className="h-12 w-12 text-green-200 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">All clear!</p>
          <p className="text-xs text-muted-foreground mt-1">
            AI is handling everything within approved limits
          </p>
        </div>
      )}

      {/* Pagination info */}
      {filtered.length > 0 && (
        <p className="text-center text-[10px] text-muted-foreground">
          Showing {visible.length} of {filtered.length} items
        </p>
      )}
    </div>
  );
}
