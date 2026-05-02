import { Link } from "react-router-dom";
import {
  Users,
  CreditCard,
  TrendingUp,
  MessageSquare,
  ArrowUpRight,
  RotateCcw,
  CheckCircle2,
  Circle,
  HelpCircle,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { formatKES, formatKESShort } from "@/lib/utils";
import { useTenantStore } from "@/stores/tenant";
import { useDashboardData } from "@/hooks/use-tenant-data";
import { useSSE } from "@/hooks/use-sse";
import { useCallback, useRef } from "react";
import type { DashboardStats } from "@/lib/types";

export default function Dashboard() {
  const stats = useTenantStore((s) => s.stats);
  const { loading, refetch } = useDashboardData();

  // Auto-refresh on booking/payment events via SSE
  const lastRefetch = useRef(0);
  const handleSSEEvent = useCallback(() => {
    // Debounce: at most once per 5s
    if (Date.now() - lastRefetch.current > 5000) {
      lastRefetch.current = Date.now();
      refetch();
    }
  }, [refetch]);
  const { status: sseStatus } = useSSE({ onEvent: handleSSEEvent });

  return (
    <div className="space-y-6">
      {/* Header with refresh + SSE status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {sseStatus === "connected" && (
            <span className="flex items-center gap-1.5 text-[11px] text-green-600">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
              Live
            </span>
          )}
          {sseStatus === "connecting" && (
            <span className="flex items-center gap-1.5 text-[11px] text-amber-600">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
              Connecting...
            </span>
          )}
          {sseStatus === "disconnected" && (
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
              Offline
            </span>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={refetch} disabled={loading} className="text-xs text-muted-foreground">
          <RotateCcw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Setup checklist for new tenants */}
      {!loading && stats && stats.totalCustomers === 0 && stats.totalConversations === 0 && (
        <Card className="border-dashed">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Getting Started</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              { done: false, label: "Upload knowledge base documents", link: "/knowledge-base" },
              { done: false, label: "Connect a messaging channel", link: "/channels" },
              { done: false, label: "Send your first test message", link: "/conversations" },
            ].map((step) => (
              <Link key={step.label} to={step.link} className="flex items-center gap-2 text-sm hover:underline">
                {step.done
                  ? <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                  : <Circle className="h-4 w-4 text-muted-foreground shrink-0" />}
                <span className={step.done ? "line-through text-muted-foreground" : ""}>{step.label}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Actionable Insights — contextual nudges based on stats */}
      {!loading && stats && (stats.totalCustomers > 0 || stats.totalConversations > 0) && (
        <InsightBar stats={stats} />
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Customers"
              value={stats?.totalCustomers?.toLocaleString() ?? "0"}
              subtitle={stats ? `+${stats.customerGrowth} this month` : ""}
              icon={Users}
              tooltip="Unique guests who messaged your AI concierge across all channels"
            />
            <StatCard
              title="Conversations"
              value={stats?.totalConversations?.toLocaleString() ?? "0"}
              subtitle={stats ? `${stats.autoHandledPct}% resolved by AI` : ""}
              icon={MessageSquare}
              tooltip="Total chat threads. Higher AI resolution means fewer interruptions for you"
            />
            <StatCard
              title="Today's Payments"
              value={stats ? formatKESShort(stats.todayPaymentVolume) : "0"}
              subtitle={stats ? `${stats.todayPaymentCount} transactions` : ""}
              icon={CreditCard}
              tooltip="M-Pesa payments collected today via STK push. Updates in real-time"
            />
            <StatCard
              title="Month Volume"
              value={stats ? formatKES(stats.monthPaymentVolume) : "KES 0"}
              subtitle={stats ? `${stats.paymentSuccessRate}% success rate` : ""}
              icon={TrendingUp}
              tooltip="Cumulative revenue this month. Below 90% success? Check M-Pesa service status"
            />
          </>
        )}
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">AI Response Speed</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  Average time for AI to respond. Under 3s keeps guests engaged
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-xl font-bold">
              {stats?.avgResponseTime != null ? `${(stats.avgResponseTime / 1000).toFixed(1)}s` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Chat → Payment Rate</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  % of conversations that result in a payment. Higher = better sales flow
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-xl font-bold">
              {stats?.conversionRate != null ? `${stats.conversionRate}%` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">Escalated</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  Conversations AI couldn't handle alone. Review these in the Conversations tab
                </TooltipContent>
              </Tooltip>
            </div>
            <p className="text-xl font-bold">
              {stats?.escalatedCount?.toLocaleString() ?? "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Conversations needing your attention</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick links */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link to="/conversations" className="text-sm text-primary hover:underline flex items-center gap-1">
            <MessageSquare className="h-3.5 w-3.5" /> View conversations
          </Link>
          <Link to="/knowledge-base" className="text-sm text-primary hover:underline flex items-center gap-1">
            <ArrowUpRight className="h-3.5 w-3.5" /> Manage knowledge base
          </Link>
          <Link to="/payments" className="text-sm text-primary hover:underline flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5" /> Payment history
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tooltip,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  tooltip?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-muted-foreground">{title}</span>
          {tooltip ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <HelpCircle className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-[220px]">
                {tooltip}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Icon className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
        <p className="text-xl font-bold">{value}</p>
        {subtitle && (
          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Actionable insight nudges based on current stats */
function InsightBar({ stats }: { stats: DashboardStats }) {
  const insights: { text: string; link: string; type: "tip" | "warning" }[] = [];

  if (stats.paymentSuccessRate < 85) {
    insights.push({
      text: `Payment success rate is ${stats.paymentSuccessRate}% — check failed transactions for patterns`,
      link: "/payments",
      type: "warning",
    });
  }
  if (stats.escalatedCount > 5) {
    insights.push({
      text: `${stats.escalatedCount} escalated conversations — review & add FAQs to reduce repeats`,
      link: "/conversations",
      type: "warning",
    });
  }
  if (stats.autoHandledPct < 70 && stats.totalConversations > 10) {
    insights.push({
      text: `AI auto-resolves only ${stats.autoHandledPct}% — upload more knowledge base docs to improve`,
      link: "/knowledge-base",
      type: "tip",
    });
  }
  if (stats.conversionRate != null && stats.conversionRate > 0 && stats.conversionRate < 10) {
    insights.push({
      text: "Low conversion — consider adding room photos and pricing to your knowledge base",
      link: "/knowledge-base",
      type: "tip",
    });
  }

  if (insights.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {insights.slice(0, 2).map((insight) => (
        <Link
          key={insight.text}
          to={insight.link}
          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs transition-colors hover:bg-accent ${
            insight.type === "warning" ? "border-amber-200 bg-amber-50/50 text-amber-800" : "border-blue-200 bg-blue-50/50 text-blue-800"
          }`}
        >
          {insight.type === "warning" ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="flex-1">{insight.text}</span>
          <ArrowUpRight className="h-3 w-3 shrink-0 opacity-50" />
        </Link>
      ))}
    </div>
  );
}
